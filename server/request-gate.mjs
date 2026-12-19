// Request gate: checks run on every request BEFORE Next.js reads the body.
// Next.js keeps a request body in memory two or three times (proxy copy, Server Action copy,
// parsed form), so a big body must be refused before it is read at all.
// Plain JavaScript on purpose: server.mjs runs it without the Next.js build. Tests: request-gate.test.mjs.
import { createHash } from "node:crypto";

export const MB = 1024 * 1024;

export const GATE_LIMITS = {
  // Anyone, signed in or not. Sign-in, registration and other forms are a few KB.
  anonymousBodyBytes: 1 * MB,
  // Signed-in users only (documents up to 50 MB, five 10 MB photos). Matches next.config.ts.
  maxBodyBytes: 55 * MB,
  // Big uploads (> anonymousBodyBytes) in progress at the same time, in total. More waits its turn.
  uploadBudgetBytes: 64 * MB,
  // How long a big upload may wait for its turn before it gets 503.
  uploadQueueTimeoutMs: 60_000,
  // Per IP address and minute. Visitors browse freely; only floods are stopped.
  requestsPerMinute: 1000,
  // Form submits (POST) per IP address and minute without a valid session.
  anonymousPostsPerMinute: 60,
  // The same for signed-in users (bulk uploads send many requests).
  memberPostsPerMinute: 600,
  // Searches (suggestions while typing, search results, parts search) per IP address and minute
  // without a valid session. Each one scans several tables, so a script could keep the database busy.
  // Typing sends at most a few per second (200 ms pause), so people never get near this.
  anonymousSearchesPerMinute: 120,
  // The same for signed-in users.
  memberSearchesPerMinute: 600,
};

const SESSION_COOKIE = "sp_session"; // same as src/lib/auth/token.ts

/** Request methods that carry no body. */
const BODYLESS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * What to do with a request body, from the headers alone.
 * Returns { action: "pass" } | { action: "needsSession" } | { action: "reject", status, reason }.
 */
export function checkBody(method, headers, limits = GATE_LIMITS) {
  const lengthHeader = headers["content-length"];
  const chunked = /chunked/i.test(headers["transfer-encoding"] ?? "");
  if (BODYLESS.has(method) && !lengthHeader && !chunked) return { action: "pass", bytes: 0 };

  // A body without a declared size could be any size: browsers always send Content-Length for forms.
  if (chunked || lengthHeader === undefined) {
    if (BODYLESS.has(method)) return { action: "reject", status: 400, reason: "Unexpected request body." };
    return { action: "reject", status: 411, reason: "Content-Length is required." };
  }
  if (!/^\d{1,12}$/.test(String(lengthHeader).trim())) {
    return { action: "reject", status: 400, reason: "Invalid Content-Length." };
  }
  const bytes = Number(lengthHeader);
  if (BODYLESS.has(method) && bytes > 0) return { action: "reject", status: 400, reason: "Unexpected request body." };
  if (bytes > limits.maxBodyBytes) return { action: "reject", status: 413, reason: "Request is too large." };
  if (bytes > limits.anonymousBodyBytes) return { action: "needsSession", bytes };
  return { action: "pass", bytes };
}

/** Paths whose `q` parameter runs a text search in the database. */
const SEARCH_PATHS = new Set(["/search", "/parts", "/service-info"]);

/** Whether the request is a text search (counted against the search limit). */
export function isSearchRequest(method, url) {
  if (method !== "GET" && method !== "HEAD") return false;
  const [path, query = ""] = String(url ?? "/").split("?");
  if (path === "/api/suggest") return true;
  return SEARCH_PATHS.has(path) && new URLSearchParams(query).has("q");
}

/** The session token from the Cookie header, or null. */
export function sessionTokenFromCookie(cookieHeader) {
  if (!cookieHeader) return null;
  for (const part of String(cookieHeader).split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(index + 1).trim();
    // Real tokens are 43 base64url characters (src/lib/auth/token.ts); anything else is not ours.
    return /^[A-Za-z0-9_-]{20,100}$/.test(value) ? value : null;
  }
  return null;
}

/** SHA-256 of the token, as stored in the Session table. */
export function hashSessionToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Client IP. Same rules as ipFromHeaders in src/lib/auth/limits.ts:
 * Cloudflare's header first, then the proxy's, then the socket.
 */
export function clientIpFromHeaders(headers, socketAddress) {
  const direct = headers["cf-connecting-ip"] ?? headers["true-client-ip"] ?? headers["x-real-ip"];
  if (typeof direct === "string" && direct.trim()) return direct.trim().slice(0, 64);
  const forwarded = typeof headers["x-forwarded-for"] === "string" ? headers["x-forwarded-for"].split(",")[0].trim() : "";
  if (forwarded) return forwarded.slice(0, 64);
  return socketAddress ?? "unknown";
}

/**
 * Fixed-window counter per key (e.g. IP address). Kept in memory: Render runs one instance.
 * The number of keys is capped so a flood of fake addresses can't fill the memory.
 */
export class WindowCounter {
  constructor({ windowMs = 60_000, maxKeys = 50_000, now = () => Date.now() } = {}) {
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.now = now;
    this.windowStart = now();
    this.counts = new Map();
  }

  /** Adds one hit and returns the count in the current window. */
  hit(key) {
    const now = this.now();
    if (now - this.windowStart >= this.windowMs) {
      this.counts.clear();
      this.windowStart = now;
    }
    const count = (this.counts.get(key) ?? 0) + 1;
    if (this.counts.size >= this.maxKeys && !this.counts.has(key)) {
      // Table full (likely a flood with spoofed addresses): count all new keys together.
      const shared = (this.counts.get("*overflow*") ?? 0) + 1;
      this.counts.set("*overflow*", shared);
      return shared;
    }
    this.counts.set(key, count);
    return count;
  }

  /** The current count for a key, without adding a hit. */
  count(key) {
    return this.counts.get(key) ?? this.counts.get("*overflow*") ?? 0;
  }

  /** Seconds until the window resets (for Retry-After). */
  retryAfterSeconds() {
    return Math.max(1, Math.ceil((this.windowStart + this.windowMs - this.now()) / 1000));
  }
}

/**
 * Lets big uploads in only while their total size stays within the budget; the rest wait in line.
 * One upload larger than the whole budget may still run, but only alone.
 */
export class UploadBudget {
  constructor({ budgetBytes = GATE_LIMITS.uploadBudgetBytes, timeoutMs = GATE_LIMITS.uploadQueueTimeoutMs } = {}) {
    this.budgetBytes = budgetBytes;
    this.timeoutMs = timeoutMs;
    this.inFlight = 0;
    this.running = 0;
    this.queue = [];
  }

  fits(bytes) {
    return this.running === 0 || this.inFlight + bytes <= this.budgetBytes;
  }

  /** Resolves with a release() function, or with null if the wait timed out. */
  acquire(bytes) {
    if (this.queue.length === 0 && this.fits(bytes)) return Promise.resolve(this.#take(bytes));
    return new Promise((resolve) => {
      const entry = { bytes, resolve, timer: null };
      entry.timer = setTimeout(() => {
        this.queue = this.queue.filter((e) => e !== entry);
        resolve(null);
        this.#drain();
      }, this.timeoutMs);
      this.queue.push(entry);
    });
  }

  #take(bytes) {
    this.inFlight += bytes;
    this.running += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.inFlight -= bytes;
      this.running -= 1;
      this.#drain();
    };
  }

  #drain() {
    while (this.queue.length > 0 && this.fits(this.queue[0].bytes)) {
      const entry = this.queue.shift();
      clearTimeout(entry.timer);
      entry.resolve(this.#take(entry.bytes));
    }
  }
}
