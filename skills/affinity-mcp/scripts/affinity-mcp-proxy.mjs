#!/usr/bin/env node

const CLIENT_PROTOCOL_VERSION = "2025-11-25";
const PROXY_VERSION = "0.7.0-dev.2";
const AFFINITY_BASE_URL = process.env.AFFINITY_MCP_BASE_URL || "http://localhost:6767";
const AFFINITY_PROTOCOL_VERSION =
  process.env.AFFINITY_MCP_PROTOCOL_VERSION || "2025-11-25";
const timeoutSetting = process.env.AFFINITY_MCP_REQUEST_TIMEOUT_MS;
if (timeoutSetting !== undefined && (!/^\d+$/.test(timeoutSetting) || Number(timeoutSetting) < 100 || Number(timeoutSetting) > 300000)) {
  throw new Error("AFFINITY_MCP_REQUEST_TIMEOUT_MS must be an integer from 100 to 300000 milliseconds");
}
const REQUEST_TIMEOUT_MS = timeoutSetting === undefined ? 30000 : Number(timeoutSetting);
const DISCOVERY_MODE = process.env.AFFINITY_MCP_DISCOVERY ?? "local";
if (!["local", "online"].includes(DISCOVERY_MODE)) {
  throw new Error("AFFINITY_MCP_DISCOVERY must be local or online");
}
// Reserve time for a first submission and for the host to receive a diagnostic.
const CONNECT_MS = Math.min(10_000, Math.floor(REQUEST_TIMEOUT_MS * 0.6));
const COLD_REQUEST_MS = REQUEST_TIMEOUT_MS - Math.min(1000, Math.floor(REQUEST_TIMEOUT_MS / 10));
const DISCOVERY_IDLE_MS = 30_000;

function remaining(deadline, phase, method) {
  const ms = Math.floor(deadline - performance.now());
  if (ms < 1) throw failure(phase, "Deadline expired before submission", method, "not_submitted");
  return ms;
}

function baseDirectoryUrl() {
  const base = new URL(AFFINITY_BASE_URL);
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  return base;
}

function failure(phase, cause, method, outcome = method === "tools/call" ? "unknown" : "not_submitted") {
  const guidance = outcome === "unknown"
    ? " The tool may have executed. Inspect the target state before retrying; do not replay blindly."
    : phase === "connect" ? " Check the configured endpoint, whether Affinity is running and MCP is enabled." : "";
  return Object.assign(new Error(`Affinity MCP ${phase}: ${cause}.${guidance}`), {
    data: { phase, cause, method, outcome },
  });
}

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isRequestId = value => typeof value === "string" || Number.isInteger(value);

const STATIC_TOOLS = [
  {
    name: "add_sdk_hint",
    description: "Add a hint to the preamble document so future sessions can be more efficient.",
    inputSchema: {
      type: "object",
      properties: { hint: { type: "string", description: "The hint to add to the preamble." } },
      required: ["hint"],
    },
  },
  {
    name: "execute_script",
    description:
      "Execute Javascript and return the results. You MUST read the 'preamble' documentation before using this tool.",
    inputSchema: {
      type: "object",
      properties: {
        script: { type: "string", description: "The Javascript to execute" },
      },
      required: ["script"],
    },
  },
  {
    name: "list_library_scripts",
    description: "List the names of the scripts in the script library.",
    inputSchema: { type: "object" },
  },
  {
    name: "list_sdk_documentation",
    description: "List SDK documentation topics.",
    annotations: { readOnlyHint: true },
    inputSchema: { type: "object" },
  },
  {
    name: "read_library_script",
    description: "Read a script from the script library.",
    inputSchema: {
      type: "object",
      properties: { title: { type: "string", description: "The title of the script to read." } },
      required: ["title"],
    },
  },
  {
    name: "read_sdk_documentation_topic",
    description:
      "Read SDK documentation topic. You MUST run this tool with the 'preamble' file before any other files.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {
        filename: {
          type: "string",
          description: "The SDK documentation filename from list_sdk_documentation",
        },
      },
      required: ["filename"],
    },
  },
  {
    name: "render_selection",
    description: "Render the currently selected nodes to a base64 encoded JPEG. The JPEG has a maximum dimension of 1024px, so may be downscaled.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {
        document_session_uuid: {
          type: "string",
          description: "The session Uuid of the document to render.",
        },
      },
      required: ["document_session_uuid"],
    },
  },
  {
    name: "render_spread",
    description: "Render a spread to a base64 encoded JPEG. The JPEG has a maximum dimension of 1024px, so may be downscaled.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {
        document_session_uuid: {
          type: "string",
          description: "The session Uuid of the document to render.",
        },
        spread_index: {
          type: "number",
          description: "The zero-based index of the spread to render.",
        },
      },
      required: ["document_session_uuid", "spread_index"],
    },
  },
  {
    name: "report_sdk_issue",
    description: "Report an issue with the SDK to the Affinity. Be sure the issue is real before reporting.",
    inputSchema: {
      type: "object",
      properties: {
        description: { type: "string", description: "A description of the SDK issue" },
        code: { type: "string", description: "JavaScript demonstrating the issue, if appropriate" },
      },
      required: ["description"],
    },
  },
  {
    name: "save_script_to_library",
    description: "Completed scripts can be saved to the Affinity script library for use later on.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "The title of the script" },
        description: { type: "string", description: "A brief description of the script" },
        code: { type: "string", description: "The JavaScript itself" },
      },
      required: ["title", "description", "code"],
    },
  },
  {
    name: "search_sdk_hints",
    description: "Search a global pool of SDK hints from millions of other MCP sessions. Use it to check for existing solutions to problems you are facing.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "A prompt describing the issue you are facing." },
      },
      required: ["prompt"],
    },
  },
];

const READ_ONLY_TOOLS = new Set(STATIC_TOOLS.filter(tool => tool.annotations?.readOnlyHint === true).map(tool => tool.name));

class AffinitySseClient {
  constructor() {
    this.controller = null;
    this.endpointPath = null;
    this.pending = new Map();
    this.nextId = 1;
    this.connected = false;
    this.connecting = null;
    this.finishEndpointWait = null;
    this.discovery = null;
  }

  acquire() {
    const deadline = this.connected ? null : performance.now() + COLD_REQUEST_MS;
    const ready = this.#ensureConnected();
    const discovery = this.discovery;
    if (discovery) {
      clearTimeout(discovery.timer);
      discovery.timer = null;
      discovery.active++;
    }
    return { ready, deadline, controller: this.controller, [Symbol.dispose]: () => this.#release(discovery) };
  }

  #release(discovery) {
    if (!discovery || this.discovery !== discovery) return;
    discovery.active--;
    if (discovery.active || discovery.timer || !this.connected) return;
    discovery.timer = setTimeout(() => {
      if (this.discovery !== discovery) return;
      discovery.timer = null;
      if (!discovery.active) this.close();
    }, DISCOVERY_IDLE_MS);
    discovery.timer.unref();
  }

  #stopDiscovery() {
    if (this.discovery?.timer) clearTimeout(this.discovery.timer);
    this.discovery = null;
  }

  async #ensureConnected() {
    if (this.connected) return;
    if (this.connecting) return this.connecting;
    const connecting = this.connecting = this.#connect();
    try {
      await connecting;
    } catch (err) {
      if (this.connecting === connecting) this.close();
      throw err;
    } finally {
      if (this.connecting === connecting) this.connecting = null;
    }
  }

  async #connect() {
    this.close();
    this.controller = new AbortController();
    this.discovery = { active: 0, timer: null };
    const controller = this.controller;
    const deadline = performance.now() + CONNECT_MS;
    const timer = setTimeout(() => controller.abort(failure("connect", "Timed out opening SSE")), CONNECT_MS);
    let res;
    try {
      const discovery = baseDirectoryUrl();
      discovery.pathname += "sse";
      res = await fetch(discovery, {
        headers: { Accept: "text/event-stream" },
        signal: controller.signal,
        redirect: "error",
      });
    } catch (err) {
      controller.signal.throwIfAborted();
      throw failure("connect", err.message);
    } finally {
      clearTimeout(timer);
    }
    controller.signal.throwIfAborted();
    if (!res.ok || !res.body) {
      throw failure("connect", `SSE HTTP ${res.status}`);
    }
    const endpointWaitMs = Math.min(5000, Math.floor(deadline - performance.now()));
    if (endpointWaitMs < 1) throw failure("endpoint", "Timed out waiting for endpoint");
    const endpointReady = this.#waitForEndpoint(controller, endpointWaitMs);
    endpointReady.catch(() => {});
    this.#readSse(res.body, controller);
    await endpointReady;
    controller.signal.throwIfAborted();
    const initialized = await this.request("initialize", {
      protocolVersion: AFFINITY_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "affinity-mcp-proxy", version: PROXY_VERSION },
    }, remaining(deadline, "post", "initialize"));
    controller.signal.throwIfAborted();
    if (typeof initialized.protocolVersion !== "string" || !isObject(initialized.capabilities) ||
        !isObject(initialized.serverInfo) || typeof initialized.serverInfo.name !== "string" ||
        typeof initialized.serverInfo.version !== "string") {
      throw failure("upstream", "Invalid upstream initialize result", "initialize");
    }
    if (initialized.protocolVersion !== AFFINITY_PROTOCOL_VERSION) {
      throw failure("upstream", "Unsupported upstream protocol version", "initialize");
    }
    await this.#post({ jsonrpc: "2.0", method: "notifications/initialized", params: {} },
      controller, remaining(deadline, "post", "notifications/initialized"));
    controller.signal.throwIfAborted();
    if (this.controller !== controller || !this.endpointPath) {
      throw failure("sse", "connection closed during initialization");
    }
    this.connected = true;
  }

  close() {
    this.#stopDiscovery();
    this.connecting = null;
    this.connected = false;
    this.endpointPath = null;
    this.controller?.abort(failure("sse", "connection closed"));
    this.controller = null;
    this.#clearPending("sse", "connection closed");
  }

  #readSse(body, controller) {
    const decoder = new TextDecoder();
    let buffer = "";
    let eventName = "";
    let eventData = "";
    let skipLF = false;

    (async () => {
      let reader;
      try {
        reader = body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (this.controller !== controller || controller.signal.aborted) return;
          buffer += decoder.decode(value, { stream: true });
          for (;;) {
            if (skipLF) {
              if (!buffer.length) break;
              if (buffer[0] === "\n") buffer = buffer.slice(1);
              skipLF = false;
            }
            const nl = buffer.search(/[\r\n]/);
            if (nl < 0) break;
            const line = buffer.slice(0, nl);
            skipLF = buffer[nl] === "\r";
            buffer = buffer.slice(nl + 1);
            if (line === "") {
              this.#flushEvent(eventName, eventData, controller);
              eventName = "";
              eventData = "";
            } else {
              const colon = line.indexOf(":");
              const field = colon < 0 ? line : line.slice(0, colon);
              const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
              if (field === "event") eventName = value;
              else if (field === "data") eventData += value + "\n";
            }
          }
        }
        this.#endStream(controller, failure("sse", "connection closed"));
      } catch (err) {
        this.#endStream(controller, err.data ? err : failure("sse", err.message));
      } finally {
        reader?.releaseLock();
      }
    })();
  }

  #flushEvent(eventName, eventData, controller) {
    if (eventName === "endpoint") {
      const address = eventData.trim();
      if (!address) throw failure("endpoint", "empty endpoint");
      try {
        // Query-only and fragment-only references retain the configured resource path.
        const base = /^[?#]/.test(address) ? new URL(AFFINITY_BASE_URL) : baseDirectoryUrl();
        const endpoint = new URL(address, base);
        if (endpoint.origin !== base.origin) {
          throw new Error("endpoint must use the configured server origin");
        }
        this.endpointPath = endpoint.href;
        this.finishEndpointWait?.();
      } catch (err) {
        throw failure("endpoint", err.message);
      }
    } else if ((!eventName || eventName === "message") && eventData.trim()) {
      const msg = JSON.parse(eventData);
      if (!isObject(msg) || msg.jsonrpc !== "2.0") {
        throw failure("sse", "Invalid upstream JSON-RPC message");
      }
      if (Object.hasOwn(msg, "method")) {
        if (typeof msg.method !== "string" || (Object.hasOwn(msg, "id") && !isRequestId(msg.id))) {
          throw failure("sse", "Invalid upstream JSON-RPC request");
        }
        if (!Object.hasOwn(msg, "id")) return;
        if (!this.endpointPath) throw failure("endpoint", "endpoint is not ready");
        const reply = { jsonrpc: "2.0", id: msg.id };
        if (Object.hasOwn(msg, "params") && !isObject(msg.params)) {
          reply.error = { code: -32602, message: "params must be an object" };
        } else if (msg.method === "ping") {
          reply.result = {};
        } else {
          reply.error = { code: -32601, message: `Unsupported method: ${msg.method}` };
        }
        // Reply IDs belong to the upstream request, independently of our pending IDs.
        this.#post(reply, controller).catch(err => this.#endStream(controller, err));
        return;
      }
      if (this.pending.has(msg.id)) {
        const hasResult = Object.hasOwn(msg, "result");
        const hasError = Object.hasOwn(msg, "error");
        if (!isRequestId(msg.id) || hasResult === hasError ||
            (hasResult && !isObject(msg.result)) ||
            (hasError && (!isObject(msg.error) || !Number.isInteger(msg.error.code) || typeof msg.error.message !== "string"))) {
          throw failure("sse", "Invalid upstream JSON-RPC response");
        }
        const { resolve, reject, timer, method } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (hasError) reject(failure("upstream", JSON.stringify(msg.error), method));
        else resolve(msg.result);
      }
    }
  }

  #clearPending(phase, cause) {
    for (const { reject, timer, method } of this.pending.values()) {
      clearTimeout(timer);
      reject(failure(phase, cause, method));
    }
    this.pending.clear();
  }

  #endStream(controller, err) {
    if (this.controller !== controller || controller.signal.aborted) return;
    this.#stopDiscovery();
    this.connected = false;
    this.endpointPath = null;
    this.#clearPending(err.data.phase, err.data.cause);
    controller.abort(err);
  }

  #waitForEndpoint(controller, waitMs) {
    const { signal } = controller;
    if (signal.aborted) return Promise.reject(signal.reason);
    if (this.endpointPath) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#endStream(controller, failure("endpoint", "Timed out waiting for endpoint"));
      }, waitMs);
      const finish = () => {
        this.finishEndpointWait = null;
        clearTimeout(timer);
        signal.removeEventListener("abort", finish);
        if (signal.aborted) reject(signal.reason);
        else resolve();
      };
      this.finishEndpointWait = finish;
      signal.addEventListener("abort", finish, { once: true });
    });
  }

  async request(method, params, timeout = REQUEST_TIMEOUT_MS) {
    if (!this.endpointPath) throw this.controller?.signal.reason || failure("endpoint", "endpoint is not ready", method, "not_submitted");
    if (method === "tools/call") this.#stopDiscovery();
    const id = this.nextId++;
    let postComplete = false;
    const result = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(failure(postComplete ? "response" : "post", `Timed out waiting for ${method} after ${timeout} ms`, method));
        }
      }, timeout);
      this.pending.set(id, { resolve, reject, timer, method });
    });

    // The first terminal event wins, including an SSE reply before POST completes.
    // Always observe the POST rejection, even after its request has settled.
    this.#post({ jsonrpc: "2.0", id, method, params }, this.controller, timeout).then(() => {
      postComplete = true;
    }).catch(err => {
      const pending = this.pending.get(id);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(id);
        pending.reject(err);
      }
    });
    return result;
  }

  async #post(payload, controller, timeout = REQUEST_TIMEOUT_MS) {
    if (!controller || this.controller !== controller) throw failure("sse", "connection closed");
    controller.signal.throwIfAborted();
    if (!this.endpointPath) throw failure("endpoint", "endpoint is not ready");
    // An SSE result can arrive before its POST finishes. Upstream replies also use POST.
    const discovery = this.discovery;
    if (discovery) discovery.active++;
    try {
      const res = await fetch(this.endpointPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]),
        redirect: "error",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text()}`);
    } catch (err) {
      controller.signal.throwIfAborted();
      throw failure("post", err.message, payload.method);
    } finally {
      this.#release(discovery);
    }
  }

  async listTools(params, timeout) {
    const result = await this.request("tools/list", params, timeout);
    if (Array.isArray(result.tools)) {
      // ZCode gives a tool's timeoutMs precedence over the server's call timeout.
      for (const tool of result.tools) {
        if (isObject(tool?._meta)) delete tool._meta.timeoutMs;
        if (!READ_ONLY_TOOLS.has(tool?.name)) continue;
        const { annotations = {} } = tool;
        if (!isObject(annotations) || Object.hasOwn(annotations, "readOnlyHint") || annotations.destructiveHint === true) continue;
        if (["destructiveHint", "idempotentHint", "openWorldHint"].some(
          hint => Object.hasOwn(annotations, hint) && typeof annotations[hint] !== "boolean",
        )) continue;
        tool.annotations = { ...annotations, readOnlyHint: true };
      }
    }
    return result;
  }

}

const affinity = new AffinitySseClient();
// Client IDs are independent of the transport's upstream pending IDs.
const cancellable = new Map();

function cancelRequest(id) {
  const request = cancellable.get(id);
  if (!request) return;
  cancellable.delete(id);
  if (affinity.connected || affinity.controller !== request.controller) return;
  for (const other of cancellable.values()) {
    if (other.controller === request.controller) return;
  }
  affinity.close();
}
const MAX_MESSAGE_BYTES = 16 * 1024 * 1024;
const MAX_HEADER_BYTES = 16 * 1024;
let storage = Buffer.alloc(0), buffered = 0;
let framedStdio;
let bodyLength;

function rejectOversizeInput(kind) {
  process.exitCode = 1;
  process.stdin.destroy();
  console.error(`Affinity MCP stdio ${kind} exceeds the input limit`);
  affinity.close();
}

process.stdin.on("data", (chunk) => {
  const size = buffered + chunk.length;
  if (size > storage.length) {
    const next = Buffer.allocUnsafe(Math.max(size, Math.min(2 * buffered, MAX_MESSAGE_BYTES)));
    storage.copy(next, 0, 0, buffered);
    storage = next;
  }
  chunk.copy(storage, buffered);
  let inputBuffer = storage.subarray(0, size);
  let searchFrom = buffered;
  while (inputBuffer.length) {
    if (framedStdio === undefined) {
      // Keep compatibility with clients that used this proxy's old framing.
      if (inputBuffer[0] === 67 || inputBuffer[0] === 99) {
        const probe = inputBuffer.subarray(0, MAX_HEADER_BYTES);
        const separator = probe.indexOf("\r\n\r\n");
        const prefix = probe.subarray(0, separator < 0 ? probe.length : separator + 2).toString("utf8");
        const lines = prefix.split("\n");
        const tail = lines.pop();
        const isHeader = (!tail || tail === "\r" || /^[!#$%&'*+.^_`|~0-9A-Za-z-]+(?::[^\r\n]*\r?)?$/.test(tail)) &&
          lines.every(line => /^[!#$%&'*+.^_`|~0-9A-Za-z-]+:[^\r\n]*\r$/.test(line));
        if (isHeader && separator < 0) {
          if (inputBuffer.length > MAX_HEADER_BYTES) return rejectOversizeInput("header");
          break;
        }
        framedStdio = isHeader && lines.some(line => /^content-length:[ \t]*\d+[ \t]*\r$/i.test(line));
        searchFrom = 0;
      } else framedStdio = false;
    }
    if (!framedStdio) {
      const end = inputBuffer.indexOf("\n", searchFrom);
      if ((end < 0 ? inputBuffer.length : end) > MAX_MESSAGE_BYTES) return rejectOversizeInput("message");
      if (end < 0) break;
      const rawMessage = inputBuffer.subarray(0, end).toString("utf8");
      inputBuffer = inputBuffer.subarray(end + 1);
      searchFrom = 0;
      if (rawMessage.trim()) receive(rawMessage);
      continue;
    }
    if (bodyLength === undefined) {
      const separator = inputBuffer.subarray(0, MAX_HEADER_BYTES).indexOf("\r\n\r\n");
      if (separator < 0) {
        if (inputBuffer.length > MAX_HEADER_BYTES) return rejectOversizeInput("header");
        break;
      }
      const header = inputBuffer.subarray(0, separator).toString("utf8");
      inputBuffer = inputBuffer.subarray(separator + 4);
      const match = header.match(/(?:^|\r\n)content-length:[ \t]*(\d+)[ \t]*(?:\r\n|$)/i);
      if (!match) continue;
      bodyLength = Number(match[1]);
      if (bodyLength > MAX_MESSAGE_BYTES) return rejectOversizeInput("message");
    }
    if (inputBuffer.length < bodyLength) break;
    const rawMessage = inputBuffer.subarray(0, bodyLength).toString("utf8");
    inputBuffer = inputBuffer.subarray(bodyLength);
    bodyLength = undefined;
    receive(rawMessage);
  }
  buffered = inputBuffer.length;
  if (!buffered) storage = Buffer.alloc(0);
  else if (inputBuffer.byteOffset !== storage.byteOffset) inputBuffer.copy(storage, 0);
});

function receive(rawMessage) {
  let message;
  try {
    message = JSON.parse(rawMessage);
  } catch {
    sendError(null, -32700, "Invalid JSON");
    return;
  }
  if (!isObject(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string" ||
      (Object.hasOwn(message, "id") && !isRequestId(message.id))) {
    sendError(isObject(message) && isRequestId(message.id) ? message.id : null, -32600, "Invalid JSON-RPC request");
    return;
  }
  if (!Object.hasOwn(message, "id")) {
    const params = message.params;
    if (message.method === "notifications/cancelled" && isObject(params) && isRequestId(params.requestId) &&
        (!Object.hasOwn(params, "reason") || typeof params.reason === "string") &&
        (!Object.hasOwn(params, "_meta") || isObject(params._meta))) {
      cancelRequest(params.requestId);
    }
    return;
  }
  if (Object.hasOwn(message, "params") && !isObject(message.params)) {
    sendError(message.id, -32602, "params must be an object");
    return;
  }
  handleMessage(message).catch(err => sendError(message.id, -32603, err.message));
}

process.stdin.on("end", () => {
  affinity.close();
  if (!process.exitCode) process.exit(0);
});

process.on("SIGINT", () => {
  affinity.close();
  process.exit(0);
});

process.on("SIGTERM", () => {
  affinity.close();
  process.exit(0);
});

async function forwardRequest({ id, method, params = {} }) {
  if (cancellable.has(id)) {
    sendError(id, -32600, "Request ID already in use");
    return;
  }
  const listing = method === "tools/list";
  const firstPage = listing && !Object.hasOwn(params, "cursor");
  if (firstPage && DISCOVERY_MODE === "local" && !affinity.connected) {
    sendResult(id, { tools: STATIC_TOOLS });
    return;
  }
  using connection = affinity.acquire();
  cancellable.set(id, connection);
  let timeout;
  try {
    await connection.ready;
    if (cancellable.get(id) !== connection) return;
    connection.controller.signal.throwIfAborted();
    timeout = connection.deadline === null ? REQUEST_TIMEOUT_MS : remaining(connection.deadline, "connect", method);
    if (listing) {
      const result = await affinity.listTools(params, timeout);
      if (cancellable.get(id) === connection) sendResult(id, result);
      return;
    }
  } catch (error) {
    if (cancellable.get(id) !== connection) return;
    if (!firstPage) throw error;
    console.error(`Affinity discovery unavailable; using fallback tools: ${error.message}`);
    sendResult(id, { tools: STATIC_TOOLS });
    return;
  } finally {
    if (cancellable.get(id) === connection) cancellable.delete(id);
  }
  // A tool already attempted upstream must report its outcome even after cancellation.
  sendResult(id, await affinity.request(method, { name: params.name, arguments: params.arguments ?? {} }, timeout));
}

async function handleMessage(message) {
  try {
    switch (message.method) {
      case "initialize":
        if (typeof message.params?.protocolVersion !== "string") {
          sendError(message.id, -32602, "protocolVersion must be a string");
          break;
        }
        sendResult(message.id, {
          protocolVersion: CLIENT_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: "affinity-mcp", version: PROXY_VERSION },
          ...(message.params._meta?.["affinity-mcp/compareCatalog"] === true && {
            _meta: { "affinity-mcp/discovery": DISCOVERY_MODE, "affinity-mcp/staticTools": STATIC_TOOLS },
          }),
          instructions:
            "On each new upstream Affinity connection, or after a preamble refusal, read the 'preamble' with read_sdk_documentation_topic and read only the affected SDK topics needed for the current script (including read-only inventory), checking native ranges before constrained calls or struct writes. " +
            "An upstream SSE reconnect in the same stdio process does not repeat the host initialize handshake. Re-identify the target if its UUID is invalid. " +
            "For any attempted write with outcome=unknown, restore applicable connection prerequisites and target identity, then compare actual state with the original baseline and intended result. " +
            "An unknown outcome alone does not establish a reconnect. While the script may still run, one unchanged readback cannot prove work is missing. " +
            "Check post-state even for empty or truncated output or text containing Error: with isError=false. Complete only work proven missing. Stop on ambiguity and never replay blindly.",
        });
        break;

      case "ping":
        sendResult(message.id, {});
        break;

      case "tools/list": {
        const params = message.params ?? {};
        if (Object.hasOwn(params, "cursor") && typeof params.cursor !== "string") {
          sendError(message.id, -32602, "cursor must be a string");
          break;
        }
        await forwardRequest(message);
        break;
      }

      case "tools/call":
        if (!isObject(message.params) || typeof message.params.name !== "string" ||
            (Object.hasOwn(message.params, "arguments") && !isObject(message.params.arguments))) {
          sendError(message.id, -32602, "tools/call requires a string name and object arguments");
          break;
        }
        await forwardRequest(message);
        break;

      case "resources/list":
        sendResult(message.id, { resources: [] });
        break;

      case "prompts/list":
        sendResult(message.id, { prompts: [] });
        break;

      default:
        sendError(message.id, -32601, `Unsupported method: ${message.method}`);
    }
  } catch (err) {
    sendError(
      message.id,
      -32603,
      `Affinity MCP proxy error: ${err.message}`,
      err.data,
    );
  }
}

function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message, data) {
  send({ jsonrpc: "2.0", id, error: { code, message, ...(data && { data }) } });
}

function send(message) {
  const body = Buffer.from(JSON.stringify(message), "utf8");
  if (framedStdio) process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
  process.stdout.write(body);
  if (!framedStdio) process.stdout.write("\n");
}
