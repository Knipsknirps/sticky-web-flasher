import test from "node:test";
import assert from "node:assert/strict";
import { Bridge } from "../worker/bridge.js";
import { approved, idOf, matchAsset } from "../worker/firmware.js";
import { catalog } from "../worker/catalog.js";

const session = "1b7ecc40-41b1-42b8-8ba5-93201b796106";
const otherSession = "963afc27-2aae-4fd4-9cc3-a87f14ba4884";
const asset = idOf(approved[0]);

async function call(bridge, body) {
  const response = await bridge.fetch(new Request("https://example.test", { method: "POST", body: JSON.stringify(body) }));
  return { status: response.status, body: await response.json() };
}
const heartbeat = (bridge, overrides = {}) => call(bridge, { type: "heartbeat", session, connected: true, share: false, ...overrides });

test("serial output requires an online, explicitly sharing session", async () => {
  const bridge = new Bridge();
  await heartbeat(bridge, { text: "not shared" });
  assert.equal((await call(bridge, { type: "serial" })).status, 409);
  await heartbeat(bridge, { share: true, text: "shared" });
  assert.equal((await call(bridge, { type: "serial" })).body.text, "shared");
  await heartbeat(bridge, { share: false });
  assert.equal((await call(bridge, { type: "serial" })).status, 409);
  await heartbeat(bridge, { share: true });
  assert.equal((await call(bridge, { type: "serial" })).body.text, "");
});

test("flash request requires approved asset and the original session to start", async () => {
  const bridge = new Bridge();
  assert.equal((await call(bridge, { type: "flash", asset })).status, 409);
  await heartbeat(bridge);
  assert.equal((await call(bridge, { type: "flash", asset: "unknown" })).status, 400);
  const job = (await call(bridge, { type: "flash", asset })).body;
  assert.equal((await call(bridge, { type: "start", session: otherSession, id: job.id })).status, 409);
  assert.equal((await call(bridge, { type: "finish", session, id: job.id, state: "completed" })).status, 409);
  assert.equal((await call(bridge, { type: "start", session, id: job.id })).body.asset, asset);
  assert.equal((await call(bridge, { type: "flash", asset })).status, 409);
  assert.equal((await call(bridge, { type: "finish", session, id: job.id, state: "completed" })).status, 200);
  assert.equal((await call(bridge, { type: "job", id: job.id })).body.state, "completed");
});

test("disconnect expires pending work and the next browser cannot accept it", async () => {
  const bridge = new Bridge();
  await heartbeat(bridge);
  const job = (await call(bridge, { type: "flash", asset })).body;
  await heartbeat(bridge, { connected: false });
  assert.equal((await call(bridge, { type: "job", id: job.id })).body.state, "expired");
  assert.equal((await call(bridge, { type: "start", session, id: job.id })).status, 409);
});

test("old sessions and requests cannot be resumed after a timeout", async () => {
  const originalNow = Date.now;
  let now = 100000;
  Date.now = () => now;
  try {
    const bridge = new Bridge();
    await heartbeat(bridge, { share: true, text: "secret log" });
    const job = (await call(bridge, { type: "flash", asset })).body;
    now += 10001;
    assert.equal((await call(bridge, { type: "serial" })).status, 409);
    await heartbeat(bridge, { session: otherSession, share: true });
    assert.equal((await call(bridge, { type: "serial" })).body.text, "");
    assert.equal((await call(bridge, { type: "start", session: otherSession, id: job.id })).status, 409);
  } finally { Date.now = originalNow; }
});

test("firmware approval matches exact release, size and digest", () => {
  const info = approved[0];
  assert.equal(matchAsset(info.repo, info.tag, info), info);
  assert.equal(matchAsset(info.repo, info.tag, { ...info, digest: "sha256:wrong" }), null);
  assert.equal(matchAsset(info.repo, info.tag, { ...info, size: 2 }), null);
  assert.equal(matchAsset(info.repo, "different-tag", info), null);
});

test("catalog includes prereleases and blocks unapproved assets", async () => {
  const info = approved[0];
  const mockFetch = async url => {
    if (url.includes("/users/")) return Response.json([{ name: info.repo }]);
    return Response.json([{
      tag_name: info.tag, prerelease: true, html_url: "https://example.test/release",
      assets: [info, { name: "update.bin", size: 5, digest: null }, { name: "notes.txt" }]
    }]);
  };
  const items = await catalog(mockFetch);
  assert.equal(items.length, 2);
  assert.equal(items[0].approved, true);
  assert.equal(items[0].prerelease, true);
  assert.equal(items[1].approved, false);
  assert.equal(items[1].offset, null);
});

test("catalog propagates GitHub failures", async () => {
  await assert.rejects(() => catalog(async () => new Response("", { status: 403 })), /GitHub API: 403/);
});

test("catalog follows repository pagination", async () => {
  const calls = [];
  const fetcher = async url => {
    calls.push(url);
    if (url.includes("/users/") && url.endsWith("page=1")) {
      return Response.json(Array.from({ length: 100 }, (_, i) => ({ name: `repo-${i}` })));
    }
    return Response.json([]);
  };
  await catalog(fetcher);
  assert.ok(calls.some(url => url.includes("/users/") && url.endsWith("page=2")));
});
