import { strict as assert } from "node:assert";
import { after, before, test } from "node:test";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { chromium } from "playwright";
import { build, newOrigin, oldOrigin, pages } from "../build.mjs";

const synth = "/opencollidoscope-web/";
const sandbox = "/client-web-api-sandbox/";
const inspector = sandbox + "encoder-capability-inspector/";
const dbName = "encoder-capability-inspector";
const config = "collidoscope-config";
const presets = "collidoscope-presets";
const prefs = dbName + "/preferences";
const directory = mkdtempDisposableSync(join(tmpdir(), "redirect-tests-"));
let browser;

before(async () => {
  await build(join(directory.path, "manual"));
  await build(join(directory.path, "auto"), true);
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP okathira-dev.github.io ~NOTFOUND, MAP okathira.github.io ~NOTFOUND"],
  });
});
after(async () => {
  try { await browser?.close(); } finally { directory.remove(); }
});

// All requests are intercepted. No user profile or live Pages host is used.
async function fixture(t, { auto = true, js = true, origin = oldOrigin, width = 900, worker = false } = {}) {
  const root = join(directory.path, auto ? "auto" : "manual");
  const context = await browser.newContext({
    javaScriptEnabled: js, serviceWorkers: worker ? "allow" : "block", viewport: { width, height: 850 },
  });
  const errors = [];
  const visits = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", e => errors.push(e.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === newOrigin) {
      visits.push({ url: request.url(), referrer: request.headers().referer });
      return route.fulfill({ contentType: "text/html", body: "<title>Destination</title>" });
    }
    if (url.origin !== origin) {
      errors.push(url.origin);
      return route.abort();
    }
    if (worker && url.pathname === synth + "coi-serviceworker.min.js") {
      return route.fulfill({
        path: "node_modules/coi-serviceworker/coi-serviceworker.min.js",
        contentType: "application/javascript",
      });
    }
    if (url.pathname === "/seed") return route.fulfill({ contentType: "text/html", body: "seed" });
    const pathname = url.pathname;
    const endpoint = pages.find(p => "/" + p.path === pathname);
    const file = join(root, pathname, endpoint || pathname.endsWith("/") ? "index.html" : "");
    if (relative(root, file).startsWith("..")) return route.abort();
    try {
      const body = readFileSync(file);
      const type = file.endsWith(".js") ? "text/javascript" :
        file.endsWith(".css") ? "text/css" : "text/html";
      return route.fulfill({ body, contentType: type + "; charset=utf-8" });
    } catch {
      return route.fulfill({ status: 404, path: join(root, "404.html") });
    }
  });
  await page.goto(origin + "/seed");
  return { page, visits };
}

async function seed(page, values, report, version = 1) {
  await page.evaluate(async ({ values, report, version, dbName }) => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
    if (report === undefined) return;
    await new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, version);
      request.onupgradeneeded = () => request.result.createObjectStore("reports");
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("reports", "readwrite");
        tx.objectStore("reports").put(report, "latest");
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    });
  }, { values, report, version, dbName });
}

async function download(page, name) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name, exact: true }).click(),
  ]);
  assert.match(file.suggestedFilename(), /^[a-z0-9-]+\.json$/);
  return JSON.parse(readFileSync(await file.path(), "utf8"));
}

test("manual build has working links without JavaScript, never copies query or hash", async t => {
  for (const js of [true, false]) {
    const { page, visits } = await fixture(t, { auto: false, js });
    await page.goto(oldOrigin + synth + "?code=secret#token");
    assert.equal(await page.locator("#destination").getAttribute("href"), newOrigin + synth);
    assert.equal(visits.length, 0);
    await page.locator("#destination").click();
    await page.waitForURL(newOrigin + synth);
    assert.deepEqual(visits, [{ url: newOrigin + synth, referrer: undefined }]);
  }
});

test("auto mode maps precisely the two apps and ten tools, leaving no empty database", async t => {
  const { page, visits } = await fixture(t);
  assert.equal(pages.length, 12);
  for (const entry of pages) {
    const dir = "/" + entry.path + "/";
    const expected = newOrigin + dir + (entry.path.includes("/") ? "index.html" : "");
    for (const path of [dir.slice(0, -1), dir, dir + "index.html"]) {
      await page.goto(oldOrigin + path + "?secret=abc#private", { waitUntil: "commit" });
      await page.waitForURL(expected);
      assert.deepEqual(visits.at(-1), { url: expected, referrer: undefined });
    }
  }
  assert.equal(visits.length, 36);
  await page.goto(oldOrigin + "/seed");
  assert.deepEqual(await page.evaluate(() => indexedDB.databases()), []);
});

test("unknown paths, host mismatch and disabled JS never trigger redirects", async t => {
  for (const options of [{}, { origin: "https://preview.invalid" }, { js: false }]) {
    const { page, visits } = await fixture(t, options);
    const path = (options.origin || options.js === false) ? synth : "/unknown/path";
    const url = (options.origin ?? oldOrigin) + path;
    await page.goto(url);
    assert.equal(page.url(), url);
    assert.equal(visits.length, 0);
  }
});

test("exports individual synth settings, keeps names as text and leaves storage untouched", async t => {
  const { page, visits } = await fixture(t, { width: 360 });
  const current = { audio: { waveLength: 2.5 } };
  const name = "<img src=x onerror=alert(1)>";
  const saved = { audio: { waveLength: 5 } };
  const values = {
    [config]: JSON.stringify(current),
    [presets]: JSON.stringify({ [name]: saved, Piano: { visual: {} } }),
    [prefs]: "invalid",
  };
  await seed(page, values);
  await page.goto(oldOrigin + synth);
  assert.equal(await page.locator("img").count(), 0);
  assert.deepEqual(await download(page, "現在の設定"), current);
  assert.deepEqual(await download(page, "プリセット 1「" + name + "」"), saved);
  assert.deepEqual(await download(page, "プリセット 2「Piano」"), { visual: {} });
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), values);
  assert.equal(await page.locator("#warning").isVisible(), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(visits.length, 0);
});

test("manual recovery still works under the old COI service worker", async t => {
  const { page, visits } = await fixture(t, { auto: false, worker: true });
  await seed(page, { [config]: '{"audio":{"waveLength":2}}' });
  await page.evaluate(async base => {
    const registration = await navigator.serviceWorker.register(base + "coi-serviceworker.min.js", {
      scope: base,
    });
    window.legacyRegistration = registration;
  }, synth);
  await page.waitForFunction(() => window.legacyRegistration.active?.state === "activated");
  const response = await page.goto(oldOrigin + synth);
  assert.ok(response.fromServiceWorker());
  assert.ok(await page.evaluate(() => crossOriginIsolated && !!navigator.serviceWorker.controller));
  assert.deepEqual(await download(page, "現在の設定"), { audio: { waveLength: 2 } });
  assert.equal(visits.length, 0);
});

test("unknown report formats can be saved without silently changing the data", async t => {
  const { page, visits } = await fixture(t);
  const old = { version: 2, status: "complete", attempts: [1, 2] };
  await seed(page, {}, old);
  await page.goto(oldOrigin + inspector);
  await page.getByRole("alert").waitFor();
  assert.deepEqual(await download(page, "最新の検査レポート（元の形式）"), old);
  assert.equal(visits.length, 0);
});

test("malformed data preserves any readable presets", async t => {
  const { page, visits } = await fixture(t);
  await seed(page, { [config]: "{", [presets]: '{"bad":null,"good":{"audio":{}}}' });
  await page.goto(oldOrigin + synth);
  await page.getByRole("alert").waitFor();
  assert.deepEqual(await download(page, "プリセット 1「good」"), { audio: {} });
  assert.equal(visits.length, 0);
});

test("Sandbox and inspector export local preferences and both reports in the app format", async t => {
  const { page, visits } = await fixture(t);
  const previous = { version: 3, status: "complete", results: [1], previousCompleted: null };
  const latest = { version: 3, status: "cancelled", results: [2], previousCompleted: previous };
  const preferences = { candidatePauseMs: 300, sustainedInputMode: "synthetic" };
  await seed(page, { [prefs]: JSON.stringify(preferences), [config]: "invalid" }, latest);
  for (const path of [sandbox, inspector + "index.html"]) {
    await page.goto(oldOrigin + path);
    assert.deepEqual(await download(page, "検査設定"), preferences);
    for (const [label, data] of [["最新の検査レポート", latest], ["直前の完了レポート", previous]]) {
      const exported = await download(page, label);
      assert.equal(exported.tool, dbName);
      assert.equal(exported.reportVersion, 3);
      assert.ok(Date.parse(exported.exportedAt));
      assert.deepEqual(exported.report, { status: data.status, results: data.results });
    }
    assert.equal(await page.locator("#warning").isVisible(), false);
  }
  assert.equal(visits.length, 0);
  const stored = await page.evaluate(name => new Promise(resolve => {
    const req = indexedDB.open(name);
    req.onsuccess = () => {
      const read = req.result.transaction("reports").objectStore("reports").get("latest");
      read.onsuccess = () => { req.result.close(); resolve(read.result); };
    };
  }), dbName);
  assert.deepEqual(stored, latest);
});

test("unreadable storage and incompatible databases keep the visitor on the old host", async t => {
  for (const key of ["localStorage", "indexedDB", "unknown-version"]) {
    const { page, visits } = await fixture(t);
    if (key === "unknown-version") await seed(page, {}, { version: 3 }, 2);
    else await page.addInitScript(k => {
      Object.defineProperty(window, k, { get() { throw new Error("blocked"); } });
    }, key);
    await page.goto(oldOrigin + sandbox);
    await page.getByRole("alert").waitFor();
    assert.equal(visits.length, 0);
    assert.equal(page.url(), oldOrigin + sandbox);
  }
});
