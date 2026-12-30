import test from "node:test";
import assert from "node:assert/strict";
import { timingSafeEqual } from "node:crypto";
import worker from "../worker/index.js";
import { Bridge } from "../worker/bridge.js";
import { approved, idOf } from "../worker/firmware.js";
import { catalog } from "../worker/catalog.js";

if (!crypto.subtle.timingSafeEqual) crypto.subtle.timingSafeEqual = (a, b) => timingSafeEqual(a, b);
const mcpToken = "a".repeat(32);
const browserToken = "b".repeat(32);
const session = "1b7ecc40-41b1-42b8-8ba5-93201b796106";

function setup() {
  const instance = new Bridge();
  return {
    MCP_TOKEN: mcpToken, BROWSER_TOKEN: browserToken,
    BRIDGE: { idFromName: () => 1, get: () => ({ fetch: (url, init) => instance.fetch(new Request(url, init)) }) }
  };
}
async function post(env, path, token, body) {
  const response = await worker.fetch(new Request(`https://test.invalid${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }), env);
  return { status: response.status, body: await response.json() };
}
const call = (env, name, args = {}) => post(env, "/mcp", mcpToken, {
  jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args }
});

test("MCP and browser credentials are distinct and required", async () => {
  const env = setup();
  assert.equal((await post(env, "/mcp", browserToken, {})).status, 401);
  assert.equal((await post(env, "/api/bridge", mcpToken, {})).status, 401);
  assert.equal((await post({ ...env, MCP_TOKEN: "" }, "/mcp", "", {})).status, 401);
});

test("MCP request appears for browser approval and remains rejected", async () => {
  const env = setup();
  await post(env, "/api/bridge", browserToken, { type: "heartbeat", session, connected: true, share: false });
  const result = await call(env, "request_flash", { asset: idOf(approved[0]) });
  const job = JSON.parse(result.body.result.content[0].text);
  assert.equal(job.state, "pending");
  const browser = await post(env, "/api/bridge", browserToken, { type: "heartbeat", session, connected: true, share: false });
  assert.equal(browser.body.job.id, job.id);
  await post(env, "/api/bridge", browserToken, { type: "finish", session, id: job.id, state: "rejected" });
  const status = await call(env, "flash_status", { id: job.id });
  assert.equal(JSON.parse(status.body.result.content[0].text).state, "rejected");
});

test("MCP exposes pinned assets and signals inaccessible serial output", async () => {
  const env = setup();
  const list = await call(env, "list_firmware");
  assert.equal(JSON.parse(list.body.result.content[0].text)[0].id, idOf(approved[0]));
  const serial = await call(env, "read_serial");
  assert.equal(serial.body.result.isError, true);
});

test("hardware-tested prereleases are approved only for their pinned assets", async () => {
  const targets = approved.filter(item =>
    ["Sticky-Zork", "Sticky-Backgammon"].includes(item.repo) && item.tag === "v0.2.0");
  assert.equal(targets.length, 2);
  const fetcher = async url => {
    if (url.includes("/users/")) {
      return Response.json(targets.map(item => ({ name: item.repo })));
    }
    const item = targets.find(entry => url.includes(`/repos/Knipsknirps/${entry.repo}/`));
    assert.ok(item);
    return Response.json([{
      tag_name: item.tag, prerelease: true,
      assets: [
        { name: item.name, size: item.size, digest: item.digest },
        { name: item.name, size: item.size + 1, digest: item.digest },
        { name: item.name, size: item.size, digest: "sha256:incorrect" }
      ]
    }]);
  };
  const entries = await catalog(fetcher);
  for (const item of targets) {
    const matches = entries.filter(entry => entry.repository === item.repo);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].approved, true);
    assert.equal(matches[0].offset, 0);
    assert.equal(matches[0].prerelease, true);
  }
});

test("Sticky-Zork v0.2.1 catalog includes only the approved release image", async () => {
  const info = approved.find(item => item.repo === "Sticky-Zork" && item.tag === "v0.2.1");
  assert.ok(info);
  const fetcher = async url => {
    if (url.includes("/users/")) return Response.json([{ name: "Sticky-Zork" }]);
    return Response.json([{
      tag_name: "v0.2.1", prerelease: true,
      assets: [
        { name: "sticky-zork-standalone.bin", size: 33554432,
          digest: "sha256:b70d0284728e98ab7ee56934cecae7e5609e1e5c8fa585b0ccb2ccbea9e30559" },
        { ...info, size: info.size + 1 },
        { ...info, digest: "sha256:incorrect" }
      ]
    }]);
  };
  const entries = await catalog(fetcher);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, "Sticky-Zork/v0.2.1/sticky-zork-standalone.bin");
  assert.equal(entries[0].prerelease, true);
  assert.equal(entries[0].approved, true);
  assert.equal(entries[0].offset, 0);
});

test("oversized authenticated payloads are rejected", async () => {
  const env = setup();
  const result = await post(env, "/api/bridge", browserToken, { type: "heartbeat", text: "x".repeat(20000) });
  assert.equal(result.status, 400);
});
