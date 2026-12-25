#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, parse, resolve, sep } from "node:path";
import { isDeepStrictEqual, parseArgs, promisify } from "node:util";

function catalogToolFields(tool) {
  return { description: tool?.description, inputSchema: tool?.inputSchema };
}

function rpcErrorMessage(error) {
  if (!Number.isInteger(error?.code) || typeof error.message !== "string") return "Invalid JSON-RPC error";
  const details = [];
  const { phase, outcome } = error.data ?? {};
  if (["connect", "endpoint", "post", "response", "sse", "upstream"].includes(phase)) details.push("phase=" + phase);
  if (["not_submitted", "unknown"].includes(outcome)) details.push("outcome=" + outcome);
  const message = "JSON-RPC error " + error.code;
  return details.length ? message + " (" + details.join(", ") + ")" : message;
}

function preambleToolError(content) {
  // Only report fixed diagnostic phrases. Free-form tool output may contain user data.
  const safeDetails = ["File not found", "Permission denied", "Access denied", "Request timed out"];
  if (Array.isArray(content)) {
    for (const block of content) {
      if (block?.type !== "text") continue;
      const detail = safeDetails.find(phrase => block.text === phrase || block.text === phrase + ".");
      if (detail) return "Tool reported: " + detail + ".";
    }
  }
  return "No safe error detail available.";
}

function fullyQualified(path) {
  return isAbsolute(path) && (process.platform !== "win32" || parse(path).root.length > 1);
}

function resolveDirectory(path, label) {
  try { return realpathSync.native(path); }
  catch (error) { throw new Error("Cannot resolve " + label + " (" + error.code + ")"); }
}

function sameFile(actual, expected) {
  if (actual === expected) return true;
  try {
    const a = statSync(actual, { bigint: true });
    const b = statSync(expected, { bigint: true });
    return a.ino !== 0n && a.dev === b.dev && a.ino === b.ino;
  } catch { return false; }
}

function matchesProxyLayout(proxyPath, pluginRoot, layout) {
  let path = proxyPath;
  const caseVariants = [];
  for (const part of layout.split("/").reverse()) {
    const name = basename(path);
    const parent = dirname(path);
    if (name !== part) {
      if (name.toLowerCase() !== part) return false;
      caseVariants.push([path, join(parent, part)]);
    }
    path = parent;
  }
  if (!sameFile(path, pluginRoot)) return false;
  if (caseVariants.every(([actual, expected]) => sameFile(actual, expected))) return true;
  // The name fits an installed layout. Distinguish a missing script from a different existing file.
  try { statSync(proxyPath); }
  catch (error) { throw new Error("Cannot read proxy script (" + error.code + ")"); }
  return false;
}

export async function checkInstalledConnection(root, configuration, timeoutMs = 60000) {
  assert.ok(typeof root === "string" && fullyQualified(root), "--plugin-root must be an absolute directory");
  assert.ok(["codex", "shared", "antigravity"].includes(configuration), "--config must be codex, shared, or antigravity");
  assert.ok(Number.isInteger(timeoutMs) && timeoutMs > 0, "Invalid check timeout");
  const pluginRoot = resolveDirectory(root, "plugin root");
  const readJson = file => {
    let value;
    try { value = JSON.parse(readFileSync(join(pluginRoot, file), "utf8")); }
    catch (error) { throw new Error("Cannot read " + file + " (" + (error.code || "invalid JSON") + ")"); }
    assert.ok(value !== null && typeof value === "object" && !Array.isArray(value), "Expected a JSON object in " + file);
    return value;
  };
  const manifest = readJson(
    configuration === "codex"
      ? ".codex-plugin/plugin.json"
      : configuration === "shared"
        ? ".claude-plugin/plugin.json"
        : ".antigravity-plugin/plugin.json",
  );
  const launch = (
    configuration === "codex"
      ? manifest
      : readJson(configuration === "shared" ? ".mcp.json" : "mcp_config.json")
  ).mcpServers?.["affinity-by-canva"];
  assert.ok(manifest.name === "affinity-mcp" && typeof manifest.version === "string", "Unsupported plugin manifest");
  if (manifest.disabled !== undefined) {
    assert.ok(typeof manifest.disabled === "boolean", "Invalid plugin manifest disabled flag");
    assert.ok(!manifest.disabled, "Plugin manifest is disabled");
  }
  assert.ok(launch && typeof launch === "object" && !Array.isArray(launch), "Unsupported or disabled MCP config");
  if (launch.disabled !== undefined) {
    assert.ok(typeof launch.disabled === "boolean", "Invalid MCP server disabled flag");
    assert.ok(!launch.disabled, "MCP server config is disabled");
  }
  assert.ok(launch.url === undefined && launch.serverUrl === undefined, "Remote MCP server URLs are not supported");
  assert.ok((launch.enabled === undefined || launch.enabled === true) && (launch.type === undefined || launch.type === "stdio"), "Unsupported or disabled MCP config");
  assert.ok(typeof launch.command === "string" && Array.isArray(launch.args) && launch.args.length === 1, "Unsupported launcher shape");
  assert.ok(launch.env && typeof launch.env === "object" && !Array.isArray(launch.env), "Invalid launcher environment");
  const rootVariable = configuration === "shared"
    ? "$" + "{CLAUDE_PLUGIN_ROOT}"
    : configuration === "antigravity"
      ? "$" + "{PLUGIN_ROOT}"
      : null;
  const expand = (value, { allowRootVariable = true } = {}) => {
    assert.ok(typeof value === "string", "Launcher values must be strings");
    if (configuration === "antigravity" && !allowRootVariable && value.includes(rootVariable)) {
      throw new Error("Antigravity does not expand " + rootVariable + " in command");
    }
    const activeVariable = allowRootVariable ? rootVariable : null;
    assert.ok(!/\$\{[^}]*\}/.test(activeVariable ? value.replaceAll(activeVariable, "") : value), "Unknown launcher variable");
    return activeVariable ? value.replaceAll(activeVariable, () => pluginRoot) : value;
  };
  const command = expand(launch.command, { allowRootVariable: configuration !== "antigravity" });
  assert.ok(["node", "node.exe"].includes(basename(command).toLowerCase()) &&
    (fullyQualified(command) || command === "node" || command === "node.exe"), "Only a Node launcher is supported");
  const rawArg = launch.args[0];
  assert.ok(typeof rawArg === "string", "Launcher values must be strings");
  if (rootVariable && rawArg.includes(rootVariable)) {
    const rest = rawArg.startsWith(`${rootVariable}/`) || rawArg.startsWith(`${rootVariable}\\`)
      ? rawArg.slice(rootVariable.length + 1)
      : null;
    assert.ok(rest !== null && !rest.includes(rootVariable), "Unsupported proxy path");
  }
  assert.ok(!rawArg.split(/[\\/]/).includes(".."), "Unsupported proxy path");
  const args = [expand(rawArg)];
  let cwd;
  if (configuration === "codex") {
    if (launch.cwd != null) {
      const configured = expand(launch.cwd);
      assert.ok(!parse(configured).root || fullyQualified(configured), "Only the plugin root cwd is supported");
      // Let the OS traverse symlinks and .. in the order that the host changes directories.
      cwd = resolveDirectory(isAbsolute(configured) ? configured : pluginRoot + sep + configured, "launcher cwd");
      assert.ok(sameFile(cwd, pluginRoot), "Only the plugin root cwd is supported");
    }
    assert.ok(cwd || fullyQualified(args[0]), "Relative proxy path requires a Codex plugin root cwd");
  } else if (configuration === "shared") {
    assert.ok(launch.cwd === undefined || launch.cwd === ".", "Unsupported shared launcher cwd");
    assert.ok(fullyQualified(args[0]), "Shared proxy path must be absolute after variable expansion");
  } else {
    if (launch.cwd !== undefined) {
      const configured = expand(launch.cwd);
      assert.ok(fullyQualified(configured), "Antigravity launcher cwd must be an absolute path pointing to the plugin root");
      cwd = resolveDirectory(configured, "launcher cwd");
      assert.ok(sameFile(cwd, pluginRoot), "Only the plugin root cwd is supported");
    }
    assert.ok((!parse(args[0]).root || fullyQualified(args[0])) && (cwd || fullyQualified(args[0])),
      "Antigravity proxy path must be absolute after variable expansion");
  }
  const proxyPath = resolve(cwd ?? process.cwd(), args[0]);
  const layouts = configuration === "antigravity"
    ? ["skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]
    : ["skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs", "scripts/affinity-mcp-proxy.mjs"];
  assert.ok(layouts.some(layout => matchesProxyLayout(proxyPath, pluginRoot, layout)), "Unsupported proxy path");
  const env = { ...process.env };
  const setEnv = (key, value) => {
    if (process.platform === "win32") {
      for (const existing of Object.keys(env)) {
        if (existing.toLowerCase() === key.toLowerCase()) delete env[existing];
      }
    }
    env[key] = value;
  };
  for (const [key, value] of Object.entries(launch.env)) setEnv(key, expand(value));
  let proxyBytes;
  try { proxyBytes = readFileSync(proxyPath); }
  catch (error) { throw new Error("Cannot read proxy script (" + error.code + ")"); }
  const proxySha256 = createHash("sha256").update(proxyBytes).digest("hex");
  const deadline = Date.now() + timeoutMs;
  let nodeVersion;
  try {
    const { stdout } = await promisify(execFile)(command, ["--version"], {
      cwd, env, shell: false, windowsHide: true, timeout: Math.min(5000, timeoutMs), maxBuffer: 4096,
    });
    nodeVersion = stdout.trim();
    assert.match(nodeVersion, /^v\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/);
  } catch (error) {
    throw new Error("Node version probe failed (" + (error.code || "invalid output") + ")");
  }

  setEnv("AFFINITY_MCP_DISCOVERY", "online");
  let stage = "launch", failure, fatalError, cleanupError, closing = false, stderr = "";
  let remainingDiagnosticBytes = 1024 * 1024;
  let buffer = Buffer.alloc(0), remainingBytes = 8 * 1024 * 1024, id = 0;
  const pending = new Map();
  const child = spawn(command, args, { cwd, env, shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  const fail = error => {
    fatalError ||= error;
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(fatalError);
    }
    pending.clear();
  };
  child.on("error", error => fail(new Error("Proxy launch failed (" + error.code + ")")));
  child.stdin.on("error", () => fail(new Error("Proxy stdin failed")));
  const closed = new Promise(resolveClose => child.once("close", (code, signal) => {
    if (!closing) fail(new Error("Proxy exited before the checks completed"));
    resolveClose({ code, signal });
  }));
  child.stderr.on("data", chunk => {
    if (remainingDiagnosticBytes < 0) return;
    const accepted = chunk.subarray(0, remainingDiagnosticBytes);
    // Only the ASCII fallback marker is inspected. Preserve its bytes across chunk boundaries.
    stderr += accepted.toString("latin1");
    remainingDiagnosticBytes -= chunk.length;
    if (remainingDiagnosticBytes < 0) fail(new Error("Proxy diagnostics exceeded the check limit"));
  });
  child.stdout.on("data", chunk => {
    if (fatalError) return;
    const accepted = chunk.subarray(0, remainingBytes);
    remainingBytes -= accepted.length;
    buffer = Buffer.concat([buffer, accepted]);
    try {
      let end;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const response = JSON.parse(buffer.subarray(0, end).toString("utf8"));
        buffer = buffer.subarray(end + 1);
        const entry = pending.get(response?.id);
        assert.ok(response?.jsonrpc === "2.0" && entry &&
          Object.hasOwn(response, "result") !== Object.hasOwn(response, "error"), "Unexpected JSON-RPC response");
        pending.delete(response.id);
        clearTimeout(entry.timer);
        if (Object.hasOwn(response, "error")) entry.reject(new Error(rpcErrorMessage(response.error)));
        else entry.resolve(response.result);
      }
    } catch {
      fail(new Error("Invalid or unexpected proxy output"));
    }
    if (accepted.length < chunk.length) fail(new Error("Proxy output exceeded the check limit"));
  });
  const overallTimer = setTimeout(() => fail(new Error("Connection check timed out")), Math.max(1, deadline - Date.now()));
  const rpc = (method, params) => {
    stage = method;
    if (fatalError) return Promise.reject(fatalError);
    const key = ++id;
    return new Promise((resolveReply, reject) => {
      const timer = setTimeout(() => {
        pending.delete(key);
        reject(new Error(method + " timed out"));
      }, Math.max(1, Math.min(45000, deadline - Date.now())));
      pending.set(key, { resolve: resolveReply, reject, timer });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: key, method, params }) + "\n");
    });
  };
  const waitForClose = async ms => {
    let timer;
    try {
      return await Promise.race([closed, new Promise(resolveWait => {
        timer = setTimeout(() => resolveWait(null), ms);
      })]);
    } finally { clearTimeout(timer); }
  };
  const tools = new Map(), cursors = new Set();
  let duplicateTool = false, catalogMatchesStatic = null;
  try {
    const initialized = await rpc("initialize", {
      protocolVersion: "2025-11-25", capabilities: {},
      clientInfo: { name: "affinity-mcp-smoke", version: "1" },
      _meta: { "affinity-mcp/compareCatalog": true },
    });
    assert.ok(initialized?.protocolVersion === "2025-11-25" &&
      initialized.serverInfo?.name === manifest.name && initialized.serverInfo?.version === manifest.version,
    "Initialization does not match the selected manifest");
    const discovery = initialized._meta?.["affinity-mcp/discovery"];
    const staticTools = initialized._meta?.["affinity-mcp/staticTools"];
    if (discovery !== undefined || staticTools !== undefined) {
      assert.ok(discovery === "online", "The configured proxy did not initialize in online discovery mode");
    }
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    let cursor;
    do {
      const page = await rpc("tools/list", cursor === undefined ? {} : { cursor });
      assert.ok(Array.isArray(page?.tools), "Invalid tools/list result");
      for (const tool of page.tools) {
        assert.ok(typeof tool?.name === "string" && tool.name.length > 0, "Invalid tool name");
        if (tools.has(tool.name)) duplicateTool = true;
        tools.set(tool.name, catalogToolFields(tool));
      }
      cursor = page.nextCursor;
      if (cursor !== undefined) {
        assert.ok(typeof cursor === "string" && !cursors.has(cursor), "Invalid or repeated tools/list cursor");
        cursors.add(cursor);
      }
    } while (cursor !== undefined);
    if (staticTools !== undefined) {
      catalogMatchesStatic = false;
      if (Array.isArray(staticTools) && !duplicateTool) {
        const catalog = new Map(staticTools.map(tool => [tool?.name, catalogToolFields(tool)]));
        catalogMatchesStatic = catalog.size === staticTools.length && isDeepStrictEqual(tools, catalog);
      }
    }
    assert.ok(tools.has("read_sdk_documentation_topic"), "Online catalog lacks the preamble reader");
    const preamble = await rpc("tools/call", { name: "read_sdk_documentation_topic", arguments: { filename: "preamble" } });
    assert.ok(preamble?.isError === undefined || typeof preamble.isError === "boolean", "Invalid preamble isError flag");
    if (preamble?.isError === true) {
      throw new Error("The configured MCP endpoint returned a tool error from read_sdk_documentation_topic for the SDK preamble (isError). " +
        preambleToolError(preamble.content));
    }
    assert.ok(Array.isArray(preamble?.content), "Missing preamble content");
    const textParts = [];
    for (const block of preamble.content) {
      assert.ok(block !== null && typeof block === "object" && !Array.isArray(block) &&
        typeof block.type === "string" && block.type.trim().length > 0, "Invalid preamble content block");
      if (block.type === "text") {
        assert.ok(typeof block.text === "string", "Invalid preamble text content");
        textParts.push(block.text);
      } else if (block.type === "image") {
        assert.ok(typeof block.data === "string" && typeof block.mimeType === "string", "Invalid preamble image content");
      }
    }
    const text = textParts.join("\n");
    // shortcut: observed preamble shape; reverify these markers when Affinity changes its SDK prose.
    assert.ok(/JavaScript SDK for the Affinity(?: by Canva)? application/i.test(text) &&
      /require\s*\(\s*['"]\/document(?:\.js)?['"]\s*\)/.test(text) &&
      /console\.log\s*\(\s*\)/.test(text), "Empty or unrecognized SDK preamble");
  } catch (error) {
    failure = error;
  } finally {
    clearTimeout(overallTimer);
    if (!failure) stage = "cleanup";
    closing = true;
    child.stdin.end();
    let exit = await waitForClose(2000);
    if (!exit) {
      child.kill("SIGKILL");
      exit = await waitForClose(2000);
      cleanupError = new Error(exit ? "Proxy did not exit cleanly on stdin EOF" : "Proxy cleanup failed");
    } else if (exit.code !== 0) {
      cleanupError = new Error("Proxy exited unsuccessfully");
    }
  }
  const fallback = stderr.includes("Affinity discovery unavailable; using fallback tools:");
  if (fallback) {
    const diagnostic = "Discovery used fallback tools; online discovery was not verified";
    if (failure) {
      failure.message += " (" + diagnostic + ")";
    } else {
      stage = "tools/list";
      failure = new Error(diagnostic);
    }
  }
  failure ||= fatalError || cleanupError;
  if (buffer.length) failure ||= new Error("Incomplete proxy output after close");
  if (failure) throw Object.assign(failure, { stage });
  return {
    status: "PASS", pluginRoot, configuration, pluginVersion: manifest.version,
    proxySha256, nodeVersion, tools: tools.size, fallback, catalogMatchesStatic,
    applicationBuild: null, applicationPlatform: null,
  };
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { "plugin-root": { type: "string" }, config: { type: "string" } } });
    console.log(JSON.stringify(await checkInstalledConnection(values["plugin-root"], values.config), null, 2));
  } catch (error) {
    console.error("FAIL " + (error.stage || "configuration") + ": " + error.message);
    process.exitCode = 1;
  }
}
