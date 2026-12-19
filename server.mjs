// Production server: Next.js behind a small request gate (server/request-gate.mjs).
// `next start` reads every request body before the app can refuse it, so three 50 MB requests
// without an account could fill the server's memory. Here the gate looks at the headers first:
// - more than 1 MB only with a valid session, never more than 55 MB, no body without Content-Length;
// - big uploads run only while their total size fits the budget (the rest wait their turn);
// - floods from one IP address get 429.
// Refused requests are closed without reading their body.
//
// Start: `pnpm start` (after `pnpm build`). Development still uses `pnpm dev` (no gate).
import { createServer } from "node:http";
import pg from "pg";
import next from "next";
import {
  GATE_LIMITS,
  UploadBudget,
  WindowCounter,
  checkBody,
  clientIpFromHeaders,
  hashSessionToken,
  isSearchRequest,
  sessionTokenFromCookie,
} from "./server/request-gate.mjs";

process.env.NODE_ENV ??= "production";
const port = Number(process.env.PORT) || 3000;
// Always all interfaces: on Render (and in Docker) HOSTNAME is the container's own name, and
// listening only there makes the Render proxy unable to reach the app (502).
const hostname = "0.0.0.0";

const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

// A separate small pool, used only for big or frequent POSTs. Created on first use,
// after Next.js has loaded .env (locally; on Render the variables are already set).
let pool = null;
function getPool() {
  if (!pool && process.env.DATABASE_URL) {
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2, idleTimeoutMillis: 30_000 });
    pool.on("error", (error) => console.error("request gate: database pool error", error.message));
  }
  return pool;
}

/** Whether the request carries a valid session of an active user (same rules as src/lib/auth/dal.ts). */
async function hasValidSession(req) {
  const token = sessionTokenFromCookie(req.headers.cookie);
  const db = getPool();
  if (!token || !db) return false;
  try {
    const { rows } = await db.query(
      `SELECT 1 FROM "Session" s JOIN "User" u ON u."id" = s."userId"
       WHERE s."tokenHash" = $1 AND s."expiresAt" > now() AND u."status" = 'ACTIVE' AND u."mustChangePassword" = false
       LIMIT 1`,
      [hashSessionToken(token)],
    );
    return rows.length > 0;
  } catch (error) {
    console.error("request gate: session check failed", error.message);
    return false; // fail closed: without a confirmed session, big bodies are refused
  }
}

const requests = new WindowCounter();
const anonymousPosts = new WindowCounter();
const searches = new WindowCounter();
const uploads = new UploadBudget();

/** Answers without reading the body, then closes the connection so the rest isn't received. */
function refuse(req, res, status, message, retryAfterSeconds) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Connection", "close");
  if (retryAfterSeconds) res.setHeader("Retry-After", String(retryAfterSeconds));
  res.end(message);
  res.on("finish", () => req.destroy());
}

async function gate(req, res) {
  const method = req.method ?? "GET";
  const ip = clientIpFromHeaders(req.headers, req.socket.remoteAddress);
  const path = (req.url ?? "/").split("?")[0];

  // Static build files are not counted (one page loads many of them).
  if (!path.startsWith("/_next/static/") && requests.hit(ip) > GATE_LIMITS.requestsPerMinute) {
    return refuse(req, res, 429, "Too many requests. Try again in a minute.", requests.retryAfterSeconds());
  }

  const body = checkBody(method, req.headers);
  if (body.action === "reject") return refuse(req, res, body.status, body.reason);

  const isPost = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  let sessionChecked = null;
  const session = async () => (sessionChecked ??= await hasValidSession(req));

  if (isPost && anonymousPosts.hit(ip) > GATE_LIMITS.anonymousPostsPerMinute) {
    // Over the visitor limit: only signed-in users may continue, up to their own limit.
    const tooMany = anonymousPosts.count(ip) > GATE_LIMITS.memberPostsPerMinute;
    if (tooMany || !(await session())) {
      return refuse(req, res, 429, "Too many requests. Try again in a minute.", anonymousPosts.retryAfterSeconds());
    }
  }

  if (isSearchRequest(method, req.url) && searches.hit(ip) > GATE_LIMITS.anonymousSearchesPerMinute) {
    // Over the visitor limit: only signed-in users may continue, up to their own limit.
    const tooMany = searches.count(ip) > GATE_LIMITS.memberSearchesPerMinute;
    if (tooMany || !(await session())) {
      return refuse(req, res, 429, "Too many searches. Try again in a minute.", searches.retryAfterSeconds());
    }
  }

  if (body.action === "needsSession") {
    if (!(await session())) return refuse(req, res, 413, "Request is too large.");
    const release = await uploads.acquire(body.bytes);
    if (!release) return refuse(req, res, 503, "The server is busy with other uploads. Try again shortly.", 30);
    res.on("close", release);
  }

  return handle(req, res);
}

await app.prepare();
const server = createServer((req, res) => {
  gate(req, res).catch((error) => {
    console.error("request gate error", error);
    refuse(req, res, 500, "Server error.");
  });
});
// Render's proxy reuses idle connections longer than Node's default 5 s keep-alive. If Node closes
// one just as the proxy sends a request on it, the visitor gets 502. So idle connections stay
// open for 120 s (headersTimeout must be longer than keepAliveTimeout).
server.keepAliveTimeout = 120_000;
server.headersTimeout = 125_000;
// Slow clients can't hold one request open forever (slowloris).
server.requestTimeout = 300_000;
server.listen(port, hostname, () => {
  console.log(`> Ready on http://${hostname}:${port}`);
});
