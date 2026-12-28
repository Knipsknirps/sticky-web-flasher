import { catalog } from "./catalog.js";
import { approved, approvedAsset, idOf } from "./firmware.js";
export { Bridge } from "./bridge.js";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function readJson(request) {
  if (!request.body) throw new Error("Missing body");
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 16384) {
      await reader.cancel();
      throw new Error("Request too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

function authorized(request, token) {
  if (!token || token.length < 32) return false;
  const expected = new TextEncoder().encode(`Bearer ${token}`);
  const actual = new TextEncoder().encode(request.headers.get("Authorization") || "");
  return expected.length === actual.length && crypto.subtle.timingSafeEqual(expected, actual);
}

async function bridge(env, value) {
  const stub = env.BRIDGE.get(env.BRIDGE.idFromName("primary"));
  const response = await stub.fetch("https://bridge.internal/", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value)
  });
  return { status: response.status, body: await response.json() };
}

const tools = [
  { name: "list_firmware", description: "List firmware assets whose device, digest and flash address have been explicitly approved.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "device_status", description: "Check whether a Sticky browser session is online and sharing serial output.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "read_serial", description: "Read a bounded serial log only when the user explicitly shares it.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "request_flash", description: "Request a pinned, approved firmware asset. The user must confirm the individual request in the browser.", inputSchema: { type: "object", properties: { asset: { type: "string", description: "Asset ID: repository/tag/filename" } }, required: ["asset"], additionalProperties: false } },
  { name: "flash_status", description: "Check the state of a flash request.", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false } }
];

async function mcp(request, env) {
  if (!authorized(request, env.MCP_TOKEN)) return json({ error: "Unauthorized" }, 401);
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let input;
  try { input = await readJson(request); } catch { return json({ error: "Invalid or oversized JSON" }, 400); }
  if (input?.jsonrpc !== "2.0" || typeof input.method !== "string") return json({ error: "Invalid JSON-RPC request" }, 400);
  if (input.id === undefined) return new Response(null, { status: 202 });
  const result = result => json({ jsonrpc: "2.0", id: input.id, result });
  const error = (code, message) => json({ jsonrpc: "2.0", id: input.id, error: { code, message } });
  if (input.method === "initialize") return result({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "sticky-web-flasher", version: "0.1.0" } });
  if (input.method === "ping") return result({});
  if (input.method === "tools/list") return result({ tools });
  if (input.method !== "tools/call") return error(-32601, "Method not found");
  const name = input.params?.name;
  const args = input.params?.arguments || {};
  if (name === "list_firmware") return result({ content: [{ type: "text", text: JSON.stringify(approved.map(item => ({ id: idOf(item), size: item.size, offset: item.offset, source: item.source }))) }] });
  const operations = { device_status: "status", read_serial: "serial", request_flash: "flash", flash_status: "job" };
  if (!operations[name]) return error(-32602, "Unknown tool");
  const outcome = await bridge(env, { type: operations[name], asset: args.asset, id: args.id });
  return result({ content: [{ type: "text", text: JSON.stringify(outcome.body) }], isError: outcome.status >= 400 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/mcp") return mcp(request, env);
    if (url.pathname === "/api/catalog" && request.method === "GET") {
      try { return json(await catalog()); }
      catch (error) { return json({ error: error.message }, 502); }
    }
    if (url.pathname === "/api/asset" && request.method === "GET") {
      const asset = approvedAsset(url.searchParams.get("id"));
      if (!asset) return json({ error: "Firmware is not approved" }, 404);
      const destination = `https://github.com/Knipsknirps/${encodeURIComponent(asset.repo)}/releases/download/${encodeURIComponent(asset.tag)}/${encodeURIComponent(asset.name)}`;
      const response = await fetch(destination, { redirect: "follow" });
      if (!response.ok) return json({ error: `Firmware download failed: ${response.status}` }, 502);
      return new Response(response.body, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    }
    if (url.pathname === "/api/bridge") {
      if (!authorized(request, env.BROWSER_TOKEN)) return json({ error: "Unauthorized" }, 401);
      if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
      let data;
      try { data = await readJson(request); } catch { return json({ error: "Invalid or oversized JSON" }, 400); }
      if (!["heartbeat", "start", "finish"].includes(data?.type)) return json({ error: "Unknown operation" }, 400);
      const response = await bridge(env, data);
      return json(response.body, response.status);
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  }
};
