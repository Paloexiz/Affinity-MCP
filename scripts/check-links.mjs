import { Lexer, Tokenizer } from "./vendor/marked/marked.mjs";
import { scanHtml, scanMarkdownHtml } from "./html-tags.mjs";
import { decodeHTMLAttribute } from "./vendor/parse5/tokenizer.mjs";
import { readFileSync, lstatSync, readdirSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { posix, resolve, join } from "node:path";
import { parseArgs } from "node:util";
import { checkReleaseChangelogs, releaseFiles } from "./build-release-changelog.mjs";

const fail = message => { throw new Error(message); };
function git(root, args) {
  try {
    const bytes = execFileSync("git", ["--no-replace-objects", "--no-lazy-fetch", ...args], { cwd: root, stdio: "pipe", maxBuffer: 32 * 1024 * 1024 });
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes).trimEnd();
  } catch { fail("Cannot verify Git objects locally. No implicit fetch was attempted."); }
}
function visible(text, { heading = false } = {}) {
  text = text.replace(/\r\n/g, "\n");
  let fence, comment = false;
  return text.split("\n").map(line => {
    const match = heading ? null : /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    const marker = match?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && /^[ \t]*$/.test(match[2])) fence = undefined;
      return "";
    }
    if (!comment && marker && (marker[0] !== "`" || !match[2].includes("`"))) { fence = marker; return ""; }
    let output = "", offset = 0;
    while (offset < line.length) {
      if (comment) {
        const end = line.indexOf("-->", offset);
        if (end === -1) break;
        offset = end + 3; comment = false;
      } else {
        const token = /`+|<!--/.exec(line.slice(offset));
        if (!token) { output += line.slice(offset); break; }
        output += line.slice(offset, offset + token.index);
        offset += token.index + token[0].length;
        if (token[0] === "<!--") comment = true;
        else {
          // shortcut: only same-line code spans; use fenced examples until a fuller parser is needed.
          const close = [...line.slice(offset).matchAll(/`+/g)].find(run => run[0] === token[0]);
          output += token[0];
          if (close) {
            output += line.slice(offset, offset + close.index + close[0].length);
            offset += close.index + close[0].length;
          } else if (!heading) fail("Unmatched or multiline inline code is unsupported; use fenced code.");
        }
      }
    }
    return output;
  }).join("\n");
}

class CheckedTokenizer extends Tokenizer {
  reflink(src, definitions) {
    const token = super.reflink(src, definitions);
    if (token?.type === "text") {
      const full = this.rules.inline.reflink.exec(src);
      const short = full ?? this.rules.inline.nolink.exec(src);
      if (full || short?.[0].endsWith("][]")) {
        const label = (short[2] || short[1]).trim().replace(/\s+/g, " ").toLowerCase();
        return { type: "missingReference", raw: token.raw, label };
      }
    }
    return token;
  }
}

function decodeMarkdownHref(href) {
  return href.replace(/&(?:#\d{1,7}|#[Xx][\da-fA-F]{1,6}|[a-zA-Z][\da-zA-Z]*);/g, decodeHTMLAttribute);
}

function documentReferences(text, source) {
  const links = [], renderedLinks = [], anchors = new Set(), headingSuffixes = new Map();
  function addHeading(token) {
    // Use the source spelling for both styles. Marked's token.text strips whitespace used by existing fragment URLs.
    const atx = /^ {0,3}#{1,6}(?=\s|$)/.exec(token.raw);
    const source = atx ? token.raw.slice(atx[0].length) : token.raw.slice(0, token.raw.trimEnd().lastIndexOf("\n"));
    const content = source.includes("<!--") ? visible(source, { heading: true }) : source;
    if (!content.trim()) return;
    const line = atx ? content : content.replaceAll("\n", " ");
    const title = /^[^\S\r\n]*(.+?)[^\S\r\n]*#*$/m.exec(line)[1];
    const slug = title.replace(/<[^>]*>/g, "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}_\-\s]/gu, "").replace(/\s/g, "-");
    let fragment = slug;
    while (headingSuffixes.has(fragment)) {
      const suffix = headingSuffixes.get(slug) + 1;
      headingSuffixes.set(slug, suffix);
      fragment = `${slug}-${suffix}`;
    }
    headingSuffixes.set(fragment, 0);
    anchors.add(fragment);
  }
  function recordLink(name, value) {
    if (/^(?:href|src|xlink:href)$/i.test(name)) links.push(value);
  }
  function recordAnchor(name, value) {
    if (value && /^(?:id|name)$/i.test(name)) anchors.add(value);
  }
  // Source links follow Markdown block boundaries. A textarea can hide targets in later paragraphs of its container.
  let textarea;
  function visit(tokens, inlineState = {}, container = tokens) {
    for (const token of tokens) {
      if (token.type === "html") {
        const linkState = scanHtml(token.raw, token.block ? undefined : inlineState.links, recordLink);
        const anchorState = scanHtml(token.raw, textarea?.state ?? (token.block ? undefined : inlineState.anchors), recordAnchor);
        if (anchorState?.rawTag !== "textarea") textarea = undefined;
        else if (anchorState !== textarea?.state) textarea = { state: anchorState, container };
        if (!token.block) {
          inlineState.links = linkState;
          inlineState.anchors = textarea ? undefined : anchorState;
        }
        continue;
      }
      if (token.type === "image") {
        if (!inlineState.links?.rawTag) links.push(decodeMarkdownHref(token.href));
        continue; // The description is rendered as plain alt text.
      }
      if (!inlineState.links?.rawTag) {
        if (token.type === "missingReference") fail("Unresolved link reference: " + token.label + ".");
        if (token.type === "link" && token.raw.startsWith("[")) links.push(decodeMarkdownHref(token.href));
        if ((token.type === "codespan" && token.raw.includes("\n")) ||
          (token.type === "text" && !token.tokens && token.raw.includes("`"))) {
          fail("Unmatched or multiline inline code is unsupported; use fenced code.");
        }
      }
      if (token.type === "heading" && !textarea && !inlineState.anchors?.rawTag) addHeading(token);
      if (token.type === "list") {
        for (const item of token.items) visit(item.tokens);
      } else if (token.type === "table") {
        for (const row of [token.header, ...token.rows]) for (const cell of row) visit(cell.tokens);
      } else if (token.tokens) {
        const inline = ["em", "strong", "del", "link"].includes(token.type);
        visit(token.tokens, inline ? inlineState : undefined, token.type === "blockquote" ? token.tokens : container);
      }
    }
    if (textarea?.container === tokens) textarea = undefined;
  }
  if (/\.html$/i.test(source)) {
    scanHtml(text, undefined, (name, value) => {
      recordLink(name, value);
      recordAnchor(name, value);
    });
  } else {
    // The opening YAML block in a Skill is host metadata. Its closing rule is not a Setext underline.
    const markdown = posix.basename(source) === "SKILL.md"
      ? text.replace(/^---[ \t]*\r?\n(?:[^\n]*\n)*?---[ \t]*(?:\r?\n|$)/, "")
      : text;
    visit(Lexer.lex(markdown, { gfm: true, tokenizer: new CheckedTokenizer() }));
    scanMarkdownHtml(Lexer.lex(markdown), (name, value) => {
      if (/^(?:href|src|xlink:href)$/i.test(name)) renderedLinks.push(value);
    });
  }
  return { links, anchors, renderedLinks };
}

function documentReader(read) {
  const documents = new Map();
  return path => {
    if (!documents.has(path)) documents.set(path, documentReferences(read(path), path));
    return documents.get(path);
  };
}

function target(source, url) {
  if (/^(?:https?:|mailto:)/i.test(url) || url.startsWith("//")) return null;
  if (/^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith("/") || url.includes("\\")) fail(`Unsupported absolute/local link in ${source}.`);
  let path; let fragment;
  try { [path, fragment] = url.split("#").map(decodeURIComponent); path = path.split("?")[0]; }
  catch { fail(`Malformed link encoding in ${source}.`); }
  path = path ? posix.normalize(posix.join(posix.dirname(source), path)) : source;
  if (path === ".." || path.startsWith("../") || path.startsWith("/") || path.includes("\\") || /[\x00-\x1f]/.test(path)) fail(`Link outside repository in ${source}.`);
  return { path, fragment };
}

function documentTargets(source, { links, renderedLinks }) {
  const targets = links.map(href => target(source, href)).filter(Boolean);
  const counts = new Map();
  for (const item of targets) {
    const key = JSON.stringify(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  // GFM may expose extra local links or percent-encode a destination already counted in source.
  for (const href of renderedLinks) {
    const item = target(source, href);
    if (!item) continue;
    const key = JSON.stringify(item);
    if (counts.get(key)) counts.set(key, counts.get(key) - 1);
    else targets.push(item);
  }
  return targets;
}

function isVersioningGuide(source, href) {
  return !/^(?:[a-z][a-z\d+.-]*:|\/)/i.test(href) && target(source, href)?.path === "docs/versioning.md";
}

export function pinReadmeVersioningLinks(markdown, source, url) {
  const destinations = text => {
    const { links, renderedLinks } = documentReferences(text, source);
    return [...links, ...renderedLinks];
  };
  const pathOf = href => href.split(/[?#]/, 1)[0];
  const original = destinations(markdown);
  const paths = new Set(original.filter(href => isVersioningGuide(source, href)).map(pathOf));
  if (!paths.size) fail(`Missing versioning guide link in ${source}.`);

  // Marked supplies destinations but no source offsets. Probe each literal occurrence
  // so examples, reference labels, titles and unrelated links retain their original bytes.
  let probe = "affinityversioninglinkprobe";
  const folded = markdown.toLowerCase(); // Markdown reference labels are case-insensitive.
  while (folded.includes(probe) || original.some(href => pathOf(href) === probe)) probe += "x";
  // Match Markdown escapes and the actual entity spellings present in destinations.
  const entities = new Map();
  for (const [raw] of markdown.matchAll(/&(?:#(?:x[\da-f]+|\d+)|[a-z][\da-z]*);?/gi)) {
    const char = decodeHTMLAttribute(raw);
    if (char.length !== 1) continue;
    if (!entities.has(char)) entities.set(char, new Set());
    entities.get(char).add(RegExp.escape(raw));
  }
  const sourcePattern = path => Array.from(path, char => {
    const literal = (/[!-/:-@[-`{-~]/.test(char) ? "\\\\?" : "") + RegExp.escape(char);
    return entities.has(char) ? `(?:${[literal, ...entities.get(char)].join("|")})` : literal;
  }).join("");
  const spellings = [...paths].sort((a, b) => b.length - a.length).map(sourcePattern);
  const linked = markdown.replace(new RegExp(spellings.join("|"), "g"), (path, offset) => {
    const marked = markdown.slice(0, offset) + probe + markdown.slice(offset + path.length);
    try {
      const after = destinations(marked);
      if (after.length !== original.length) return path;
      let changed = false;
      for (const [i, href] of after.entries()) {
        const before = original[i];
        if (href === before) continue;
        const beforePath = pathOf(before);
        if (!paths.has(beforePath) || href !== probe + before.slice(beforePath.length)) return path;
        changed = true;
      }
      if (changed) return url;
    } catch { /* Changing a reference label can temporarily make the reference unresolved. */ }
    return path;
  });
  const expected = original.map(href => paths.has(pathOf(href)) ? url + href.slice(pathOf(href).length) : href);
  if (JSON.stringify(destinations(linked)) !== JSON.stringify(expected)) fail(`Could not pin the versioning guide link in ${source}.`);
  return linked;
}

function safeFile(root, path) {
  let current = root;
  for (const part of path.split("/")) {
    current = join(current, part);
    let stat; try { stat = lstatSync(current); } catch { fail(`Missing local link/source: ${path}.`); }
    if (stat.isSymbolicLink()) fail(`Symlink is not an allowed link/source: ${path}.`);
  }
  const result = spawnSync("git", ["check-ignore", "--no-index", "-q", "--", path], { cwd: root });
  if (result.status === 0) fail(`Local link/source is ignored: ${path}.`);
  if (result.status !== 1) fail("Cannot verify ignore rules.");
  return lstatSync(join(root, path));
}

function documentedFiles(text) {
  const sections = visible(text).split(/^<a id="production-content"><\/a>[ \t]*$/m);
  const section = sections.length === 2 ? sections[1].split(/^## /m)[1] : undefined;
  if (!section) fail("Missing documented production allowlist.");
  const paths = [];
  for (const line of section.split("\n").filter(line => line.startsWith("|"))) {
    const literals = [...line.matchAll(/`([^`]+)`/g)].map(match => match[1]);
    let prefix = "";
    for (const path of literals) {
      if (path.endsWith("/")) prefix = path;
      else paths.push(path.includes("/") ? path : prefix + path);
    }
  }
  return paths.sort();
}

export function checkLinks(root, { production = true, productionRoot } = {}) {
  root = resolve(root);
  const files = [...new Set(git(root, ["ls-files", "--cached", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean))];
  const known = new Set(files);
  const available = path => path === "." || known.has(path) || files.some(file => file.startsWith(path.replace(/\/$/, "") + "/"));
  const read = path => readFileSync(join(root, path), "utf8");
  const readDocument = documentReader(read);
  let checked = 0;
  const documents = files.filter(path => /\.(?:md|html)$/i.test(path));
  for (const source of documents) {
    safeFile(root, source);
    const targets = documentTargets(source, readDocument(source));
    for (const { path, fragment } of targets) {
      safeFile(root, path);
      if (!available(path)) fail(`Local link is not trackable: ${source} -> ${path}.`);
      if (fragment && /\.(?:md|html)$/i.test(path) && !readDocument(path).anchors.has(fragment)) fail(`Missing link anchor: ${source} -> ${path}#${fragment}.`);
      checked++;
    }
  }
  if (!production && productionRoot === undefined) return { ok: true, documents: documents.length, links: checked };
  const entries = productionAllowlist(read, path => safeFile(root, path).isFile() && available(path));
  const sources = new Map(entries.map(entry => [entry.path, entry.source]));
  if (entries.some(entry => releaseFiles.has(entry.path))) checkReleaseChangelogs(read);
  checkProductionReferences(path => read(sources.get(path) ?? path), entries, { allowReadmeDevelopmentLink: true });
  const summary = { ok: true, documents: documents.length, links: checked, productionFiles: entries.length };
  if (productionRoot !== undefined) {
    checkProductionTree(resolve(productionRoot), entries, root);
    summary.productionTreeChecked = true;
  }
  return summary;
}

export function checkProductionTree(root, entries, sourceRootOrReader) {
  const readSource = typeof sourceRootOrReader === "function" ? sourceRootOrReader : path => readFileSync(join(sourceRootOrReader, path));
  if (!lstatSync(root).isDirectory()) fail("Production root must be a directory, not a link.");
  const missing = new Set(entries.map(entry => entry.path));
  const directories = new Set();
  for (const path of missing) {
    for (let dir = posix.dirname(path); dir !== "."; dir = posix.dirname(dir)) directories.add(dir);
  }
  function visit(dir) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = posix.join(dir, entry.name);
      if (entry.isDirectory() && directories.has(path)) visit(path);
      else if (!entry.isFile() || !missing.delete(path)) fail(`Unexpected production entry: ${path}.`);
    }
  }
  visit("");
  if (missing.size) fail(`Missing production files: ${[...missing].join(", ")}.`);
  checkProductionReferences(path => readFileSync(join(root, path), "utf8"), entries);
  for (const { path, source } of entries.filter(entry => releaseFiles.has(entry.path))) {
    if (!readFileSync(join(root, path)).equals(readSource(source))) {
      fail(`Production ${path} differs from ${source}.`);
    }
  }
}

export function productionAllowlist(read, exists) {
  const entries = JSON.parse(read("scripts/production-files.json"));
  if (!Array.isArray(entries) || !entries.length) fail("Production allowlist must be a nonempty array.");
  const outputs = new Set();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) || Object.keys(entry).sort().join(",") !== "path,source,transform") fail("Invalid production allowlist entry.");
    const { path, source, transform } = entry;
    for (const value of [path, source]) {
      if (typeof value !== "string" || /[\\:\x00-\x1f]/.test(value) ||
        value.split("/").some(part => !part || /[. ]$/.test(part) || part.toLowerCase() === ".git")) fail("Invalid production path.");
    }
    if (outputs.has(path)) fail("Duplicate production path."); outputs.add(path);
    if (transform !== (["README.md", "README.zh-cn.md"].includes(path) ? "readme" : "copy")) fail("Unknown production transform.");
    const expectedSource = path === ".gitignore" ? "scripts/production.gitignore" : releaseFiles.get(path) ?? path;
    if (source !== expectedSource) fail("Unexpected production source mapping.");
    if (!exists(source)) fail(`Missing production source: ${source}.`);
  }
  if (JSON.stringify([...outputs].sort()) !== JSON.stringify(documentedFiles(read("docs/versioning.md")))) fail("Production allowlist differs from docs/versioning.md.");
  return entries;
}

export function checkProductionReferences(read, entries, { allowReadmeDevelopmentLink = false } = {}) {
  const readDocument = documentReader(read);
  const outputs = new Set(entries.map(entry => entry.path));
  const inPackage = path => path === "." || path === "./" || outputs.has(path) || [...outputs].some(file => file.startsWith(path.replace(/\/$/, "") + "/"));
  for (const { path: source, transform } of entries) {
    const targets = /\.(?:md|html)$/i.test(source) ? documentTargets(source, readDocument(source)) : [];
    for (const { path, fragment } of targets) {
      if (allowReadmeDevelopmentLink && transform === "readme" && path === "docs/versioning.md") continue;
      if (!inPackage(path)) fail(`Production link requires a development file: ${source} -> ${path}.`);
      if (fragment && /\.(?:md|html)$/i.test(path) && !readDocument(path).anchors.has(fragment)) fail(`Missing production link anchor: ${source} -> ${path}#${fragment}.`);
    }
    if (/\.md$/.test(source)) {
      const text = read(source);
      const commandRoot = source.startsWith("skills/affinity-mcp/") && text.includes("Run from the Skill directory") ? "skills/affinity-mcp" : ".";
      for (const match of text.matchAll(/\bnode\s+([\w./-]+\.mjs)\b/g)) if (!outputs.has(posix.join(commandRoot, match[1]))) fail(`Production command is not packaged: ${source} -> ${match[1]}.`);
    }
    if (/\.mjs$/.test(source)) {
      for (const match of read(source).matchAll(/\b(?:from\s*|import\s*\(\s*|import\s*)["']([^"']+)["']/g)) {
        if (match[1].startsWith("node:")) continue;
        const dependency = match[1].startsWith(".") ? posix.normalize(posix.join(posix.dirname(source), match[1])) : match[1];
        if (!outputs.has(dependency)) fail(`Production import is not packaged: ${source} -> ${dependency}.`);
      }
    }
    if (/\.json$/.test(source)) {
      const dirKeys = new Set(["path", "source", "cwd", "skills"]);
      const fileKeys = new Set(["logo", "logoDark", "composerIcon"]);
      const hostConfig = source === ".mcp.json"
        ? { variable: "${CLAUDE_PLUGIN_ROOT}", pathKeys: new Set(["args", "command", "cwd"]) }
        : source === "mcp_config.json"
          ? { variable: "${PLUGIN_ROOT}", pathKeys: new Set(["args", "cwd"]) }
          : null;
      const allowedHostVariable = (key, pathKeys) => {
        if (!hostConfig || pathKeys[0] !== "mcpServers" || pathKeys.length < 3) return null;
        if (pathKeys.length === 3 && hostConfig.pathKeys.has(key)) return hostConfig.variable;
        if (pathKeys.length === 4 && pathKeys[2] === "env") return hostConfig.variable;
        return null;
      };
      const stripAllowedHostVariable = (value, variable) => {
        if (!variable) return value;
        return value.replaceAll(variable, "");
      };
      const expandManifestPath = (key, value, pathKeys) => {
        const variable = allowedHostVariable(key, pathKeys);
        let expanded = value;
        if (variable) {
          if (expanded === variable) expanded = ".";
          else if (expanded.startsWith(`${variable}/`)) expanded = expanded.slice(variable.length + 1);
          else if (expanded.includes(variable)) fail(`Unsupported host variable path form in ${source} (${key}).`);
          if (expanded.includes(variable)) fail(`Unsupported host variable path form in ${source} (${key}).`);
        }
        if (expanded.includes("\\") || expanded.split("/").includes("..")) {
          fail(`Unsupported manifest path traversal in ${source} (${pathKeys.join(".") || key}).`);
        }
        return posix.normalize(expanded);
      };
      const visit = (value, key = "", pathKeys = []) => {
        if (pathKeys[0] === "mcpServers" && pathKeys.length === 3 && (key === "url" || key === "serverUrl")) {
          fail(`Remote MCP server URI is not packaged: ${source} (${pathKeys.join(".")}).`);
        }
        if (pathKeys[0] === "mcpServers" && pathKeys.length === 3 && key === "env" && (!value || typeof value !== "object" || Array.isArray(value))) {
          fail(`Invalid MCP environment object in ${source} (${pathKeys.join(".")}).`);
        }
        const isEnvEntry = pathKeys.length === 4 && pathKeys[0] === "mcpServers" && pathKeys[2] === "env";
        if (isEnvEntry && typeof value !== "string") {
          fail(`Invalid MCP environment value in ${source} (${pathKeys.join(".")}).`);
        }
        if (Array.isArray(value)) { value.forEach(item => visit(item, key, pathKeys)); return; }
        if (value && typeof value === "object") { Object.entries(value).forEach(([k, v]) => visit(v, k, [...pathKeys, k])); return; }
        if (typeof value !== "string") return;
        const variable = allowedHostVariable(key, pathKeys);
        if (/\$\{[^}]*\}/.test(stripAllowedHostVariable(value, variable))) {
          fail(`Unsupported host variable in ${source} (${pathKeys.join(".") || key}).`);
        }
        if (isEnvEntry) return;
        const isLauncherPathKey = pathKeys[0] === "mcpServers" && pathKeys.length === 3 && ["args", "command", "cwd"].includes(key);
        if (/^(?:https?:|mailto:)/i.test(value)) {
          if (isLauncherPathKey) fail(`Remote launcher URI is not packaged: ${source} (${pathKeys.join(".")}).`);
          if (fileKeys.has(key)) fail(`External asset URI is not packaged: ${source} (${pathKeys.join(".") || key}).`);
          return;
        }
        if (source === ".agents/plugins/marketplace.json" && key === "source" && value === "local") return;
        const isFileCommand = ["args", "command"].includes(key) && /[/.]|\$\{/.test(value);
        if (dirKeys.has(key) || fileKeys.has(key) || isFileCommand) {
          const path = expandManifestPath(key, value, pathKeys);
          const ok = fileKeys.has(key) || isFileCommand ? outputs.has(path) : inPackage(path);
          if (!ok) fail(`Production manifest reference is not packaged: ${source} -> ${path}.`);
        }
      };
      const parsed = JSON.parse(read(source));
      visit(parsed);
      if (source === "mcp_config.json") {
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !parsed.mcpServers || typeof parsed.mcpServers !== "object" || Array.isArray(parsed.mcpServers)) {
          fail(`Invalid Antigravity MCP config in ${source}.`);
        }
        const serverEntries = Object.entries(parsed.mcpServers);
        if (serverEntries.length === 0) {
          fail(`Antigravity MCP config must declare at least one server in ${source}.`);
        }
        for (const [serverName, server] of serverEntries) {
          if (!server || typeof server !== "object" || Array.isArray(server)) {
            fail(`Invalid Antigravity MCP server config in ${source} (mcpServers.${serverName}).`);
          }
          if (typeof server.command !== "string" || !server.command.trim()) {
            fail(`Antigravity launcher must specify a command: ${source} (mcpServers.${serverName}.command).`);
          }
          if (!Array.isArray(server.args) || server.args.length !== 1 || typeof server.args[0] !== "string") {
            fail(`Antigravity launcher must specify one string script argument: ${source} (mcpServers.${serverName}.args).`);
          }
          const hasCwd = server.cwd !== undefined;
          if (hasCwd) {
            if (typeof server.cwd !== "string" || (server.cwd !== "${PLUGIN_ROOT}" && !server.cwd.startsWith("${PLUGIN_ROOT}/"))) {
              fail(`Antigravity launcher cwd must locate the plugin root via \${PLUGIN_ROOT}: ${source} (mcpServers.${serverName}.cwd).`);
            }
            const expandedCwd = expandManifestPath("cwd", server.cwd, ["mcpServers", serverName, "cwd"]);
            if (expandedCwd !== "." && expandedCwd !== "./") {
              fail(`Antigravity launcher cwd must point to the plugin root: ${source} (mcpServers.${serverName}.cwd).`);
            }
          } else if (!server.args[0].startsWith("${PLUGIN_ROOT}/")) {
            fail(`Antigravity launcher path requires \${PLUGIN_ROOT} when cwd is omitted: ${source} (mcpServers.${serverName}.args).`);
          }
          const expandedArg = expandManifestPath("args", server.args[0], ["mcpServers", serverName, "args"]);
          if (!outputs.has(expandedArg)) {
            fail(`Production manifest reference is not packaged: ${source} -> ${expandedArg}.`);
          }
        }
      }
    }
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { root: { type: "string" }, "production-root": { type: "string" } }, strict: true, allowPositionals: false });
    console.log(JSON.stringify(checkLinks(values.root ?? process.cwd(), { productionRoot: values["production-root"] })));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
