import { describe, expect, it } from "vitest";
import {
  GATE_LIMITS,
  MB,
  UploadBudget,
  WindowCounter,
  checkBody,
  clientIpFromHeaders,
  hashSessionToken,
  isSearchRequest,
  sessionTokenFromCookie,
} from "./request-gate.mjs";

describe("checkBody", () => {
  it("lets small forms through for anyone", () => {
    expect(checkBody("POST", { "content-length": "2048" })).toEqual({ action: "pass", bytes: 2048 });
    expect(checkBody("GET", {})).toEqual({ action: "pass", bytes: 0 });
  });

  it("asks for a session above 1 MB (a 50 MB sign-in request)", () => {
    expect(checkBody("POST", { "content-length": String(GATE_LIMITS.anonymousBodyBytes + 1) }).action).toBe("needsSession");
    expect(checkBody("POST", { "content-length": String(50 * MB) })).toEqual({ action: "needsSession", bytes: 50 * MB });
  });

  it("refuses anything above 55 MB, even with a session", () => {
    expect(checkBody("POST", { "content-length": String(56 * MB) })).toMatchObject({ action: "reject", status: 413 });
  });

  it("refuses bodies of unknown size", () => {
    expect(checkBody("POST", { "transfer-encoding": "chunked" })).toMatchObject({ action: "reject", status: 411 });
    expect(checkBody("POST", {})).toMatchObject({ action: "reject", status: 411 });
    expect(checkBody("POST", { "content-length": "12", "transfer-encoding": "chunked" })).toMatchObject({ status: 411 });
  });

  it("refuses odd Content-Length values and bodies on GET", () => {
    expect(checkBody("POST", { "content-length": "-1" })).toMatchObject({ status: 400 });
    expect(checkBody("POST", { "content-length": "1e9" })).toMatchObject({ status: 400 });
    expect(checkBody("POST", { "content-length": "99999999999999" })).toMatchObject({ status: 400 });
    expect(checkBody("GET", { "content-length": "100" })).toMatchObject({ status: 400 });
    expect(checkBody("GET", { "transfer-encoding": "chunked" })).toMatchObject({ status: 400 });
    expect(checkBody("GET", { "content-length": "0" })).toEqual({ action: "pass", bytes: 0 });
  });
});

describe("isSearchRequest", () => {
  it("counts suggestions and searches with a query", () => {
    expect(isSearchRequest("GET", "/api/suggest?q=vk")).toBe(true);
    expect(isSearchRequest("GET", "/api/suggest")).toBe(true);
    expect(isSearchRequest("GET", "/search?q=vk")).toBe(true);
    expect(isSearchRequest("GET", "/parts?q=belt&page=2")).toBe(true);
    expect(isSearchRequest("GET", "/service-info?q=sb")).toBe(true);
  });

  it("doesn't count browsing without a search or other methods", () => {
    expect(isSearchRequest("GET", "/parts")).toBe(false);
    expect(isSearchRequest("GET", "/parts?brand=acme")).toBe(false);
    expect(isSearchRequest("GET", "/products/x?q=1")).toBe(false);
    expect(isSearchRequest("POST", "/search?q=vk")).toBe(false);
  });
});

describe("sessionTokenFromCookie", () => {
  const token = "a".repeat(43);
  it("reads the session cookie", () => {
    expect(sessionTokenFromCookie(`sp_locale=sr; sp_session=${token}; x=1`)).toBe(token);
  });
  it("ignores missing or malformed cookies", () => {
    expect(sessionTokenFromCookie(undefined)).toBeNull();
    expect(sessionTokenFromCookie("other=1")).toBeNull();
    expect(sessionTokenFromCookie("sp_session=short")).toBeNull();
    expect(sessionTokenFromCookie("sp_session=' OR 1=1 --")).toBeNull();
  });
  it("hashes like src/lib/auth/token.ts", () => {
    expect(hashSessionToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("clientIpFromHeaders", () => {
  it("prefers Cloudflare, then the proxy, then the socket", () => {
    expect(clientIpFromHeaders({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }, "9.9.9.9")).toBe("1.1.1.1");
    expect(clientIpFromHeaders({ "x-forwarded-for": " 2.2.2.2 , 3.3.3.3" }, "9.9.9.9")).toBe("2.2.2.2");
    expect(clientIpFromHeaders({}, "9.9.9.9")).toBe("9.9.9.9");
  });
});

describe("WindowCounter", () => {
  it("counts per key and resets each window", () => {
    let now = 0;
    const counter = new WindowCounter({ windowMs: 1000, now: () => now });
    expect(counter.hit("a")).toBe(1);
    expect(counter.hit("a")).toBe(2);
    expect(counter.hit("b")).toBe(1);
    expect(counter.count("a")).toBe(2);
    now = 1000;
    expect(counter.hit("a")).toBe(1);
  });

  it("can't be filled with endless fake addresses", () => {
    const counter = new WindowCounter({ maxKeys: 3 });
    counter.hit("a");
    counter.hit("b");
    counter.hit("c");
    expect(counter.hit("d")).toBe(1);
    expect(counter.hit("e")).toBe(2); // new keys share one counter
    expect(counter.counts.size).toBe(4);
  });
});

describe("UploadBudget", () => {
  it("runs uploads only while they fit, the rest wait their turn", async () => {
    const budget = new UploadBudget({ budgetBytes: 100, timeoutMs: 1000 });
    const first = await budget.acquire(50);
    const second = await budget.acquire(50);
    let thirdStarted = false;
    const third = budget.acquire(50).then((release) => {
      thirdStarted = true;
      return release;
    });
    await Promise.resolve();
    expect(thirdStarted).toBe(false);
    first();
    const release = await third;
    expect(thirdStarted).toBe(true);
    second();
    release();
    expect(budget.inFlight).toBe(0);
  });

  it("lets one upload bigger than the budget run, but only alone", async () => {
    const budget = new UploadBudget({ budgetBytes: 100, timeoutMs: 1000 });
    const big = await budget.acquire(150);
    expect(budget.running).toBe(1);
    let small = false;
    const next = budget.acquire(10).then((r) => ((small = true), r));
    await Promise.resolve();
    expect(small).toBe(false);
    big();
    (await next)();
  });

  it("gives up after the timeout", async () => {
    const budget = new UploadBudget({ budgetBytes: 100, timeoutMs: 10 });
    const first = await budget.acquire(100);
    expect(await budget.acquire(100)).toBeNull();
    first();
    expect(budget.queue).toHaveLength(0);
  });

  it("releasing twice does nothing", async () => {
    const budget = new UploadBudget({ budgetBytes: 100 });
    const release = await budget.acquire(40);
    release();
    release();
    expect(budget.inFlight).toBe(0);
  });
});
