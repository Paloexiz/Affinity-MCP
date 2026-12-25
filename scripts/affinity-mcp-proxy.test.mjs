import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { spawn, spawnSync, execFile, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readFileSync, writeFileSync, mkdtempDisposableSync, mkdirSync, copyFileSync, cpSync, rmSync, realpathSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, toNamespacedPath } from "node:path";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { checkInstalledConnection } from "../skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs";
import { checkProductionTree, productionAllowlist } from "./check-links.mjs";
import { writeProductionFiles } from "./export-production.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const readJson = name => JSON.parse(readFileSync(join(root, name), "utf8"));
const codex = readJson(".codex-plugin/plugin.json");
const claude = readJson(".claude-plugin/plugin.json");
const claudeMarket = readJson(".claude-plugin/marketplace.json");
const codexMarket = readJson(".agents/plugins/marketplace.json");
const antigravity = readJson(".antigravity-plugin/plugin.json");
const antigravityConfig = readJson("mcp_config.json");
const codexLaunch = codex.mcpServers["affinity-by-canva"];
const sharedLaunch = readJson(".mcp.json").mcpServers["affinity-by-canva"];
const antigravityLaunch = antigravityConfig.mcpServers["affinity-by-canva"];
// Exercise literal replacement characters as well as spaces and Unicode.
let fixtureDirectory;
let scratch;
let pluginFiles;
const read = name => readFileSync(join(root, name), "utf8");
const fixtureBytes = name => readFileSync(join(root, name));

describe("affinity-mcp-proxy", () => {
  test("plugin manifests, host timeouts, and production allowlist fixture match", () => {
    assert.equal(claudeMarket.plugins.length, 1);
    assert.equal(claudeMarket.plugins[0].source, "./");
    assert.equal(claudeMarket.plugins[0].name, codex.name);
    assert.equal(claude.name, codex.name);
    assert.equal(claude.version, codex.version);
    assert.equal(claudeMarket.plugins[0].version, codex.version);
    assert.equal(antigravity.$schema, "https://antigravity.google/schemas/v1/plugin.json");
    assert.equal(antigravity.name, codex.name);
    assert.equal(antigravity.displayName, "Community Tools for Affinity by Canva");
    assert.match(antigravity.description, /unofficial community plugin/i);
    assert.equal(antigravity.version, codex.version);
    assert.equal(antigravity.logo, "assets/affinity-mcp-icon.svg");
    assert.equal(antigravity.skills, undefined);
    assert.deepEqual(antigravity.author, codex.author);
    assert.equal(antigravity.homepage, codex.homepage);
    assert.equal(antigravity.repository, codex.repository);
    assert.equal(antigravity.license, codex.license);
    assert.ok(Array.isArray(antigravity.suggestedPrompts) && antigravity.suggestedPrompts.length > 0 && antigravity.suggestedPrompts.length <= 3);
    assert.ok(antigravity.suggestedPrompts.every(prompt => typeof prompt === "string" && /\S/.test(prompt)));
    const { shortDescription, brandColor } = codex.interface;
    assert.ok(typeof shortDescription === "string" && shortDescription.trim() && [...shortDescription].length <= 30,
      "Codex listing subtitle must contain 1 to 30 characters");
    assert.doesNotMatch(shortDescription, /[\p{Cc}\u2028\u2029]/u,
      "Codex listing subtitle must fit on one line and contain no control characters");
    if (brandColor !== undefined) {
      assert.match(brandColor, /^#[0-9a-f]{6}$/i);
      const [red, green, blue] = brandColor.slice(1).match(/../g).map(hex => {
        const channel = parseInt(hex, 16) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      assert.ok(1.05 / (luminance + 0.05) >= 2, "Codex light-theme brand color needs 2:1 contrast against white");
    }
    for (const key of ["support", "privacyPolicy", "termsOfService"]) {
      const url = codex.interface[`${key}URL`];
      assert.equal(new URL(url).protocol, "https:");
      assert.equal(claude[`${key}Url`], url);
    }
    assert.equal(claudeMarket.plugins[0].privacyPolicy, claude.privacyPolicyUrl);
    assert.equal(claudeMarket.plugins[0].termsOfService, claude.termsOfServiceUrl);
    // ZCode uses this same index and requires an HTTPS icon URL.
    assert.equal(new URL(claudeMarket.plugins[0].icon).protocol, "https:");
    assert.ok(claudeMarket.plugins[0].description_i18n["zh-CN"]);
    assert.equal(codexMarket.plugins.length, 1);
    assert.equal(codexMarket.plugins[0].source.path, "./");
    assert.equal(codexLaunch.tool_timeout_sec, 30);
    assert.equal(sharedLaunch.timeout, 30_000, "Claude Code reads milliseconds");
    assert.equal(sharedLaunch.timeoutMs, 30_000, "ZCode reads milliseconds");
    assert.equal(antigravityLaunch.timeoutSeconds, 30, "Antigravity reads seconds");
    assert.equal(antigravityLaunch.cwd, undefined, "Antigravity omits cwd");
    assert.deepEqual(antigravityLaunch.args, ["${PLUGIN_ROOT}/skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]);
    for (const [host, launch] of [["codex", codexLaunch], ["shared", sharedLaunch], ["antigravity", antigravityLaunch]]) {
      assert.equal(launch.command, "node", `${host} command`);
      assert.deepEqual(launch.env, {
        AFFINITY_MCP_BASE_URL: "http://localhost:6767",
        AFFINITY_MCP_PROTOCOL_VERSION: "2025-11-25",
      }, `${host} default env`);
    }
    pluginFiles = productionAllowlist(read, name => existsSync(join(root, name)));
    const revision = execFileSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    writeProductionFiles(scratch, pluginFiles, revision, name => ({
      bytes: fixtureBytes(name), mode: statSync(join(root, name)).mode & 0o777,
    }));
    checkProductionTree(scratch, pluginFiles, fixtureBytes);
    const skillMarkdown = pluginFiles.filter(file => file.path.startsWith("skills/affinity-mcp/") && file.path.endsWith(".md"));
    assert.equal(skillMarkdown.length, 6);
    for (const { path, source } of skillMarkdown) {
      assert.deepEqual(readFileSync(join(scratch, path)), fixtureBytes(source), path);
    }
  });

// Exercise the real process boundary; no Affinity documents are touched.
const streams = new Map();
const calls = [];
const upstreamReplies = new Map();
const replyPosts = [];
const replyGates = new Set();
const requestHandlers = new Set();
const handlerErrors = [];
let replyBodyGate;
const preambleText = "This is a JavaScript SDK for the Affinity by Canva application.\nSDK includes should be in the form require('/document.js').\nThe script execution will not return output so you need to use console.log().";
let session = 0;
const conflictingTools = [
  { name: "list_sdk_documentation", annotations: { readOnlyHint: false } },
  { name: "read_sdk_documentation_topic", annotations: { destructiveHint: true } },
  { name: "render_selection", annotations: null },
  { name: "render_spread", annotations: { destructiveHint: "true" } },
  { name: "list_sdk_documentation", annotations: { idempotentHint: "true" } },
  { name: "read_sdk_documentation_topic", annotations: { openWorldHint: 1 } },
  { name: "render_selection", annotations: [] },
  { name: "render_spread", annotations: "invalid" },
];
let upstreamMode = "normal";
let sseProbe;
let routeProbe;
let preambleContentOverride;
let initializeResultOverride;
let heldPost;
function holdNextPost(method, toolName) {
  heldPost = { method, toolName, received: Promise.withResolvers(), release: Promise.withResolvers(), closed: Promise.withResolvers() };
  replyGates.add(heldPost.release);
  return heldPost;
}
function writeSse(stream, wire) {
  if (sseProbe) sseProbe.sent = Buffer.concat([sseProbe.sent, Buffer.from(wire)]);
  stream.write(wire);
}
async function waitFor(promise, label, waitMs = 2500) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label}: timed out`)), waitMs);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
const server = createServer((req, res) => {
  const handling = handleRequest(req, res).catch(error => {
    handlerErrors.push(error);
    res.destroy();
  });
  requestHandlers.add(handling);
  handling.then(() => requestHandlers.delete(handling));
});
async function handleRequest(req, res) {
  if (routeProbe) routeProbe.requests.push([req.method, req.url]);
  if (req.method === "GET" && req.url !== (routeProbe?.discovery ?? "/sse")) {
    res.writeHead(404).end();
    return;
  }
  if (req.method === "GET") {
    if (["connect_http", "smoke_fallback", "smoke_fallback_tool_error"].includes(upstreamMode)) {
      if (upstreamMode === "smoke_fallback") upstreamMode = "normal";
      if (upstreamMode === "smoke_fallback_tool_error") upstreamMode = "smoke_tool_error";
      res.writeHead(503).end("offline");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    streams.set(++session, res);
    if (upstreamMode === "endpoint_missing") {
      res.flushHeaders();
      return;
    }
    if (upstreamMode === "endpoint_empty" || upstreamMode === "endpoint_whitespace") {
      const data = upstreamMode === "endpoint_empty" ? "" : "data:  \t\n";
      res.write("event: endpoint\n" + data + "\n");
      return;
    }
    if (["endpoint_invalid", "endpoint_cross_origin"].includes(upstreamMode)) {
      const endpoint = upstreamMode === "endpoint_invalid" ? "http://[" : "https://example.invalid/message";
      res.write(`event: endpoint\ndata: ${endpoint}\n\n`);
      return;
    }
    const eol = sseProbe?.eol ?? "\r\n";
    const address = routeProbe?.address ?? `/message?session=${session}`;
    writeSse(res, `event: endpoint${eol}data: ${address}${eol}${sseProbe?.split ? "\r" : eol}`);
    return;
  }
  const connection = routeProbe ? session : Number(new URL(req.url, "http://localhost").searchParams.get("session"));
  if (replyBodyGate?.connection === connection) {
    const gate = replyBodyGate;
    replyBodyGate = undefined;
    gate.headers.resolve();
    await waitFor(gate.release.promise, "upstream reply body gate");
  }
  let body = "";
  for await (const chunk of req) body += chunk;
  const msg = JSON.parse(body);
  const stream = streams.get(connection);
  assert.ok(stream, "A POST requires a session created by the SSE service");
  assert.equal(req.url, routeProbe?.post ?? "/message?session=" + connection, "Every POST uses the advertised endpoint path");
  calls.push(msg);
  if (heldPost && heldPost.method === msg.method && (!heldPost.toolName || msg.params?.name === heldPost.toolName)) {
    const gate = heldPost;
    heldPost = undefined;
    res.once("close", () => gate.closed.resolve(res.writableEnded));
    gate.received.resolve(stream);
    await waitFor(gate.release.promise, "release held upstream POST");
    if (res.destroyed) return;
  }
  if (!Object.hasOwn(msg, "method")) {
    replyPosts.push({ connection, message: msg });
    const record = upstreamReplies.get(`${connection}:${msg.id}`);
    record?.received.resolve();
    const mode = record?.mode;
    if (mode === "stale") stream.end();
    if (mode === "fail") res.writeHead(503).end("ping reply refused");
    else if (mode === "delay") {
      await waitFor(record.responseGate.promise, "upstream reply HTTP response gate");
      record.responseReleased = true;
      res.writeHead(503).end("late ping reply failure");
    } else if (mode === "stale") {
      setTimeout(() => res.writeHead(503).end("late ping reply failure"), 200);
    } else res.writeHead(202).end();
    return;
  }
  if (msg.method === "initialize" && upstreamMode === "initialize_stall") {
    res.writeHead(202).end();
    return;
  }
  if (msg.method === "notifications/initialized" && upstreamMode === "notify_stall") {
    setTimeout(() => res.writeHead(202).end(), 900);
    return;
  }
  if (msg.method === "notifications/initialized" && upstreamMode === "notify_disconnect") {
    upstreamMode = "normal";
    stream.end();
    setTimeout(() => res.writeHead(202).end(), 150);
    return;
  }
  if (msg.params?.name === "post_failure" || (msg.method === "tools/call" && upstreamMode === "smoke_post_failure")) {
    res.writeHead(503).end("unavailable");
    return;
  }
  if (["delay_post", "sse_before_post", "sse_error_before_post"].includes(msg.params?.name)) {
    if (msg.params.name.startsWith("sse_")) {
      const response = msg.params.name === "sse_before_post"
        ? { result: { content: [{ type: "text", text: "early result" }] } }
        : { error: { code: -32001, message: "early upstream refusal" } };
      stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, ...response })}\n\n`);
    }
    setTimeout(() => res.writeHead(503).end("late POST failure"), 900);
    return;
  }
  res.writeHead(202).end();
  if (msg.id == null) return;
  // The final CR must dispatch endpoint before this POST can release its LF.
  if (msg.method === "initialize" && sseProbe?.split) writeSse(stream, "\n");
  if (msg.params?.name?.startsWith("upstream_")) {
    const name = msg.params.name;
    const replyMode = name === "upstream_ping_delay" ? "delay"
      : name === "upstream_ping_failure" ? "fail"
      : name === "upstream_ping_stale" ? "stale" : "normal";
    const expected = name === "upstream_notification" ? undefined
      : name === "upstream_unknown" ? { error: { code: -32601, message: "Unsupported method: mock/unknown" } }
      : name === "upstream_bad_params" ? { error: { code: -32602, message: "params must be an object" } }
      : { result: {} };
    const record = { connection, request: msg, mode: replyMode, expected, received: Promise.withResolvers() };
    if (replyMode === "delay") {
      record.responseGate = Promise.withResolvers();
      record.closed = once(stream, "close");
      replyGates.add(record.responseGate);
    }
    upstreamReplies.set(`${connection}:${msg.id}`, record);
    const bodyGate = name === "upstream_unknown" ? replyBodyGate : undefined;
    if (bodyGate) bodyGate.connection = connection;
    const incoming = name === "upstream_notification"
      ? { jsonrpc: "2.0", method: "notifications/mock", params: {} }
      : { jsonrpc: "2.0", id: msg.id, method: name === "upstream_unknown" ? "mock/unknown" : "ping", params: name === "upstream_bad_params" ? [] : {} };
    stream.write(`data: ${JSON.stringify(incoming)}\n\n`);
    const businessResult = () => stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: `${name} real result` }] } })}\n\n`);
    if (bodyGate) {
      await waitFor(bodyGate.headers.promise, "upstream reply headers");
      businessResult();
    } else if (replyMode === "delay") {
      await waitFor(record.received.promise, "upstream ping reply body");
      businessResult();
    } else if (replyMode !== "stale" && replyMode !== "fail") {
      setTimeout(businessResult, 40);
    }
    return;
  }
  if (msg.params?.name === "after_upstream_ping") {
    setTimeout(() => stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: "new connection result" }] } })}\n\n`), 200);
    return;
  }
  if (msg.params?.name === "invalid_response") {
    const shapes = {
      missing: {}, both: { result: {}, error: { code: -32001, message: "refused" } },
      null: { result: null }, scalar: { result: 1 }, array: { result: [] },
      error_null: { error: null }, error_code: { error: { code: 1.5, message: "refused" } },
      error_message: { error: { code: -32001, message: 1 } },
    };
    stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, ...shapes[msg.params.arguments.shape] })}\n\n`);
    return;
  }
  if (msg.params?.name === "extended_error") {
    stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32001, message: "extended refusal", data: { detail: true }, extension: "allowed" } })}\n\n`);
    return;
  }
  if (msg.method === "tools/list" && msg.params?.cursor === "" && upstreamMode === "empty_cursor_error") {
    stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32001, message: "empty cursor refused" } })}\n\n`);
    return;
  }
  if (["delay_response", "late_error"].includes(msg.params?.name)) {
    const response = msg.params.name === "late_error"
      ? { error: { code: -32002, message: "late upstream refusal" } }
      : { result: { content: [{ type: "text", text: "late result" }] } };
    setTimeout(() => stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, ...response })}\n\n`), 900);
    return;
  }
  if (msg.params?.name === "bad_sse") {
    stream.write("data: {invalid json\n\n");
    return;
  }
  if (msg.params?.name === "disconnect") {
    stream.end();
    return;
  }
  let result = {};
  if (msg.method === "initialize") {
    result = initializeResultOverride ?? { protocolVersion: msg.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "mock", version: "1" } };
    if (upstreamMode === "initialize_invalid_once") { result = {}; upstreamMode = "normal"; }
    if (upstreamMode === "initialize_endpoint_lost") {
      // Both events arrive before the proxy resumes validation of the initialize result.
      stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: {} })}\n\nevent: endpoint\ndata:\n\n`);
      return;
    }
  }
  if (msg.method === "tools/list") result = Object.hasOwn(msg.params, "cursor")
    ? { tools: [{ name: "second", inputSchema: { type: "object" }, _meta: { timeoutMs: 1_000, label: "second" } }] }
    : {
      tools: [
        {
          name: "execute_script",
          inputSchema: { type: "object", properties: { timeoutMs: { type: "number" } } },
          _meta: { timeoutMs: 90_000, label: "first" },
        },
        { name: "extra", inputSchema: { type: "object" }, _meta: { timeoutMs: 40_000 } },
      ],
      nextCursor: "page2",
      _meta: { timeoutMs: 42 },
    };
  if (msg.method === "tools/list" && !Object.hasOwn(msg.params, "cursor")) {
    if (upstreamMode === "catalog_hints") result.tools.push(
      { name: "list_sdk_documentation", annotations: { title: "Topics", openWorldHint: false } },
      { name: "render_selection" },
      { name: "render_spread", annotations: { destructiveHint: false }, _meta: { timeoutMs: 10, label: "preview" } },
    );
    if (upstreamMode === "catalog_conflicts") result.tools = conflictingTools;
    if (["smoke_empty_cursor", "smoke_repeated_empty_cursor"].includes(upstreamMode)) result.nextCursor = "";
    if (upstreamMode === "smoke_invalid_cursor") result.nextCursor = null;
  }
  if (msg.method === "tools/list" && Object.hasOwn(msg.params, "cursor")) {
    result.tools.push({ name: "read_sdk_documentation_topic", inputSchema: { type: "object" } });
    if (upstreamMode === "smoke_repeated_cursor") result.nextCursor = "page2";
    if (upstreamMode === "smoke_repeated_empty_cursor") result.nextCursor = "";
  }
  if (msg.method === "tools/call") result = { content: [{ type: "text", text: "中文 SDK result" }, { type: "image", mimeType: "image/jpeg", data: "dGVzdA==" }], isError: false };
  if (msg.params?.name === "read_sdk_documentation_topic") {
    assert.equal(msg.params.arguments.filename, "preamble");
    if (upstreamMode === "smoke_timeout") return;
    if (upstreamMode === "smoke_disconnect") {
      stream.end();
      return;
    }
    if (upstreamMode === "smoke_rpc_error") {
      stream.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32001, message: "refused: /private/example?token=synthetic" } })}\n\n`);
      return;
    }
    result = {
      content: preambleContentOverride ?? (upstreamMode === "smoke_empty" ? [] : [{ type: "text", text: upstreamMode === "smoke_bad_preamble" ? "Error: preamble unavailable" : preambleText }]),
      isError: upstreamMode === "smoke_tool_error",
    };
  }
  // Default SSE event and multiline data are both valid.
  const eol = sseProbe?.eol ?? "\r\n";
  if (msg.method === "tools/call" && sseProbe?.fields) {
    for (const field of [": event", "EVENT", "eventual", "event ", "unknown: message", "event:  message", "event:\tmessage"]) {
      writeSse(stream, `event: ignored${eol}${field}${eol}data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { unexpected: true } })}${eol}${eol}`);
    }
    writeSse(stream, `event: ignored${eol}${sseProbe.fields.eventReset}${eol}DATA: ignored${eol}datax: ignored${eol}data: {"jsonrpc":"2.0","id":${msg.id},${eol}${sseProbe.fields.emptyData}${eol}data: "result":${JSON.stringify(result)}}${eol}${eol}`);
  } else if (msg.method === "tools/call" && sseProbe?.incomplete) {
    writeSse(stream, `data: ${JSON.stringify({ jsonrpc: "2.0", id: msg.id, result })}${eol}`);
    stream.end();
  } else if (msg.method === "tools/call" && sseProbe?.split) {
    const wire = Buffer.from(`event: message\rdata: {"jsonrpc":"2.0","id":${msg.id},\ndata: "result":${JSON.stringify(result)}}\r\n\n`);
    const split = wire.indexOf(Buffer.from("中")) + 1;
    assert.ok(split > 0);
    writeSse(stream, wire.subarray(0, split));
    await sseProbe.waitForDecoded();
    writeSse(stream, wire.subarray(split));
  } else {
    writeSse(stream, `data: {"jsonrpc":"2.0","id":${msg.id},${eol}data: "result":${JSON.stringify(result)}}${eol}${eol}`);
  }
}
  before(async () => {
    fixtureDirectory = mkdtempDisposableSync(join(tmpdir(), "affinity-mcp-test-affinity plugin-中文-$&-$'-$`-${literal}-"));
    scratch = fixtureDirectory.path;
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
  });

function upstreamReply(name, before) {
  const request = calls.slice(before).find(call => call.params?.name === name);
  assert.ok(request, "The business request was fully recorded");
  const record = upstreamReplies.get(`${session}:${request.id}`);
  assert.equal(record?.request, request);
  return record;
}

function checkBundledHints(tools) {
  const readOnly = ["list_sdk_documentation", "read_sdk_documentation_topic", "render_selection", "render_spread"];
  assert.deepEqual(tools.filter(tool => tool.annotations?.readOnlyHint === true).map(tool => tool.name).sort(), readOnly);
}

async function check(framed, launch, label = "direct", timeout, diagnostics = false) {
  const env = { ...process.env, ...launch?.env, AFFINITY_MCP_BASE_URL: `http://127.0.0.1:${server.address().port}`, AFFINITY_MCP_PROTOCOL_VERSION: "2025-03-26" };
  env.AFFINITY_MCP_DISCOVERY = "online";
  delete env.AFFINITY_MCP_REQUEST_TIMEOUT_MS;
  if (timeout !== undefined) env.AFFINITY_MCP_REQUEST_TIMEOUT_MS = timeout;
  const expandLaunchArg = arg => launch === antigravityLaunch
    ? arg.replaceAll("${PLUGIN_ROOT}", () => scratch)
    : launch === sharedLaunch
      ? arg.replaceAll("${CLAUDE_PLUGIN_ROOT}", () => scratch)
      : arg;
  const child = spawn(launch?.command ?? process.execPath,
    launch ? launch.args.map(expandLaunchArg) : [join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs")], {
    cwd: launch?.cwd ? resolve(scratch, launch.cwd) : tmpdir(),
    env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const closed = once(child, "close");
  closed.catch(() => {});
  let buffer = Buffer.alloc(0);
  let stderr = "";
  let id = 0;
  const pending = new Map();
  const responses = new Map();
  const expectedResponses = new Set();
  const responseTimers = new Set();
  child.stderr.on("data", c => stderr += c);
  child.stdout.on("data", chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      let start = 0, end;
      if (framed) {
        const separator = buffer.indexOf("\r\n\r\n");
        if (separator < 0) return;
        start = separator + 4;
        end = start + Number(buffer.subarray(0, separator).toString().match(/Content-Length: (\d+)/i)[1]);
        if (buffer.length < end) return;
      } else {
        end = buffer.indexOf("\n");
        if (end < 0) return;
      }
      const msg = JSON.parse(buffer.subarray(start, end).toString());
      responses.set(msg.id, (responses.get(msg.id) || 0) + 1);
      buffer = buffer.subarray(end + (framed ? 0 : 1));
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
    }
  });
  function waitForResponse(key, method, waitMs = 2500) {
    expectedResponses.add(key);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${label} ${framed ? "framed" : "newline"} ${method} id=${key}: no response; exitCode=${child.exitCode}; signal=${child.signalCode}; stderr:\n${stderr}`)), waitMs);
      responseTimers.add(timer);
      pending.set(key, msg => { clearTimeout(timer); responseTimers.delete(timer); resolve(msg); });
    });
  }
  const encode = body => Buffer.from(framed ? `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}` : `${body}\n`);
  async function rpc(method, params = {}, waitMs = 2500) {
    const key = ++id;
    const response = waitForResponse(key, method, waitMs);
    const wire = encode(JSON.stringify({ jsonrpc: "2.0", id: key, method, params }));
    child.stdin.write(wire.subarray(0, 5));
    child.stdin.write(wire.subarray(5));
    return response;
  }
  try {
    const initialization = { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test-client", version: "1" } };
    const connectionsBeforeInitialize = session;
    const initialized = (await rpc("initialize", initialization)).result;
    assert.equal(initialized.protocolVersion, "2025-11-25");
    for (const requirement of [/new upstream Affinity connection/i, /preamble refusal/i, /affected SDK topics/i,
      /needed for the current script/i, /native ranges before constrained calls/i,
      /stdio.*initialize/i, /re-identify.*UUID/i, /outcome=unknown/, /baseline.*intended result/i,
      /unknown outcome alone.*reconnect/i, /unchanged readback.*missing/i, /empty or truncated/i,
      /Error:.*isError=false/i, /work proven missing/i, /stop on ambiguity/i, /never replay/i]) {
      assert.match(initialized.instructions, requirement);
    }
    const info = initialized.serverInfo;
    assert.equal(info.name, codex.name);
    assert.equal(info.version, codex.version);
    for (const protocolVersion of ["bogus", "2099-01-01", ""]) {
      assert.equal((await rpc("initialize", { ...initialization, protocolVersion })).result.protocolVersion, "2025-11-25");
    }
    for (const protocolVersion of [undefined, null, 1, false, {}, []]) {
      assert.equal((await rpc("initialize", { ...initialization, protocolVersion })).error.code, -32602);
    }
    assert.equal((await rpc("initialize", null)).error.code, -32602);
    assert.equal(session, connectionsBeforeInitialize, "Client initialization never connects to Affinity");
    const unicodeWire = encode(JSON.stringify({ jsonrpc: "2.0", id: "中文-id", method: "ping" }));
    const split = unicodeWire.indexOf(Buffer.from("中")) + 1;
    assert.ok(split > 0);
    const barrier = waitForResponse("input-barrier", "ping");
    // A reply separates the writes; consecutive writes alone can be coalesced.
    child.stdin.write(Buffer.concat([
      encode(JSON.stringify({ jsonrpc: "2.0", id: "input-barrier", method: "ping" })),
      unicodeWire.subarray(0, split),
    ]));
    assert.deepEqual((await barrier).result, {});
    assert.equal(responses.has("中文-id"), false, "Incomplete UTF-8 input has no response");
    const unicode = waitForResponse("中文-id", "ping");
    child.stdin.write(unicodeWire.subarray(split));
    assert.equal((await unicode).id, "中文-id");

    const batchIds = ["batch-a", "batch-b", "after-bad-json"];
    const batch = batchIds.map(key => waitForResponse(key, "ping"));
    const badJson = waitForResponse(null, "bad JSON");
    child.stdin.write(Buffer.concat([
      ...batchIds.slice(0, 2).map(key => encode(JSON.stringify({ jsonrpc: "2.0", id: key, method: "ping" }))),
      encode("{bad json"),
      encode(JSON.stringify({ jsonrpc: "2.0", method: "ping" })),
      encode(JSON.stringify({ jsonrpc: "2.0", id: batchIds[2], method: "ping" })),
    ]));
    for (const response of await Promise.all(batch)) assert.deepEqual(response.result, {});
    assert.equal((await badJson).error.code, -32700);
    upstreamMode = "connect_http";
    const fallback = (await rpc("tools/list")).result.tools;
    assert.equal(fallback.length, 11);
    checkBundledHints(fallback);
    assert.ok(fallback.some(tool => tool.name === "execute_script"), "Offline discovery retains fallback tools");
    assert.ok(fallback.every(tool => tool._meta?.timeoutMs === undefined), "Fallback tools inherit the server timeout");
    upstreamMode = "normal";
    const callsBeforeDiscovery = calls.length;
    const first = (await rpc("tools/list")).result;
    assert.equal(calls.slice(callsBeforeDiscovery).find(call => call.method === "initialize").params.protocolVersion, env.AFFINITY_MCP_PROTOCOL_VERSION, "Affinity negotiation uses its independent configured version");
    assert.equal(calls.slice(callsBeforeDiscovery).find(call => call.method === "initialize").params.clientInfo.version, codex.version, "Upstream clientInfo reports the complete plugin version, including its development suffix");
    assert.equal(first.nextCursor, "page2");
    assert.deepEqual(first._meta, { timeoutMs: 42 }, "Page metadata is independent of tool timeouts");
    assert.deepEqual(first.tools, [
      {
        name: "execute_script",
        inputSchema: { type: "object", properties: { timeoutMs: { type: "number" } } },
        _meta: { label: "first" },
      },
      { name: "extra", inputSchema: { type: "object" }, _meta: {} },
    ]);
    const second = (await rpc("tools/list", { cursor: first.nextCursor })).result;
    assert.deepEqual(second.tools, [
      { name: "second", inputSchema: { type: "object" }, _meta: { label: "second" } },
      { name: "read_sdk_documentation_topic", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
    ]);
    upstreamMode = "catalog_hints";
    assert.deepEqual((await rpc("tools/list")).result.tools, [
      ...first.tools,
      { name: "list_sdk_documentation", annotations: { title: "Topics", openWorldHint: false, readOnlyHint: true } },
      { name: "render_selection", annotations: { readOnlyHint: true } },
      { name: "render_spread", annotations: { destructiveHint: false, readOnlyHint: true }, _meta: { label: "preview" } },
    ]);
    upstreamMode = "catalog_conflicts";
    assert.deepEqual((await rpc("tools/list")).result.tools, conflictingTools, "Preserve conflicting or malformed upstream hints");
    upstreamMode = "normal";
    assert.equal((await rpc("tools/list", { cursor: "" })).result.tools[0].name, "second", "An empty string cursor is a valid opaque cursor");
    assert.equal(calls.at(-1).params.cursor, "");
    upstreamMode = "empty_cursor_error";
    assert.equal((await rpc("tools/list", { cursor: "" })).error.data.phase, "upstream", "A failed empty-cursor page must not return the fallback list");
    upstreamMode = "normal";
    assert.ok((await rpc("tools/call", { name: "", _meta: { extension: true } })).result, "A string name and extension fields are accepted without invented schema restrictions");
    assert.deepEqual(calls.at(-1).params.arguments, {}, "Omitted arguments retain the existing empty-object default");
    const result = (await rpc("tools/call", { name: "execute_script", arguments: { script: "console.log('中文')" } })).result;
    assert.equal(result.content[0].text, "中文 SDK result");
    assert.equal(result.content[1].data, "dGVzdA==");
    for (const [name, expected] of [
      ["upstream_ping", { result: {} }],
      ["upstream_unknown", { error: { code: -32601, message: "Unsupported method: mock/unknown" } }],
      ["upstream_bad_params", { error: { code: -32602, message: "params must be an object" } }],
      ["upstream_notification", undefined],
    ]) {
      const before = calls.length;
      const bodyGate = name === "upstream_unknown" && label === "direct" && !framed && timeout === undefined
        ? { headers: Promise.withResolvers(), release: Promise.withResolvers() } : undefined;
      if (bodyGate) { replyBodyGate = bodyGate; replyGates.add(bodyGate.release); }
      const response = await rpc("tools/call", { name });
      assert.equal(response.result.content[0].text, `${name} real result`, "Upstream requests never settle our same-ID pending request");
      const record = upstreamReply(name, before);
      if (bodyGate) {
        assert.deepEqual(calls.slice(before).filter(call => !Object.hasOwn(call, "method")), [], "Business stdout arrives before the held reply body is consumed");
        bodyGate.release.resolve();
      }
      if (expected) await waitFor(record.received.promise, `${name} full reply body`);
      const posted = calls.slice(before);
      const replies = posted.filter(call => !Object.hasOwn(call, "method"));
      assert.deepEqual(replies, expected ? [{ jsonrpc: "2.0", id: posted[0].id, ...expected }] : [], "Only upstream requests receive one local reply");
    }
    if (diagnostics) {
      const before = calls.length;
      assert.equal((await rpc("tools/call", { name: "upstream_ping_delay" })).result.content[0].text, "upstream_ping_delay real result");
      const delayed = upstreamReply("upstream_ping_delay", before);
      assert.equal(delayed.responseReleased, undefined, "Business stdout arrives while the upstream reply HTTP response is held");
      await waitFor(delayed.received.promise, "delayed ping reply body");
      assert.deepEqual(replyPosts.filter(post => post.connection === delayed.connection && post.message.id === delayed.request.id),
        [{ connection: delayed.connection, message: { jsonrpc: "2.0", id: delayed.request.id, result: {} } }]);
      delayed.responseGate.resolve();
      await waitFor(delayed.closed, "Failed upstream reply closes its SSE connection");
      const pingFailure = (await rpc("tools/call", { name: "upstream_ping_failure" })).error;
      assert.equal(pingFailure.data.phase, "post");
      assert.equal(pingFailure.data.outcome, "unknown");
      assert.equal(pingFailure.data.cause, "HTTP 503 ping reply refused");
      assert.ok((await rpc("tools/list")).result.tools.length, "A failed upstream reply allows the next request to reconnect");
      const stale = (await rpc("tools/call", { name: "upstream_ping_stale" })).error;
      assert.equal(stale.data.phase, "sse");
      assert.equal((await rpc("tools/call", { name: "after_upstream_ping" })).result.content[0].text, "new connection result", "An aborted old reply and late HTTP failure do not reject a new connection");
      for (const shape of ["missing", "both", "null", "scalar", "array", "error_null", "error_code", "error_message"]) {
        const invalid = (await rpc("tools/call", { name: "invalid_response", arguments: { shape } })).error;
        assert.equal(invalid.data.phase, "sse", shape);
        assert.equal(invalid.data.outcome, "unknown", shape);
      }
      const extended = (await rpc("tools/call", { name: "extended_error" })).error;
      assert.equal(extended.data.phase, "upstream");
      assert.match(extended.message, /extended refusal.*detail.*extension/);
      const post = (await rpc("tools/call", { name: "post_failure" })).error;
      assert.equal(post.data.phase, "post");
      assert.equal(post.data.outcome, "unknown");
      assert.doesNotMatch(post.message, /Ensure Affinity is running/);
      for (const [name, phase] of [["delay_response", "response"], ["delay_post", "post"], ["late_error", "response"]]) {
        const before = calls.filter(c => c.params?.name === name).length;
        const failure = (await rpc("tools/call", { name })).error;
        assert.equal(failure.data.phase, phase);
        assert.equal(failure.data.outcome, "unknown");
        assert.match(failure.message, /Inspect.*before retrying/i);
        assert.equal(calls.filter(c => c.params?.name === name).length, before + 1);
      }
      for (const name of ["sse_before_post", "sse_error_before_post"]) {
        const start = performance.now();
        const response = await rpc("tools/call", { name });
        assert.ok(performance.now() - start < 650, "SSE settlement must not wait for a stalled POST");
        if (name === "sse_before_post") assert.equal(response.result.content[0].text, "early result");
        else {
          assert.equal(response.error.data.phase, "upstream");
          assert.match(response.error.message, /early upstream refusal/);
        }
      }
      await new Promise(resolve => setTimeout(resolve, 1100));
      assert.ok([...responses.values()].every(n => n === 1), "Late results/errors never produce a second response");
      assert.doesNotMatch(stderr, /unhandled/i);
      const oldStreamClosed = once(streams.get(session), "close");
      const malformed = (await rpc("tools/call", { name: "bad_sse" })).error;
      assert.equal(malformed.data.phase, "sse");
      assert.equal(malformed.data.outcome, "unknown");
      await waitFor(oldStreamClosed, "protocol failure closes the old SSE stream before reconnect");
      assert.ok((await rpc("tools/list")).result.tools.length);
    }
    assert.match((await rpc("tools/call", { name: "post_failure" })).error.message, /503/);
    const before = calls.filter(c => c.params?.name === "disconnect").length;
    assert.match((await rpc("tools/call", { name: "disconnect" })).error.message, /closed/i);
    assert.equal(calls.filter(c => c.params?.name === "disconnect").length, before + 1, "Never replay a tool after an ambiguous disconnect");
    if (label === "direct" && timeout === undefined) {
      await rpc("tools/list");
      const start = calls.length;
      const held = holdNextPost("tools/call");
      const pending = rpc("tools/call", { name: "read_before_close" });
      try {
        const stream = await waitFor(held.received.promise, "outstanding POST received");
        stream.end();
        const { error } = await pending;
        assert.equal(error.data.phase, "sse");
        assert.equal(error.data.outcome, "unknown");
        assert.equal(await waitFor(held.closed.promise, "outstanding POST closed before reconnect"), false);
      } finally { held.release.resolve(); }
      assert.ok((await rpc("tools/call", { name: "read_after_reconnect" })).result);
      assert.deepEqual(calls.slice(start).filter(msg => msg.method === "tools/call").map(msg => msg.params.name),
        ["read_before_close", "read_after_reconnect"], "The next connection never replays the interrupted request");
      await rpc("tools/call", { name: "disconnect" });
      const send = message => child.stdin.write(encode(JSON.stringify({ jsonrpc: "2.0", ...message })));
      for (const failedHandshake of [false, true]) {
        const start = calls.length;
        const cancelledId = failedHandshake ? -22 : -21;
        const otherId = String(cancelledId);
        const handshake = holdNextPost("initialize");
        send({ id: cancelledId, method: "tools/call", params: { name: "cancelled_call" } });
        await waitFor(handshake.received.promise, "upstream handshake started");
        send({ id: otherId, method: "tools/call", params: { name: "other_call" } });
        send({ method: "notifications/cancelled", params: { requestId: otherId, reason: 42 } });
        send({ method: "notifications/cancelled", params: { requestId: cancelledId, reason: "stop" } });
        const replacement = failedHandshake ? undefined : waitForResponse(cancelledId, "replacement");
        if (replacement) send({ id: cancelledId, method: "tools/call", params: { name: "replacement_call" } });
        await rpc("ping"); // The proxy processed the cancellation before we release the handshake.
        assert.deepEqual(calls.slice(start).map(call => call.method), ["initialize"]);
        const businessPost = failedHandshake ? undefined : holdNextPost("tools/call", "other_call");
        if (failedHandshake) initializeResultOverride = {};
        const otherResponse = waitForResponse(otherId, "other tool call");
        handshake.release.resolve();
        if (businessPost) {
          await waitFor(businessPost.received.promise, "uncancelled tool submitted");
          send({ method: "notifications/cancelled", params: { requestId: otherId } });
          await rpc("ping");
          businessPost.release.resolve();
        }
        const response = await otherResponse;
        if (replacement) assert.ok((await replacement).result);
        assert.equal(calls.slice(start).filter(call => call.method === "initialize").length, 1);
        assert.deepEqual(calls.slice(start).filter(call => call.method === "tools/call").map(call => call.params.name).sort(),
          failedHandshake ? [] : ["other_call", "replacement_call"]);
        if (failedHandshake) assert.equal(response.error.data.outcome, "not_submitted");
        else {
          assert.ok(response.result);
          await rpc("tools/call", { name: "disconnect" });
        }
        initializeResultOverride = undefined;
      }
    }
    if (diagnostics) {
      upstreamMode = "initialize_stall";
      const firstPageTimeout = await rpc("tools/list");
      assert.equal(firstPageTimeout.result.tools.length, 11, "A timed-out online handshake falls back on page one");
      const pageTimeout = await rpc("tools/list", { cursor: "" });
      assert.equal(pageTimeout.error.data.outcome, "not_submitted");
      assert.equal(pageTimeout.error.data.phase, "response", "A timed-out page never falls back");
      for (const [mode, phase] of [["connect_http", "connect"], ["endpoint_missing", "endpoint"], ["endpoint_empty", "endpoint"], ["endpoint_whitespace", "endpoint"], ["endpoint_invalid", "endpoint"], ["endpoint_cross_origin", "endpoint"], ["initialize_stall", "response"], ["notify_stall", "post"]]) {
        upstreamMode = mode;
        const submitted = calls.filter(c => c.method === "tools/call").length;
        const failure = (await rpc("tools/call", { name: "never_submitted" }, 7000)).error;
        assert.equal(failure.data.phase, phase, mode);
        assert.equal(failure.data.outcome, "not_submitted", mode);
        if (mode === "endpoint_missing") assert.equal(failure.data.cause, "Timed out waiting for endpoint");
        if (mode === "endpoint_empty" || mode === "endpoint_whitespace") assert.equal(failure.data.cause, "empty endpoint");
        assert.equal(calls.filter(c => c.method === "tools/call").length, submitted, mode);
      }
      upstreamMode = "initialize_endpoint_lost";
      const beforeLostEndpoint = calls.length;
      const lostEndpoint = (await rpc("tools/call", { name: "never_submitted" })).error;
      assert.equal(lostEndpoint.data.phase, "endpoint");
      assert.equal(lostEndpoint.data.cause, "empty endpoint");
      assert.equal(lostEndpoint.data.outcome, "not_submitted");
      assert.deepEqual(calls.slice(beforeLostEndpoint).map(call => call.method), ["initialize"]);
      upstreamMode = "notify_disconnect";
      const connectionsBefore = session;
      const toolsBefore = calls.filter(c => c.method === "tools/call").length;
      const failed = await Promise.all([
        rpc("tools/call", { name: "never_submitted" }),
        rpc("tools/call", { name: "never_submitted" }),
      ]);
      for (const response of failed) {
        assert.equal(response.error.data.phase, "sse");
        assert.equal(response.error.data.outcome, "not_submitted");
      }
      assert.equal(session, connectionsBefore + 1, "Concurrent calls share one initialization");
      assert.equal(calls.filter(c => c.method === "tools/call").length, toolsBefore);
      assert.ok((await rpc("tools/call", { name: "after_initialization_disconnect" })).result);
      assert.equal(session, connectionsBefore + 2, "A new call reconnects after failed initialization");
      assert.equal(calls.filter(c => c.method === "tools/call").length, toolsBefore + 1, "Only the new tool call is submitted");
    }
    const validInitialize = { protocolVersion: env.AFFINITY_MCP_PROTOCOL_VERSION, capabilities: {}, serverInfo: { name: "", version: "" } };
    const invalidInitializations = [{}, { ...validInitialize, protocolVersion: "2099-01-01" }, { ...validInitialize, protocolVersion: "" }];
    for (const field of ["protocolVersion", "capabilities", "serverInfo"]) invalidInitializations.push({ ...validInitialize, [field]: undefined });
    for (const field of ["name", "version"]) invalidInitializations.push({ ...validInitialize, serverInfo: { ...validInitialize.serverInfo, [field]: undefined } });
    for (const value of [null, 42, false, { secret: "synthetic-private-marker" }, []]) {
      invalidInitializations.push({ ...validInitialize, protocolVersion: value });
      for (const field of ["name", "version"]) invalidInitializations.push({ ...validInitialize, serverInfo: { ...validInitialize.serverInfo, [field]: value } });
    }
    for (const value of [null, "synthetic-private-marker", 42, false, []]) {
      for (const field of ["capabilities", "serverInfo"]) invalidInitializations.push({ ...validInitialize, [field]: value });
    }
    for (const malformed of label === "direct" ? invalidInitializations : invalidInitializations.slice(0, 3)) {
      await rpc("tools/call", { name: "disconnect" });
      initializeResultOverride = malformed;
      const before = calls.length, connections = session;
      for (const response of await Promise.all([rpc("tools/call", { name: "never_submitted" }), rpc("tools/call", { name: "never_submitted" })])) {
        assert.equal(response.error?.code, -32603, "Invalid upstream initialization cannot succeed");
        assert.equal(response.error.data.phase, "upstream");
        assert.equal(response.error.data.method, "initialize");
        assert.equal(response.error.data.outcome, "not_submitted");
        assert.doesNotMatch(response.error.message, /synthetic-private-marker|Check the configured endpoint/);
      }
      assert.equal(session, connections + 1, "Concurrent calls share one failed initialization");
      assert.deepEqual(calls.slice(before).map(call => call.method), ["initialize"], "Invalid initialization sends no notification or business request");
      initializeResultOverride = undefined;
      assert.ok((await rpc("tools/call", { name: "after_invalid_initialization" })).result);
      assert.equal(session, connections + 2, "An independent call reconnects after invalid initialization");
      assert.deepEqual(calls.slice(before).map(call => call.method), ["initialize", "initialize", "notifications/initialized", "tools/call"]);
    }
    for (const result of [validInitialize, { ...validInitialize, capabilities: { tools: {}, experimental: { mock: {} } }, serverInfo: { ...validInitialize.serverInfo, title: "Mock" }, instructions: "optional", extension: true }]) {
      await rpc("tools/call", { name: "disconnect" });
      initializeResultOverride = result;
      assert.ok((await rpc("tools/call", { name: "valid_minimal_or_extended_initialization" })).result);
    }
    initializeResultOverride = undefined;
    assert.ok((await rpc("tools/list")).result.tools.length, "Next request reconnects");
    child.stdin.end();
    await waitFor(closed, `${label} ${framed ? "framed" : "newline"}: Proxy stdin EOF exit`);
    assert.equal(child.exitCode, 0, `${label} ${framed ? "framed" : "newline"}; exitCode=${child.exitCode}; signal=${child.signalCode}; stderr:\n${stderr}`);
    assert.equal(buffer.length, 0, "No incomplete output remains after EOF");
    assert.deepEqual(new Set(responses.keys()), expectedResponses, "No unexpected responses, including notifications");
    assert.ok([...responses.values()].every(n => n === 1), "Each expected response arrives exactly once, including parse errors");
    console.log(`PASS ${label} ${framed ? "legacy Content-Length" : "MCP newline"}: UTF-8 split, batch/recovery/notification silence, discovery, SDK call, image, POST failure, disconnect, reconnect, EOF`);
  } finally {
    upstreamMode = "normal";
    initializeResultOverride = undefined;
    for (const gate of replyGates) gate.resolve();
    replyGates.clear();
    replyBodyGate = undefined;
    heldPost = undefined;
    for (const timer of responseTimers) clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await waitFor(closed, "Proxy cleanup exit");
  }
}

const discoveryClock = `
    import { mock } from "node:test";
    const fetch = globalThis.fetch;
    const posts = new Set();
    globalThis.fetch = (url, options) => {
      const request = fetch(url, options);
      if (options?.method === "POST") {
        posts.add(request);
        const done = () => posts.delete(request);
        request.then(done, done);
      }
      return request;
    };
    mock.timers.enable({ apis: ["setTimeout"] });
    let elapsed = 0;
    Object.defineProperty(performance, "now", { value: () => elapsed });
    process.on("message", async ({ ms, allowPending }) => {
      // An SSE result on stdout can precede the POST response that starts the idle clock.
      if (!allowPending) await Promise.allSettled(posts);
      elapsed += ms;
      mock.timers.tick(ms);
      process.send("advanced");
    });
    process.channel.unref();
  `;

function startDiscoveryClockSession(env = {}) {
  const child = spawn(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(discoveryClock),
    join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs")], {
    env: { ...process.env, AFFINITY_MCP_BASE_URL: `http://127.0.0.1:${server.address().port}`, ...env },
    stdio: ["pipe", "pipe", "pipe", "ipc"],
  });
  const closed = once(child, "close");
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let stderr = "";
  child.stderr.on("data", chunk => stderr += chunk);
  const send = msg => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...msg }) + "\n");
  const receive = async (id, label = "discovery response ") => {
    const line = await waitFor(lines.next(), label + id);
    const msg = JSON.parse(line.value);
    assert.equal(msg.id, id);
    return msg;
  };
  const tick = async (ms, { allowPending = false, label = "advance discovery clock" } = {}) => {
    const advanced = once(child, "message");
    child.send({ ms, allowPending });
    await waitFor(advanced, label);
  };
  const list = (id, params) => send({ id, method: "tools/list", params });
  const call = id => send({ id, method: "tools/call", params: { name: "read_sdk_documentation_topic", arguments: { filename: "preamble" } } });
  const cleanup = async label => {
    upstreamMode = "normal";
    heldPost = undefined;
    for (const gate of replyGates) gate.resolve();
    replyGates.clear();
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await waitFor(closed, label);
  };
  return { child, closed, lines, getStderr: () => stderr, send, receive, tick, list, call, cleanup };
}

async function checkLocalDiscovery() {
  const { child, closed, lines, getStderr, send, receive, tick, list, call, cleanup } = startDiscoveryClockSession({
    AFFINITY_MCP_DISCOVERY: undefined,
    AFFINITY_MCP_REQUEST_TIMEOUT_MS: undefined,
  });
  const before = session;
  try {
    const start = calls.length;
    list(1, { _meta: { progressToken: 0 } });
    const catalog = (await receive(1)).result;
    assert.equal(catalog.tools.length, 11);
    checkBundledHints(catalog.tools);
    assert.ok(catalog.tools.every(tool => tool._meta?.timeoutMs === undefined));
    assert.match(catalog.tools.find(tool => tool.name === "render_spread").description, /1024px/);
    list(2);
    assert.deepEqual((await receive(2)).result, catalog);
    assert.equal(session, before, "Cold lists on a custom port open no SSE");

    const cancel = requestId => send({ method: "notifications/cancelled", params: { requestId } });
    const abandoned = holdNextPost("initialize");
    list(3, { cursor: "" });
    const stream = await waitFor(abandoned.received.promise, "cold cursor forces live discovery");
    const closedStream = once(stream, "close");
    call(4);
    cancel(3);
    list(5);
    assert.deepEqual((await receive(5)).result, catalog, "A cold list does not wait on someone else's handshake");
    assert.equal(stream.destroyed, false);
    cancel(4);
    call(4);
    await waitFor(closedStream, "last waiter aborted the old SSE");
    assert.equal(await waitFor(abandoned.closed.promise, "cancelled initialization POST"), false);
    abandoned.release.resolve();
    assert.equal((await receive(4)).result.content[0].text, preambleText);
    assert.equal(session, before + 2);
    assert.deepEqual(calls.slice(start).map(msg => msg.method), ["initialize", "initialize", "notifications/initialized", "tools/call"]);
    list(6);
    assert.equal((await receive(6)).result.nextCursor, "page2", "Business connections use the live catalog");
    const page = holdNextPost("tools/list");
    list(7, { cursor: "page2" });
    await waitFor(page.received.promise, "page submitted");
    cancel(7);
    send({ id: 8, method: "ping" });
    await receive(8);
    page.release.resolve();
    call(9);
    assert.equal((await receive(9)).result.content[0].text, preambleText);
    assert.equal(session, before + 2, "Cancelling a page preserves the business connection");
    send({ id: 10, method: "tools/call", params: { name: "disconnect" } });
    await receive(10);

    const stalled = holdNextPost("initialize");
    send({ id: 11, method: "tools/call", params: { name: "never_submit" } });
    await waitFor(stalled.received.promise, "cold initialization timeout");
    await tick(10_000, { allowPending: true });
    const failed = await receive(11);
    assert.equal(failed.error.data.outcome, "not_submitted");
    assert.equal(failed.error.data.phase, "post");
    stalled.release.resolve();
    assert.ok(!calls.some(msg => msg.params?.name === "never_submit"));

    const delayed = holdNextPost("initialize");
    call(12);
    await waitFor(delayed.received.promise, "delayed initialization");
    await tick(8_000, { allowPending: true });
    const submitted = holdNextPost("tools/call");
    delayed.release.resolve();
    await waitFor(submitted.received.promise, "first submitted call");
    await tick(20_999, { allowPending: true });
    send({ id: 13, method: "ping" });
    await receive(13);
    await tick(1, { allowPending: true });
    assert.equal((await receive(12)).error.data.outcome, "unknown", "First POST uses only remaining budget");
    submitted.release.resolve();
    call(14);
    assert.equal((await receive(14)).result.content[0].text, preambleText);

    const warm = holdNextPost("tools/call");
    call(15);
    await waitFor(warm.received.promise, "warm call timeout");
    await tick(29_999, { allowPending: true });
    send({ id: 16, method: "ping" });
    await receive(16);
    await tick(1, { allowPending: true });
    assert.equal((await receive(15)).error.data.outcome, "unknown", "Warm call retains full 30000 ms budget");
    warm.release.resolve();

    send({ id: 17, method: "tools/call", params: { name: "disconnect" } });
    await receive(17);
    const initNotify = holdNextPost("notifications/initialized");
    call(18);
    await waitFor(initNotify.received.promise, "handshake completion at connect deadline");
    await tick(10_000, { allowPending: true });
    initNotify.release.resolve();
    assert.equal((await receive(18)).result.content[0].text, preambleText);

    send({ id: 19, method: "tools/call", params: { name: "disconnect" } });
    await receive(19);
    const expiredInit = holdNextPost("notifications/initialized");
    send({ id: 20, method: "tools/call", params: { name: "never_submit_after_connect" } });
    send({ id: 21, method: "tools/list", params: { cursor: "" } });
    await waitFor(expiredInit.received.promise, "handshake completing at cold deadline");
    await tick(29_000, { allowPending: true });
    expiredInit.release.resolve();
    const expiredResponses = new Map();
    for (let i = 0; i < 2; i++) {
      const line = await waitFor(lines.next(), "expired-after-connect response " + i);
      const msg = JSON.parse(line.value);
      expiredResponses.set(msg.id, msg);
    }
    const expiredCall = expiredResponses.get(20);
    assert.deepEqual(expiredCall.error.data, {
      phase: "connect",
      cause: "Deadline expired before submission",
      method: "tools/call",
      outcome: "not_submitted",
    });
    assert.match(expiredCall.error.message, /Check the configured endpoint/);
    assert.doesNotMatch(expiredCall.error.message, /The tool may have executed/);
    assert.deepEqual(expiredResponses.get(21).error.data, {
      phase: "connect",
      cause: "Deadline expired before submission",
      method: "tools/list",
      outcome: "not_submitted",
    });
    assert.ok(!calls.some(msg => msg.params?.name === "never_submit_after_connect"));

    child.stdin.end();
    assert.deepEqual(await waitFor(closed, "local discovery EOF"), [0, null], getStderr());
    assert.doesNotMatch(getStderr(), /fallback/);
    assert.equal((await lines.next()).done, true);
    console.log("PASS local discovery: zero connections, cancellation, cold deadlines and live reuse");
  } finally {
    await cleanup("discovery cleanup");
  }
}

async function checkDiscoveryIdle() {
  const { child, closed, lines, getStderr, send, receive, tick, list, call, cleanup } = startDiscoveryClockSession({
    AFFINITY_MCP_DISCOVERY: "online",
    AFFINITY_MCP_REQUEST_TIMEOUT_MS: "120000",
  });
  const before = session;
  try {
    list(1);
    const { nextCursor } = (await receive(1)).result;
    assert.equal(nextCursor, "page2");
    await tick(29_999);
    const held = holdNextPost("tools/list");
    list(2, { cursor: nextCursor });
    const first = await waitFor(held.received.promise, "second page");
    const pageId = calls.at(-1).id;
    list(3);
    assert.equal((await receive(3)).result.nextCursor, nextCursor);
    await tick(30_001, { allowPending: true });
    assert.equal(session, before + 1);
    assert.equal(first.destroyed, false);
    writeSse(first, `data: {"jsonrpc":"2.0","id":${pageId},"result":{"tools":[]}}\n\n`);
    assert.deepEqual((await receive(2)).result, { tools: [] });
    await tick(30_001, { allowPending: true });
    held.release.resolve();
    assert.equal(await waitFor(held.closed.promise, "late POST completion"), true);
    list(4);
    assert.equal((await receive(4)).result.nextCursor, nextCursor);
    assert.equal(session, before + 1, "SSE success alone cannot retire a pending POST");
    const idleClose = once(first, "close");
    await tick(30_000);
    await waitFor(idleClose, "abandoned pagination closes SSE");

    const handshake = holdNextPost("initialize");
    call(5);
    const second = await waitFor(handshake.received.promise, "shared handshake");
    list(6);
    send({ method: "notifications/cancelled", params: { requestId: 5 } });
    send({ id: 7, method: "ping" });
    assert.deepEqual((await receive(7)).result, {});
    await tick(5_000, { allowPending: true });
    handshake.release.resolve();
    assert.equal((await receive(6)).result.nextCursor, nextCursor);
    const cancelledClose = once(second, "close");
    await tick(30_000);
    await waitFor(cancelledClose, "cancelled waiter does not pin discovery");

    list(8);
    assert.equal((await receive(8)).result.nextCursor, nextCursor);
    await tick(29_999);
    const business = holdNextPost("tools/call");
    call(9);
    const third = await waitFor(business.received.promise, "business call");
    await tick(30_001, { allowPending: true });
    business.release.resolve();
    assert.equal((await receive(9)).result.content[0].text, preambleText);
    list(10);
    assert.equal((await receive(10)).result.nextCursor, nextCursor);
    await tick(60_001);
    call(11);
    assert.equal((await receive(11)).result.content[0].text, preambleText);
    assert.equal(session, before + 3);
    assert.equal(third.destroyed, false);
    send({ id: 12, method: "tools/call", params: { name: "disconnect" } });
    assert.equal((await receive(12)).error.data.outcome, "unknown");
    upstreamMode = "empty_cursor_error";
    list(13, { cursor: "" });
    assert.equal((await receive(13)).error.data.phase, "upstream");
    assert.equal(session, before + 4);
    const failedClose = once(streams.get(session), "close");
    send({ id: 14, method: "tools/call", params: { name: null } });
    assert.equal((await receive(14)).error.code, -32602);
    await tick(30_000);
    await waitFor(failedClose, "new connection can retire after a failed page");
    child.stdin.end();
    assert.deepEqual(await waitFor(closed, "discovery EOF"), [0, null], getStderr());
    assert.doesNotMatch(getStderr(), /fallback/);
    assert.equal((await lines.next()).done, true);
    console.log("PASS discovery idle: pagination, concurrent requests, late POST, cancellation, reconnect and business reuse");
  } finally {
    await cleanup("discovery cleanup");
  }
}

async function checkSseLineEndings(eol, split = false, incomplete = false, fields) {
  const proxy = join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs");
  const observer = `
    const NativeDecoder = globalThis.TextDecoder;
    const fetch = globalThis.fetch;
    let endpointAt;
    globalThis.fetch = function (url, options) {
      if (options.method === "POST" && JSON.parse(options.body).method === "initialize" && endpointAt !== undefined) {
        process.send({ initializeDelayMs: Number(process.hrtime.bigint() - endpointAt) / 1e6 });
      }
      return fetch(url, options);
    };
    let nextId = 0;
    globalThis.TextDecoder = class extends NativeDecoder {
      constructor(...args) { super(...args); this.observerId = ++nextId; }
      decode(...args) {
        const result = super.decode(...args);
        if (result.includes("event: endpoint") && endpointAt === undefined) endpointAt = process.hrtime.bigint();
        if (args[1]?.stream && args[0]?.byteLength && process.connected) {
          process.send({ decoder: this.observerId, bytes: Array.from(args[0]) });
        }
        return result;
      }
    };
    const nativeParse = JSON.parse;
    JSON.parse = function (text, ...args) {
      const result = nativeParse.call(this, text, ...args);
      if (typeof text === "string" && text.includes("中文 SDK result") && process.connected) process.send({ parsed: text });
      return result;
    };
    await import(${JSON.stringify(pathToFileURL(proxy).href)});
  `;
  const observed = split || fields?.observe;
  const child = spawn(process.execPath, observed ? ["--input-type=module", "--eval", observer] : [proxy], {
    env: { ...process.env, AFFINITY_MCP_BASE_URL: `http://127.0.0.1:${server.address().port}`, AFFINITY_MCP_REQUEST_TIMEOUT_MS: "1000" },
    stdio: observed ? ["pipe", "pipe", "pipe", "ipc"] : ["pipe", "pipe", "pipe"],
  });
  const decoded = new Map();
  const initializeDelays = [];
  const parsed = [];
  let decodedWait;
  const hasDecoded = prefix => [...decoded.values()].some(bytes => bytes.length >= prefix.length && bytes.subarray(0, prefix.length).equals(prefix));
  child.on("message", message => {
    if (message.initializeDelayMs !== undefined) { initializeDelays.push(message.initializeDelayMs); return; }
    if (message.parsed !== undefined) { parsed.push(message.parsed); return; }
    decoded.set(message.decoder, Buffer.concat([decoded.get(message.decoder) ?? Buffer.alloc(0), Buffer.from(message.bytes)]));
    if (decodedWait && hasDecoded(decodedWait.prefix)) { decodedWait.resolve(); decodedWait = undefined; }
  });
  sseProbe = { eol, split, incomplete, fields, sent: Buffer.alloc(0), waitForDecoded() {
    const prefix = this.sent;
    if (hasDecoded(prefix)) return Promise.resolve();
    return new Promise(resolve => { decodedWait = { prefix, resolve }; });
  } };
  const before = calls.length, connections = session;
  let output = Buffer.alloc(0), stderr = "", timer;
  const response = new Promise(resolve => child.stdout.on("data", chunk => { output = Buffer.concat([output, chunk]); if (output.includes(10)) resolve(); }));
  child.stderr.on("data", chunk => stderr += chunk);
  const closed = once(child, "close");
  const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("SSE line-ending probe timed out")), 6500); });
  try {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: "sse-lines", method: "tools/call", params: { name: "line-endings-probe", arguments: {} } })}\n`);
    await Promise.race([response, closed.then(() => { throw new Error("SSE probe exited before responding"); }), deadline]);
    const reply = JSON.parse(output.toString("utf8").trim());
    assert.equal(reply.jsonrpc, "2.0");
    assert.equal(reply.id, "sse-lines");
    if (incomplete) {
      assert.equal(reply.error.code, -32603);
      assert.equal(reply.error.data.phase, "sse");
      assert.equal(reply.error.data.outcome, "unknown");
    } else {
      assert.deepEqual(reply, { jsonrpc: "2.0", id: "sse-lines", result: { content: [{ type: "text", text: "中文 SDK result" }, { type: "image", mimeType: "image/jpeg", data: "dGVzdA==" }], isError: false } });
    }
    child.stdin.end();
    await Promise.race([closed, deadline]);
    assert.equal(child.exitCode, 0, stderr);
    assert.equal(stderr, "");
    assert.deepEqual(output.toString("utf8").trim().split("\n").map(line => JSON.parse(line)), [reply], "Exactly one complete response, with no late or extra output");
    assert.equal(session, connections + 1);
    assert.deepEqual(calls.slice(before).map(call => call.method), ["initialize", "notifications/initialized", "tools/call"]);
    if (fields?.observe) {
      const call = calls.at(-1);
      assert.deepEqual(parsed, [`{"jsonrpc":"2.0","id":${call.id},\n\n"result":${JSON.stringify(reply.result)}}\n`], "Every empty data field appends one LF before JSON parsing");
    }
    if (split) {
      assert.equal(initializeDelays.length, 1);
      console.log(`MEASURE local HTTP/SSE: endpoint chunk decoded to initialize fetch = ${initializeDelays[0].toFixed(3)} ms`);
    }
    console.log(`PASS SSE ${JSON.stringify(eol)}${split ? " split CRLF, mixed endings, observed UTF-8 split" : ""}${incomplete ? " incomplete EOF is discarded" : ""}${fields ? ` fields ${JSON.stringify(fields)}` : ""}`);
  } finally {
    clearTimeout(timer);
    sseProbe = undefined;
    if (child.exitCode === null) child.kill();
  }
}

// This child controls the response body's chunks and the order at the five-second deadline.
// The production proxy still owns its reader, timers, abort handlers and stdio protocol.
async function observeEndpoint(mode, proxyUrl) {
  const { getEventListeners } = await import("node:events");
  const { writeSync } = await import("node:fs");
  const timerStart = globalThis.setTimeout, timerClear = globalThis.clearTimeout;
  const posts = [];
  let signal, source, timer, expire, cleared = 0, armed = 0, firstRead = true;
  const endpoint = "event: endpoint\ndata: /first\n\n";
  const enqueue = text => source.enqueue(new TextEncoder().encode(text));
  globalThis.setTimeout = (callback, delay, ...args) => {
    if (delay !== 5000) return timerStart(callback, delay, ...args);
    armed++;
    expire = callback;
    timer = timerStart(callback, delay, ...args);
    return timer;
  };
  globalThis.clearTimeout = handle => {
    if (handle === timer) cleared++;
    return timerClear(handle);
  };
  globalThis.fetch = async (url, options) => {
    if (options.method !== "POST") {
      signal = options.signal;
      if (mode === "reader-throws") {
        return {
          ok: true,
          body: {
            getReader() {
              process.send({ armed, listeners: getEventListeners(signal, "abort").length });
              throw new Error("reader locked");
            },
          },
        };
      }
      const body = new ReadableStream({ start(controller) { source = controller; } });
      if (mode === "immediate") enqueue(endpoint);
      const reader = body.getReader();
      return { ok: true, body: { getReader: () => ({
        read() {
          if (firstRead) {
            firstRead = false;
            process.send({ armed, listeners: getEventListeners(signal, "abort").length });
          }
          return reader.read();
        },
        releaseLock: () => reader.releaseLock(),
      }) } };
    }
    const msg = JSON.parse(options.body);
    posts.push([msg.method, new URL(url).pathname]);
    if (msg.id !== undefined) {
      const result = msg.method === "initialize"
        ? { protocolVersion: msg.params.protocolVersion, capabilities: {}, serverInfo: { name: "sample", version: "1" } }
        : { content: [] };
      // One reader result contains the second address before the initialize response.
      const update = msg.method === "initialize" ? "event: endpoint\ndata: /second\n\n" : "";
      enqueue(update + "data: " + JSON.stringify({ jsonrpc: "2.0", id: msg.id, result }) + "\n\n");
    }
    return { ok: true };
  };
  process.on("message", action => {
    if (action === "before-deadline") {
      enqueue(endpoint);
      setImmediate(() => { if (!cleared) expire(); });
    }
    if (action === "after-deadline") { expire(); enqueue(endpoint); }
    if (action === "invalid-chunk") enqueue(endpoint + "event: endpoint\ndata:\n\n");
    if (action === "stream-eof") source.close();
    if (action === "SIGINT" || action === "SIGTERM") process.emit(action);
  });
  process.channel.unref();
  process.on("exit", () => writeSync(2, "ENDPOINT " + JSON.stringify({
    armed, cleared, listeners: getEventListeners(signal, "abort").length, posts,
  }) + "\n"));
  await import(proxyUrl);
}

async function checkEndpointWait(framed, mode) {
  const script = `(${observeEndpoint.toString()})(${JSON.stringify(mode)}, ${JSON.stringify(new URL("../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs", import.meta.url).href)})`;
  const child = spawn(process.execPath, ["--input-type=module", "--eval", script], {
    env: { ...process.env, AFFINITY_MCP_BASE_URL: "http://localhost:6767", AFFINITY_MCP_REQUEST_TIMEOUT_MS: "30000" },
    stdio: ["pipe", "pipe", "pipe", "ipc"],
  });
  const closed = once(child, "close");
  const ready = once(child, "message");
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "sample" } });
  let stdout = "", stderr = "";
  const reply = Promise.withResolvers();
  child.stdout.setEncoding("utf8").on("data", chunk => {
    stdout += chunk;
    if (framed) {
      const header = stdout.match(/^Content-Length: (\d+)\r\n\r\n/);
      if (header && Buffer.byteLength(stdout.slice(header[0].length)) === Number(header[1])) reply.resolve(stdout.slice(header[0].length));
    } else if (stdout.endsWith("\n")) reply.resolve(stdout);
  });
  child.stderr.setEncoding("utf8").on("data", chunk => stderr += chunk);
  try {
    child.stdin.write(framed ? `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}` : body + "\n");
    const [observation] = await waitFor(ready, "endpoint wait armed before first read");
    assert.deepEqual(observation, { armed: 1, listeners: 1 });
    const success = mode === "immediate" || mode === "before-deadline";
    if (mode === "stdin-eof") child.stdin.end();
    else if (mode === "oversize") child.stdin.write(framed ? "Content-Length: 16777217\r\n\r\n" : "x".repeat(16777217));
    else if (mode.startsWith("SIG") && process.platform !== "win32") child.kill(mode);
    else if (mode !== "immediate" && mode !== "reader-throws") child.send(mode);
    if (success || ["missing", "after-deadline", "invalid-chunk", "stream-eof", "reader-throws"].includes(mode)) {
      const response = JSON.parse(await waitFor(reply.promise, mode, mode === "missing" ? 7500 : 2500));
      if (success) assert.deepEqual(response.result, { content: [] });
      else {
        const cause = { missing: "Timed out waiting for endpoint", "after-deadline": "Timed out waiting for endpoint", "invalid-chunk": "empty endpoint", "stream-eof": "connection closed", "reader-throws": "reader locked" }[mode];
        assert.deepEqual(response.error.data, { phase: mode === "stream-eof" || mode === "reader-throws" ? "sse" : "endpoint", cause, outcome: "not_submitted" });
      }
      child.stdin.end();
    }
    assert.deepEqual(await waitFor(closed, mode + " shutdown"), [mode === "oversize" ? 1 : 0, null], stderr);
    const lines = stderr.trimEnd().split("\n");
    const report = lines.pop();
    assert.match(report, /^ENDPOINT /);
    assert.deepEqual(JSON.parse(report.slice(9)), {
      armed: 1, cleared: 1, listeners: 0,
      posts: success ? [["initialize", "/first"], ["notifications/initialized", "/second"], ["tools/call", "/second"]] : [],
    });
    assert.deepEqual(lines, mode === "oversize" ? ["Affinity MCP stdio message exceeds the input limit"] : []);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await closed;
  }
}

async function checkStdioDetection() {
  const badPrefixes = ["corrupt\n", "Corrupt\n", "x\n", "content-lengt\n", "Content-Length: nope\r\n\r\n", "Content-Length: 40x\r\n\r\n", "Content-Length: 3\n", "Content-Type: application/json\r\n", "Corrupt-Header: yes\r\n\r\n"];
  const headers = [
    length => `Content-Length: ${length}\r\n`,
    length => `cOnTeNt-LeNgTh:\t ${length} \t\r\n`,
    length => `Content-Type: application/vscode-jsonrpc; charset=utf-8\r\ncOnTeNt-LeNgTh: ${length}\r\nX-Extension: allowed\r\n`,
    length => `Custom-Header: allowed\r\nContent-Length: ${length}\r\n`,
    length => `Custom-Content-Length: 999\r\nContent-Length: ${length}\r\n`,
    length => `Content-Type: application/json; content-length: 1\r\nContent-Length: ${length}\r\n`,
    length => `Content-Type: allowed\u2028content-length: 1\r\nContent-Length: ${length}\r\n`,
    length => `Content-Type: allowed\u2029content-length: 1\r\nContent-Length: ${length}\r\n`,
  ];
  const cases = [...badPrefixes.map(prefix => ({ prefix })), ...headers.map(header => ({ header })), { prefix: "Corrupt\n", observed: true }, { header: headers[2], observed: true }];
  const requests = ["中文-detect", "after-detection"].map(id => ({ jsonrpc: "2.0", id, method: "ping" }));
  const before = calls.length, connections = session;
  for (const { prefix = "", header, observed = false } of cases) {
    const encode = message => {
      const body = JSON.stringify(message);
      return Buffer.from(header ? `${header(Buffer.byteLength(body))}\r\n${body}` : `${body}\n`);
    };
    const wire = Buffer.concat([Buffer.from(prefix), ...requests.map(encode)]);
    const proxy = join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs");
    const observer = `
      await import(${JSON.stringify(pathToFileURL(proxy).href)});
      process.stdin.on("data", bytes => process.send({ stdinBytes: bytes.length }));
      process.send({ ready: true });
    `;
    const child = spawn(process.execPath, observed ? ["--input-type=module", "--eval", observer] : [proxy], {
      cwd: tmpdir(), env: { ...process.env, AFFINITY_MCP_BASE_URL: `http://127.0.0.1:${server.address().port}`, AFFINITY_MCP_REQUEST_TIMEOUT_MS: "300" },
      stdio: observed ? ["pipe", "pipe", "pipe", "ipc"] : ["pipe", "pipe", "pipe"],
    });
    const ready = observed ? once(child, "message") : undefined;
    let inputBytes = 0, sentBytes = 0, acknowledge, timer;
    child.on("message", message => {
      if (message.stdinBytes === undefined) return;
      inputBytes += message.stdinBytes;
      if (inputBytes === sentBytes) { acknowledge?.(); acknowledge = undefined; }
    });
    let output = Buffer.alloc(0), stderr = "";
    child.stdout.on("data", chunk => output = Buffer.concat([output, chunk]));
    child.stderr.on("data", chunk => stderr += chunk);
    const closed = once(child, "close");
    const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("stdio detection probe timed out")), 5000); });
    try {
      if (observed) {
        assert.deepEqual((await Promise.race([ready, deadline]))[0], { ready: true });
        const headerEnd = header ? wire.indexOf("\r\n\r\n") + 4 : 0;
        const cuts = header
          ? [...Array.from({ length: headerEnd }, (_, i) => i + 1), wire.indexOf(Buffer.from("中")) + 1, wire.length]
          : [1, Buffer.byteLength(prefix), wire.length];
        let start = 0;
        for (const end of cuts) {
          assert.ok(end > start);
          const received = new Promise(resolve => { acknowledge = resolve; });
          sentBytes = end;
          child.stdin.write(wire.subarray(start, end));
          await Promise.race([received, deadline]);
          assert.equal(inputBytes, end, "The real stdin handler received this chunk before the next write");
          start = end;
        }
        child.stdin.end();
      } else child.stdin.end(wire);
      await Promise.race([closed, deadline]);
      assert.equal(child.exitCode, 0, stderr);
      assert.equal(stderr, "");
      const actual = [];
      while (output.length) {
        let start = 0, end;
        if (header) {
          const separator = output.indexOf("\r\n\r\n");
          assert.ok(separator >= 0, "Complete legacy output header");
          start = separator + 4;
          end = start + Number(output.subarray(0, separator).toString().match(/Content-Length: (\d+)/i)[1]);
        } else end = output.indexOf("\n");
        assert.ok(end >= start && end <= output.length, "Complete detection output");
        actual.push(JSON.parse(output.subarray(start, end).toString("utf8")));
        output = output.subarray(end + (header ? 0 : 1));
      }
      const expected = prefix.split("\n").filter(line => line.trim()).map(() => ({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON" } }));
      expected.push(...requests.map(request => ({ jsonrpc: "2.0", id: request.id, result: {} })));
      assert.deepEqual(actual, expected, "First-input recovery and both subsequent replies use the selected framing exactly once");
    } finally {
      clearTimeout(timer);
      if (child.exitCode === null) child.kill();
    }
  }
  assert.equal(calls.length, before);
  assert.equal(session, connections);
  console.log("PASS stdio detection: c/C recovery, header-like bad input, legacy header order/case/extensions and observed header/UTF-8 splits");
}

async function checkStdioLimits() {
  const messageLimit = 16 * 1024 * 1024, headerLimit = 16 * 1024;
  const proxy = join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs");
  const ping = JSON.stringify({ jsonrpc: "2.0", id: "中", method: "ping" });
  const reply = JSON.stringify({ jsonrpc: "2.0", id: "中", result: {} });
  const header = length => `Content-Length: ${length}\r\n\r\n`;
  const sizedHeader = bytes => `Content-Length: ${Buffer.byteLength(ping)}\r\nX: `.padEnd(bytes - 4) + "\r\n\r\n";
  const padded = ping + " ".repeat(messageLimit - Buffer.byteLength(ping));
  function run(input, output, error) {
    const child = spawnSync(process.execPath, [proxy], { input, encoding: "utf8", timeout: 10000 });
    assert.ifError(child.error);
    assert.equal(child.status, error ? 1 : 0);
    assert.equal(child.stderr, error ? `Affinity MCP stdio ${error} exceeds the input limit\n` : "");
    assert.equal(child.stdout, output);
  }
  const framedReply = header(Buffer.byteLength(reply)) + reply;
  const parseError = JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON" } });
  run("c is not a header".padEnd(headerLimit + 1) + "\n" + ping + "\n", parseError + "\n" + reply + "\n");
  run(padded + "\n" + ping + "\n", (reply + "\n").repeat(2));
  run(header(messageLimit) + padded + sizedHeader(headerLimit) + ping, framedReply.repeat(2));
  run(sizedHeader(headerLimit) + ping, framedReply);
  run(padded + " ", "", "message");
  run(header(messageLimit + 1), "", "message");
  run(sizedHeader(headerLimit + 1), "", "header");
  run(header(Buffer.byteLength(ping)) + ping + sizedHeader(headerLimit + 1), framedReply, "header");
  const longId = "x".repeat(256 * 1024);
  const largePing = ping.replace("中", longId), largeReply = reply.replace("中", longId);
  run(header(Buffer.byteLength(largePing)) + largePing + header(messageLimit + 1),
    header(Buffer.byteLength(largeReply)) + largeReply, "message");
  const call = JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "read_sdk_documentation_topic", arguments: { filename: "preamble" } } });
  const request = header(Buffer.byteLength(call)) + call;
  for (const waitingForEndpoint of [false, true]) {
    const before = calls.length;
    upstreamMode = waitingForEndpoint ? "endpoint_missing" : "normal";
    const child = spawn(process.execPath, [proxy], {
      env: { ...process.env, AFFINITY_MCP_BASE_URL: `http://127.0.0.1:${server.address().port}` },
    });
    const closed = once(child, "close");
    let stderr = "";
    child.stderr.on("data", chunk => stderr += chunk);
    child.stdout.resume();
    try {
      if (waitingForEndpoint) {
        const discovery = once(server, "request");
        child.stdin.write(request);
        await waitFor(discovery, "upstream discovery");
        child.stdin.write(header(messageLimit + 1));
      } else child.stdin.write(request + header(messageLimit + 1));
      assert.deepEqual(await waitFor(closed, "input shutdown with stdin open"), [1, null]);
      assert.equal(stderr, "Affinity MCP stdio message exceeds the input limit\n");
      assert.equal(calls.length, before, "A pending handshake cannot submit after input shutdown");
    } finally {
      upstreamMode = "normal";
      if (child.exitCode === null) child.kill();
      await closed;
    }
  }
  console.log("PASS stdio limits: per-message byte boundaries, legacy headers and following frames");
}

async function checkInvalidRequests(framed) {
  const input = [], expected = [];
  const encode = message => {
    const body = JSON.stringify(message);
    return Buffer.from(framed ? `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}` : `${body}\n`);
  };
  const reject = (message, id, code, text) => {
    input.push(message);
    expected.push({ jsonrpc: "2.0", id, error: { code, message: text } });
  };
  for (const id of [null, true, false, {}, [], 1.5]) {
    reject({ jsonrpc: "2.0", id, method: "ping" }, null, -32600, "Invalid JSON-RPC request");
  }
  for (const message of [null, [], {}, { jsonrpc: "1.0", id: "bad-version", method: "ping" }, { jsonrpc: "2.0", id: "bad-method", method: 1 }]) {
    reject(message, message?.id ?? null, -32600, "Invalid JSON-RPC request");
  }
  let id = 100;
  for (const method of ["initialize", "ping", "tools/list", "tools/call", "resources/list", "prompts/list"]) {
    for (const params of [null, "bad", 1, false, []]) {
      reject({ jsonrpc: "2.0", id: ++id, method, params }, id, -32602, "params must be an object");
    }
  }
  for (const params of [undefined, {}, { name: null }, { name: {} }, { name: [] }, { name: false }, { name: 1 },
    ...[null, "bad", 1, false, []].map(argumentsValue => ({ name: "execute_script", arguments: argumentsValue }))]) {
    reject({ jsonrpc: "2.0", id: ++id, method: "tools/call", params }, id, -32602, "tools/call requires a string name and object arguments");
  }
  for (const cursor of [null, 1, false, {}, []]) {
    reject({ jsonrpc: "2.0", id: ++id, method: "tools/list", params: { cursor } }, id, -32602, "cursor must be a string");
  }
  input.push({ jsonrpc: "2.0", method: "ping" }, { jsonrpc: "2.0", method: "unknown", params: "bad" }, { jsonrpc: "2.0", method: "tools/call", params: { name: {} } });
  for (const key of ["", 0, -1, "after-invalid-input"]) {
    input.push({ jsonrpc: "2.0", id: key, method: "ping", params: { _meta: { extension: true } }, extension: true });
    expected.push({ jsonrpc: "2.0", id: key, result: {} });
  }
  const before = calls.length, connections = session;
  const child = spawn(process.execPath, [join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs")], {
    cwd: tmpdir(), env: { ...process.env, AFFINITY_MCP_BASE_URL: `http://127.0.0.1:${server.address().port}`, AFFINITY_MCP_REQUEST_TIMEOUT_MS: "300" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let output = Buffer.alloc(0), stderr = "";
  child.stdout.on("data", chunk => output = Buffer.concat([output, chunk]));
  child.stderr.on("data", chunk => stderr += chunk);
  try {
    const closed = once(child, "close");
    child.stdin.end(Buffer.concat(input.map(encode)));
    await Promise.race([closed, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error("Invalid-input process did not exit")), 5000); timer.unref(); })]);
    assert.equal(child.exitCode, 0, stderr);
    const actual = [];
    while (output.length) {
      let start = 0, end;
      if (framed) {
        const separator = output.indexOf("\r\n\r\n");
        assert.ok(separator >= 0, "Complete output frame");
        start = separator + 4;
        end = start + Number(output.subarray(0, separator).toString().match(/Content-Length: (\d+)/i)[1]);
      } else end = output.indexOf("\n");
      assert.ok(end >= start && end <= output.length, "Complete output message");
      actual.push(JSON.parse(output.subarray(start, end).toString()));
      output = output.subarray(end + (framed ? 0 : 1));
    }
    assert.deepEqual(actual, expected, "Every invalid request produces exactly its specified error; valid notifications remain silent");
    assert.equal(calls.length, before, "Rejected input and notifications never submit upstream messages");
    assert.equal(session, connections, "Rejected input never connects to Affinity");
    assert.equal(stderr, "");
    console.log(`PASS invalid requests ${framed ? "legacy Content-Length" : "MCP newline"}: IDs, params, name, arguments, cursor, notification silence and recovery`);
  } finally {
    if (child.exitCode === null) child.kill();
  }
}

async function checkBasePaths() {
  const origin = `http://127.0.0.1:${server.address().port}`;
  const manifest = join(scratch, ".codex-plugin/plugin.json");
  const original = readFileSync(manifest);
  const installed = JSON.parse(original);
  try {
    for (const [base, discovery, address, post] of [
      ["", "/sse", "message", "/message"],
      ["/", "/sse", "message", "/message"],
      ["/prefix", "/prefix/sse", "message?session=one", "/prefix/message?session=one"],
      ["/prefix/", "/prefix/sse", "message", "/prefix/message"],
      ["/prefix", "/prefix/sse", "/message", "/message"],
      ["/prefix/", "/prefix/sse", origin + "/message", "/message"],
      ["/prefix", "/prefix/sse", "?session=one", "/prefix?session=one"],
      ["/prefix/", "/prefix/sse", "?session=one", "/prefix/?session=one"],
      ["/prefix?session=one", "/prefix/sse?session=one", "#ready", "/prefix?session=one"],
    ]) {
      installed.mcpServers["affinity-by-canva"].env.AFFINITY_MCP_BASE_URL = origin + base;
      writeFileSync(manifest, JSON.stringify(installed));
      routeProbe = { discovery, address, post, requests: [] };
      const result = await checkInstalledConnection(scratch, "codex").catch(error => {
        throw new Error(`Base ${JSON.stringify(base)} received ${JSON.stringify(routeProbe.requests)}`, { cause: error });
      });
      assert.equal(result.status, "PASS");
      const expectedPost = ["POST", post];
      assert.deepEqual(routeProbe.requests, [["GET", discovery], ...Array(5).fill(expectedPost)]);
    }
  } finally {
    routeProbe = undefined;
    writeFileSync(manifest, original);
  }
  console.log("PASS base URL paths: discovery, relative and absolute endpoints");
}

async function checkScaledDeadlines() {
  const { child, closed, lines, getStderr, send, receive, tick, cleanup } = startDiscoveryClockSession({
    AFFINITY_MCP_DISCOVERY: "local",
    AFFINITY_MCP_REQUEST_TIMEOUT_MS: "1000",
  });
  const receiveScaled = id => receive(id, "scaled deadline response ");
  const tickScaled = ms => tick(ms, { allowPending: true, label: "advance scaled deadline clock" });
  const before = session;
  try {
    send({ id: 1, method: "tools/list" });
    const catalog = (await receiveScaled(1)).result;
    assert.equal(catalog.tools.length, 11);
    checkBundledHints(catalog.tools);
    assert.equal(session, before, "Explicit local mode opens no SSE on cold tools/list");

    const stalled = holdNextPost("initialize");
    send({ id: 2, method: "tools/call", params: { name: "never_submit" } });
    await waitFor(stalled.received.promise, "scaled initialization timeout");
    await tickScaled(600);
    const failed = await receiveScaled(2);
    assert.equal(failed.error.data.outcome, "not_submitted");
    assert.equal(failed.error.data.phase, "post");
    stalled.release.resolve();

    const delayed = holdNextPost("initialize");
    send({ id: 3, method: "tools/call", params: { name: "read_sdk_documentation_topic", arguments: { filename: "preamble" } } });
    await waitFor(delayed.received.promise, "scaled delayed initialization");
    await tickScaled(500);
    const submitted = holdNextPost("tools/call");
    delayed.release.resolve();
    await waitFor(submitted.received.promise, "scaled first submitted call");
    await tickScaled(399);
    send({ id: 4, method: "ping" });
    await receiveScaled(4);
    await tickScaled(1);
    assert.equal((await receiveScaled(3)).error.data.outcome, "unknown", "Scaled first POST uses remaining 400 ms budget");
    submitted.release.resolve();
    child.stdin.end();
    assert.deepEqual(await waitFor(closed, "scaled deadlines EOF"), [0, null], getStderr());
    assert.equal((await lines.next()).done, true);
    console.log("PASS scaled deadlines and explicit local discovery");
  } finally {
    await cleanup("scaled deadlines cleanup exit");
  }
}

let completedTests = 0;
test("local discovery and scaled deadlines", async () => {
  await checkLocalDiscovery();
  await checkScaledDeadlines();
  completedTests++;
});

test("discovery idle release and base URL path resolution", async () => {
  await checkDiscoveryIdle();
  await checkBasePaths();
  completedTests++;
});

test("endpoint ordering, replacement, cleanup, and shutdown", async () => {
  for (const framed of [false, true]) {
    for (const mode of ["immediate", "before-deadline", "after-deadline", "missing", "invalid-chunk", "stream-eof", "reader-throws", "stdin-eof", "SIGINT", "SIGTERM", "oversize"]) {
      await checkEndpointWait(framed, mode);
    }
    console.log(`PASS endpoint order, replacement, cleanup and shutdown (${framed ? "Content-Length" : "newline"})`);
  }
  completedTests++;
});

test("stdio frame detection and input byte limits", async () => {
  await checkStdioDetection();
  await checkStdioLimits();
  completedTests++;
});

test("SSE line endings and field parsing", async () => {
  await checkSseLineEndings("\r");
  await checkSseLineEndings("\n");
  await checkSseLineEndings("\r\n", true);
  await checkSseLineEndings("\r\n", false, true);
  await checkSseLineEndings("\n", false, false, { eventReset: "event:", emptyData: "data", observe: true });
  for (const suffix of ["", ":", ": "]) {
    await checkSseLineEndings("\n", false, false, { eventReset: `event${suffix}`, emptyData: `data${suffix}` });
    await checkSseLineEndings("\n", false, false, { eventReset: `event${suffix}`, emptyData: `data${suffix}`, observe: true });
  }
  completedTests++;
});

test("invalid client requests, host launches, and timeout bounds", async () => {
  await checkInvalidRequests(false);
  await checkInvalidRequests(true);
  await check(false);
  await check(true);
  await check(false, codexLaunch, "Codex manifest");
  await check(false, sharedLaunch, "Claude Code / ZCode shared config");
  await check(false, antigravityLaunch, "Antigravity config");
  await check(false, undefined, "diagnostics", "300", true);
  await check(false, undefined, "minimum timeout", "100");
  await check(false, undefined, "maximum timeout", "300000");
  for (const [key, value, diagnostic] of [
    ...["", "0", "99", "300001", "1.5", "NaN", "-100", "1e3"].map(value =>
      ["AFFINITY_MCP_REQUEST_TIMEOUT_MS", value, /AFFINITY_MCP_REQUEST_TIMEOUT_MS.*100.*300000/]),
    ["AFFINITY_MCP_DISCOVERY", "invalid-mode", /AFFINITY_MCP_DISCOVERY.*local.*online/],
    ["AFFINITY_MCP_DISCOVERY", "", /AFFINITY_MCP_DISCOVERY.*local.*online/],
  ]) {
    const child = spawn(process.execPath, [join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs")], {
      env: { ...process.env, [key]: value }, stdio: ["pipe", "pipe", "pipe"],
    });
    let stderr = "", stdout = "";
    child.stderr.on("data", c => stderr += c);
    child.stdout.on("data", c => stdout += c);
    const closed = once(child, "close");
    child.stdin.end();
    await closed;
    assert.notEqual(child.exitCode, 0, `Reject invalid ${key} ${value}`);
    assert.match(stderr, diagnostic);
    assert.doesNotMatch(stderr, /invalid-mode/);
    assert.equal(stdout, "");
  }
  completedTests++;
});

test("installed plugin layouts, smoke CLI, and diagnostics", async () => {
  const mockEnv = { AFFINITY_MCP_BASE_URL: `http://127.0.0.1:${server.address().port}` };
  for (const [file, value] of [
    [".codex-plugin/plugin.json", { ...codex, mcpServers: { "affinity-by-canva": { ...codexLaunch, env: { ...codexLaunch.env, ...mockEnv } } } }],
    [".claude-plugin/plugin.json", claude],
    [".mcp.json", { mcpServers: { "affinity-by-canva": { ...sharedLaunch, env: { ...sharedLaunch.env, ...mockEnv } } } }],
    [".antigravity-plugin/plugin.json", antigravity],
    ["mcp_config.json", { mcpServers: { "affinity-by-canva": { ...antigravityLaunch, env: { ...antigravityLaunch.env, ...mockEnv } } } }],
  ]) {
    mkdirSync(dirname(join(scratch, file)), { recursive: true });
    writeFileSync(join(scratch, file), JSON.stringify(value));
  }
  for (const config of ["codex", "shared", "antigravity"]) {
    const before = calls.length;
    const checked = await checkInstalledConnection(scratch, config);
    assert.equal(checked.status, "PASS");
    assert.equal(checked.pluginRoot, realpathSync.native(scratch));
    assert.equal(checked.pluginVersion, codex.version);
    assert.equal(checked.proxySha256, createHash("sha256").update(readFileSync(join(scratch, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"))).digest("hex"));
    assert.match(checked.nodeVersion, /^v\d+\.\d+\.\d+$/);
    assert.equal(checked.applicationBuild, null);
    assert.equal(checked.tools, 4);
    assert.equal(checked.catalogMatchesStatic, false, "A different online catalog is reported without failing the connection");
    assert.equal(checked.fallback, false);
    assert.deepEqual(calls.slice(before).map(c => c.method), ["initialize", "notifications/initialized", "tools/list", "tools/list", "tools/call"]);
    assert.equal(calls.at(-1).params.name, "read_sdk_documentation_topic");
  }
  const legacyRoot = join(scratch, "affinity-mcp-test-legacy-plugin");
  for (const { path } of pluginFiles) {
    mkdirSync(dirname(join(legacyRoot, path)), { recursive: true });
    copyFileSync(join(scratch, path), join(legacyRoot, path));
  }
  mkdirSync(join(legacyRoot, "scripts"));
  const legacyProxy = join(legacyRoot, "scripts/affinity-mcp-proxy.mjs");
  copyFileSync(join(legacyRoot, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"), legacyProxy);
  copyFileSync(join(legacyRoot, "skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs"), join(legacyRoot, "scripts/affinity-mcp-smoke.mjs"));
  rmSync(join(legacyRoot, "skills/affinity-mcp/scripts"), { recursive: true });
  for (const [file, launch] of [[".codex-plugin/plugin.json", "codex"], [".mcp.json", "shared"]]) {
    const config = JSON.parse(readFileSync(join(legacyRoot, file), "utf8"));
    config.mcpServers["affinity-by-canva"].args = [launch === "codex" ? "scripts/affinity-mcp-proxy.mjs" : "${CLAUDE_PLUGIN_ROOT}/scripts/affinity-mcp-proxy.mjs"];
    writeFileSync(join(legacyRoot, file), JSON.stringify(config));
    const before = calls.length;
    const checked = await checkInstalledConnection(legacyRoot, launch);
    assert.equal(checked.pluginRoot, realpathSync.native(legacyRoot));
    assert.equal(checked.pluginVersion, codex.version);
    assert.equal(checked.proxySha256, createHash("sha256").update(readFileSync(legacyProxy)).digest("hex"));
    assert.equal(checked.status, "PASS");
    assert.deepEqual(calls.slice(before).map(c => c.method), ["initialize", "notifications/initialized", "tools/list", "tools/list", "tools/call"]);
  }
  const legacyAntigravity = JSON.parse(readFileSync(join(legacyRoot, "mcp_config.json"), "utf8"));
  legacyAntigravity.mcpServers["affinity-by-canva"].args = ["${PLUGIN_ROOT}/scripts/affinity-mcp-proxy.mjs"];
  writeFileSync(join(legacyRoot, "mcp_config.json"), JSON.stringify(legacyAntigravity));
  await assert.rejects(checkInstalledConnection(legacyRoot, "antigravity"), /Unsupported proxy path/);
  const skillOnly = join(scratch, "affinity-mcp-test-skill-only");
  cpSync(join(scratch, "skills/affinity-mcp"), skillOnly, { recursive: true });
  const beforeRejectedInstall = calls.length;
  for (const config of ["codex", "shared", "antigravity"]) await assert.rejects(checkInstalledConnection(skillOnly, config), /Cannot read .*plugin\.json/);
  const installedCodexPath = join(scratch, ".codex-plugin/plugin.json");
  const installedCodex = JSON.parse(readFileSync(installedCodexPath, "utf8"));
  const savedArgs = installedCodex.mcpServers["affinity-by-canva"].args;
  installedCodex.mcpServers["affinity-by-canva"].args = ["skills/affinity-mcp/scripts/other.mjs"];
  writeFileSync(installedCodexPath, JSON.stringify(installedCodex));
  await assert.rejects(checkInstalledConnection(scratch, "codex"), /Unsupported proxy path/);
  installedCodex.mcpServers["affinity-by-canva"].args = savedArgs;
  writeFileSync(installedCodexPath, JSON.stringify(installedCodex));
  assert.equal(calls.length, beforeRejectedInstall, "Bare Skills and arbitrary proxy paths fail before upstream calls");
  console.log("PASS plugin layouts: complete new/legacy plugins, exact identity/hash, bare Skill and arbitrary path refusal");
  for (const config of ["codex", "shared", "antigravity"]) {
    const before = calls.length;
    initializeResultOverride = {};
    await assert.rejects(checkInstalledConnection(scratch, config), { stage: "tools/call", message: /JSON-RPC error -32603 \(phase=upstream, outcome=not_submitted\).*Discovery used fallback tools/ });
    assert.deepEqual(calls.slice(before).map(call => call.method), ["initialize", "initialize"], "Persistent invalid initialization never submits a notification or business request");
    initializeResultOverride = undefined;
    upstreamMode = "initialize_invalid_once";
    const fallbackBefore = calls.length;
    await assert.rejects(checkInstalledConnection(scratch, config), /fallback/i);
    assert.deepEqual(calls.slice(fallbackBefore).map(call => call.method), ["initialize", "initialize", "notifications/initialized", "tools/call"], "A healthy preamble after failed discovery cannot hide fallback");
  }
  console.log("PASS upstream initialization: invalid fields/version, concurrent rejection, no submission, recovery and all-config smoke refusal");
  const preambleProxy = join(scratch, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs");
  const preambleExitFile = join(scratch, "affinity-mcp-test-preamble-exit.json");
  try {
    writeFileSync(preambleProxy, readFileSync(preambleProxy, "utf8") +
      "\nimport { writeFileSync as writePreambleExit } from 'node:fs';\n" +
      "const preambleExitFile = " + JSON.stringify(preambleExitFile) + ";\n" +
      "writePreambleExit(preambleExitFile, JSON.stringify({ pid: process.pid }));\n" +
      "process.on('exit', code => writePreambleExit(preambleExitFile, JSON.stringify({ pid: process.pid, code })));\n");
    for (const config of ["codex", "shared", "antigravity"]) {
      rmSync(preambleExitFile, { force: true });
      preambleContentOverride = [{ type: "text", text: [preambleText] }];
      await assert.rejects(checkInstalledConnection(scratch, config), error => {
        assert.match(error.message, /Invalid preamble text content/);
        assert.equal(error.stage, "tools/call");
        return true;
      });
      const exited = JSON.parse(readFileSync(preambleExitFile, "utf8"));
      assert.equal(exited.code, 0, "Invalid text still shuts down normally on stdin EOF");
      assert.throws(() => process.kill(exited.pid, 0), { code: "ESRCH" }, "The invalid-text check leaves no child process");
      for (const text of [[preambleText], { markers: preambleText }, 42, false, null, undefined]) {
        preambleContentOverride = [{ type: "text", text: preambleText }, { type: "text", text }];
        await assert.rejects(checkInstalledConnection(scratch, config), error => {
          assert.match(error.message, /Invalid preamble text content/);
          assert.equal(error.stage, "tools/call");
          return true;
        });
      }
      preambleContentOverride = preambleText.split("\n").map(text => ({ type: "text", text }));
      preambleContentOverride.splice(1, 0, { type: "image", mimeType: "image/jpeg", data: "dGVzdA==" });
      assert.equal((await checkInstalledConnection(scratch, config)).status, "PASS", "Valid multiple text blocks and image content remain supported");
    }
  } finally {
    preambleContentOverride = undefined;
    copyFileSync(join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"), preambleProxy);
    rmSync(preambleExitFile, { force: true });
  }
  console.log("PASS preamble text validation: malformed and mixed blocks fail, valid multi-block text, all configs and EOF cleanup");
  for (const config of ["codex", "shared", "antigravity"]) {
    const before = calls.length;
    upstreamMode = "smoke_empty_cursor";
    const checked = await checkInstalledConnection(scratch, config);
    upstreamMode = "normal";
    assert.equal(checked.status, "PASS");
    assert.equal(checked.tools, 4);
    const posted = calls.slice(before);
    assert.deepEqual(posted.map(c => c.method), ["initialize", "notifications/initialized", "tools/list", "tools/list", "tools/call"]);
    assert.deepEqual(posted.filter(c => c.method === "tools/list").map(c => c.params), [{}, { cursor: "" }], "The opaque empty cursor is forwarded unchanged");
    assert.equal(posted.at(-1).params.arguments.filename, "preamble");
    for (const [mode, pages] of [["smoke_repeated_empty_cursor", 2], ["smoke_invalid_cursor", 1]]) {
      const start = calls.length;
      upstreamMode = mode;
      await assert.rejects(checkInstalledConnection(scratch, config), /Invalid or repeated tools\/list cursor/);
      upstreamMode = "normal";
      assert.deepEqual(calls.slice(start).map(c => c.method), ["initialize", "notifications/initialized", ...Array(pages).fill("tools/list")], "Invalid or repeated cursors fail before preamble, without looping to the deadline");
    }
  }
  const execNode = promisify(execFile);
  const smokeEntry = join(scratch, "skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs");
  const entries = process.platform === "win32" ? [smokeEntry, toNamespacedPath(smokeEntry)] : [smokeEntry];
  for (const entry of entries) {
    for (const config of ["codex", "shared", "antigravity"]) {
      const before = calls.length;
      const result = await execNode(process.execPath, [entry, "--plugin-root", scratch, "--config", config], { cwd: tmpdir(), timeout: 10000, windowsHide: true });
      assert.equal(result.stderr, "");
      const summary = JSON.parse(result.stdout);
      assert.equal(summary.status, "PASS", "The direct smoke entry must actually execute");
      assert.equal(summary.pluginRoot, realpathSync.native(scratch));
      assert.equal(summary.configuration, config);
      assert.equal(summary.tools, 4);
      assert.equal(summary.fallback, false);
      assert.deepEqual(calls.slice(before).map(c => c.method), ["initialize", "notifications/initialized", "tools/list", "tools/list", "tools/call"]);
    }
    for (const args of [["--plugin-root", "relative", "--config", "codex"], ["--unknown"]]) {
      await assert.rejects(execNode(process.execPath, [entry, ...args], { cwd: tmpdir(), timeout: 10000, windowsHide: true }), error => {
        assert.equal(error.code, 1, "Invalid CLI input must fail even for an equivalent entry path");
        assert.equal(error.stdout, "");
        assert.match(error.stderr, /FAIL configuration:/);
        return true;
      });
    }
  }
  const beforeImport = calls.length;
  const imported = await execNode(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(pathToFileURL(smokeEntry).href)}); console.log('import-only');`], { cwd: tmpdir(), timeout: 10000, windowsHide: true });
  assert.equal(imported.stdout.trim(), "import-only");
  assert.equal(imported.stderr, "");
  assert.equal(calls.length, beforeImport, "Importing the smoke module never runs its CLI");
  console.log("PASS smoke CLI: direct success/failure, Windows namespaced entry when applicable, and side-effect-free import");
  const knownToolError = "FAIL tools/call: The configured MCP endpoint returned a tool error from read_sdk_documentation_topic for the SDK preamble (isError). ";
  const fallbackDiagnostic = "Discovery used fallback tools; online discovery was not verified";
  const privateText = "File not found: /private/example/synthetic-file?token=example-secret\nSynthetic user document";
  const rpcFailure = "FAIL tools/call: JSON-RPC error -32603 ";
  for (const config of ["codex", "shared", "antigravity"]) {
    for (const [mode, content, expected] of [
      ...[null, 42, [], { text: privateText }, { type: 42 }, { type: "" }, { type: " " }].map(block => [
        "normal", [{ type: "text", text: preambleText }, block], "FAIL tools/call: Invalid preamble content block",
      ]),
      ...[{ mimeType: "image/jpeg" }, { data: privateText }, { data: 123, mimeType: "image/jpeg" }, { data: privateText, mimeType: null }].map(fields => [
        "normal", [{ type: "text", text: preambleText }, { type: "image", ...fields }], "FAIL tools/call: Invalid preamble image content",
      ]),
      ["connect_http", undefined, rpcFailure + "(phase=connect, outcome=not_submitted) (" + fallbackDiagnostic + ")"],
      ["endpoint_invalid", undefined, rpcFailure + "(phase=endpoint, outcome=not_submitted) (" + fallbackDiagnostic + ")"],
      ["smoke_post_failure", undefined, rpcFailure + "(phase=post, outcome=unknown)"],
      ["smoke_timeout", undefined, rpcFailure + "(phase=response, outcome=unknown)"],
      ["smoke_disconnect", undefined, rpcFailure + "(phase=sse, outcome=unknown)"],
      ["smoke_rpc_error", undefined, rpcFailure + "(phase=upstream, outcome=unknown)"],
      ["smoke_tool_error", [{ type: "text", text: "File not found" }], knownToolError + "Tool reported: File not found."],
      ["smoke_tool_error", [
        null, { type: "image", data: privateText }, { type: "text", text: privateText }, { type: "text", text: ["File not found"] },
      ], knownToolError + "No safe error detail available."],
      ["smoke_tool_error", [], knownToolError + "No safe error detail available."],
      ["smoke_fallback_tool_error", [{ type: "text", text: "File not found." }],
        knownToolError + "Tool reported: File not found. (" + fallbackDiagnostic + ")"],
      ["smoke_fallback", undefined, "FAIL tools/list: " + fallbackDiagnostic],
    ]) {
      upstreamMode = mode;
      preambleContentOverride = content;
      const options = { cwd: tmpdir(), timeout: 15000, env: { ...process.env, AFFINITY_MCP_REQUEST_TIMEOUT_MS: "1200" } };
      await assert.rejects(execNode(process.execPath, [smokeEntry, "--plugin-root", scratch, "--config", config], options), error => {
        assert.equal(error.code, 1);
        assert.equal(error.stdout, "");
        assert.equal(error.stderr.trimEnd(), expected);
        return true;
      });
    }
  }
  preambleContentOverride = undefined;
  upstreamMode = "normal";
  console.log("PASS smoke diagnostics: all CLI configs distinguish all six proxy failure phases, safe tool errors and discovery fallback");
  for (const [mode, expected, budget] of [
    ["smoke_repeated_cursor", /cursor/i],
    ["smoke_rpc_error", /JSON-RPC/i],
    ["smoke_empty", /preamble/i],
    ["smoke_bad_preamble", /preamble/i],
    ["smoke_timeout", /timed out/i, 1500],
  ]) {
    upstreamMode = mode;
    await assert.rejects(checkInstalledConnection(scratch, "codex", budget), expected);
    upstreamMode = "normal";
  }
  const proxyCopy = join(scratch, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs");
  try {
    // This fixture answers the first (initialize) request, then exits on normal stdin EOF.
    for (const [error, expected] of [
      [{ code: -32603, message: privateText }, "JSON-RPC error -32603"],
      [{ code: -32603, message: privateText, data: { phase: privateText, outcome: privateText } }, "JSON-RPC error -32603"],
      [{ code: -32603, message: privateText, data: { phase: "post", outcome: privateText } }, "JSON-RPC error -32603 (phase=post)"],
      [{ code: -32603, message: privateText, data: { phase: privateText, outcome: "unknown" } }, "JSON-RPC error -32603 (outcome=unknown)"],
      [{ code: privateText, message: privateText }, "Invalid JSON-RPC error"],
      [null, "Invalid JSON-RPC error"],
    ]) {
      const reply = JSON.stringify({ jsonrpc: "2.0", id: 1, error });
      writeFileSync(proxyCopy, "process.stdin.once('data', () => console.log(" + JSON.stringify(reply) + "));\nprocess.stdin.resume();\n");
      await assert.rejects(checkInstalledConnection(scratch, "codex"), { stage: "initialize", message: expected });
    }
  } finally {
    copyFileSync(join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"), proxyCopy);
  }
  const pidFile = join(scratch, "affinity-mcp-test-child-pid.txt");
  writeFileSync(proxyCopy, readFileSync(proxyCopy, "utf8") +
    "\nimport { writeFileSync as writePid } from 'node:fs';\n" +
    "writePid(" + JSON.stringify(pidFile) + ", String(process.pid));\n" +
    "process.stdin.removeAllListeners('end');\nsetInterval(() => {}, 1000);\n");
  await assert.rejects(checkInstalledConnection(scratch, "codex"), /stdin EOF/);
  const stoppedPid = Number(readFileSync(pidFile, "utf8"));
  assert.throws(() => process.kill(stoppedPid, 0), { code: "ESRCH" }, "Forced cleanup confirms the child has exited");
  copyFileSync(join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"), proxyCopy);
  writeFileSync(proxyCopy, readFileSync(proxyCopy, "utf8") +
    "\nprocess.stdin.removeAllListeners('end');\n" +
    "process.stdin.on('end', () => { console.error('Affinity discovery unavailable; using fallback tools: late diagnostic'); process.exit(0); });\n");
  await assert.rejects(checkInstalledConnection(scratch, "codex"), /fallback/i);
  copyFileSync(join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"), proxyCopy);
  await assert.rejects(checkInstalledConnection("relative", "codex"), /absolute/i);
  await assert.rejects(checkInstalledConnection(scratch, "unknown"), /config/i);
  const sharedPath = join(scratch, ".mcp.json");
  const installedShared = JSON.parse(readFileSync(sharedPath, "utf8"));
  installedShared.mcpServers["affinity-by-canva"].args = ["${UNKNOWN}/skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"];
  writeFileSync(sharedPath, JSON.stringify(installedShared));
  await assert.rejects(checkInstalledConnection(scratch, "shared"), /variable/i);
  installedShared.mcpServers["affinity-by-canva"].args = sharedLaunch.args;
  installedShared.mcpServers["affinity-by-canva"].command = join("${CLAUDE_PLUGIN_ROOT}", "missing", "node.exe");
  writeFileSync(sharedPath, JSON.stringify(installedShared));
  await assert.rejects(checkInstalledConnection(scratch, "shared"), /Node version/i);
  completedTests++;
  console.log("PASS installed smoke: all configs, pagination, identity, fallback, JSON-RPC/tool errors, empty/invalid preamble, timeout and invalid launchers");
});

after(async () => {
  for (const gate of replyGates) gate.resolve();
  for (const stream of streams.values()) stream.end();
  const closed = new Promise(resolve => server.close(resolve));
  server.closeAllConnections();
  await closed;
  await Promise.all([...requestHandlers]);
  fixtureDirectory?.[Symbol.dispose]();
  if (completedTests === 7) {
    assert.deepEqual(handlerErrors, [], "Every mock HTTP handler completed without an unobserved failure");
    const expectedPosts = [...upstreamReplies.values()].filter(record => record.expected).map(record => ({
      connection: record.connection, message: { jsonrpc: "2.0", id: record.request.id, ...record.expected },
    }));
    const key = post => JSON.stringify([post.connection, post.message.id]);
    const ordered = posts => posts.toSorted((left, right) => key(left).localeCompare(key(right)));
    assert.deepEqual(ordered(replyPosts), ordered(expectedPosts), "All upstream HTTP replies match exactly; notifications, duplicates and unknown IDs add none");
  }
});
});
