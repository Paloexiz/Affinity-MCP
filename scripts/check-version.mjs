import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

class VersionCheckError extends Error {}
const fail = message => { throw new VersionCheckError(message); };
const defaultRoot = fileURLToPath(new URL("../", import.meta.url));
const proxyPath = "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs";
const legacyProxyPath = "scripts/affinity-mcp-proxy.mjs";
const antigravityManifestPath = ".antigravity-plugin/plugin.json";
const fixedManifestPaths = [
  ".codex-plugin/plugin.json",
  ".claude-plugin/plugin.json",
  ".claude-plugin/marketplace.json",
];

// This repository deliberately accepts a smaller set than all legal SemVer.
export function parseVersion(value, channel) {
  if (!["development", "stable"].includes(channel)) fail("Specify channel: development or stable.");
  const match = typeof value === "string" && value.length <= 64 && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-dev\.([1-9]\d*))?$/.exec(value);
  if (!match || (channel === "development") !== Boolean(match[4])) fail(`Invalid ${channel} version.`);
  return { value, core: match.slice(1, 4).map(BigInt), sequence: match[4] ? BigInt(match[4]) : null };
}

function compareCore(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  return 0;
}

function isNextCore(candidate, baseline) {
  const [major, minor, patch] = baseline;
  return [[major, minor, patch + 1n], [major, minor + 1n, 0n], [major + 1n, 0n, 0n]]
    .some(core => compareCore(candidate, core) === 0);
}

export function checkIncrement(version, previous, stable, channel) {
  const current = parseVersion(version, channel);
  if (channel === "stable") {
    const before = parseVersion(previous, "stable");
    if (!isNextCore(current.core, before.core)) fail("Stable version must be the next patch, minor or major target.");
    return;
  }
  const production = parseVersion(stable, "stable");
  const before = parseVersion(previous, previous?.includes("-dev.") ? "development" : "stable");
  if (!isNextCore(current.core, production.core)) fail("Development target must be the next patch, minor or major after the stable baseline.");
  if (before.sequence === null) {
    if (compareCore(before.core, production.core) > 0 || current.sequence !== 1n) fail("Migration from a stable declaration requires a confirmed production baseline and dev.1.");
  } else if (compareCore(current.core, before.core) === 0) {
    if (current.sequence !== before.sequence + 1n) fail("Development sequence must increase by exactly one for a new batch.");
  } else if (compareCore(current.core, before.core) < 0 || current.sequence !== 1n) {
    fail("A newer development target must restart at dev.1; target rollback is not allowed.");
  }
}

function readText(root, path) {
  try { return readFileSync(join(root, path), "utf8"); }
  catch { fail(`Cannot read required file: ${path}.`); }
}

function readJson(read, path) {
  try { return JSON.parse(read(path)); }
  catch (error) {
    if (error instanceof VersionCheckError) throw error;
    fail(`Invalid JSON: ${path}.`);
  }
}

function singleMatch(text, pattern, label) {
  const matches = [...text.matchAll(pattern)];
  if (matches.length !== 1) fail(`Expected one version declaration: ${label}.`);
  return matches[0];
}

const matchOne = (text, pattern, label) => singleMatch(text, pattern, label)[1];
const proxyFields = [
  ["proxy clientInfo", /clientInfo:\s*\{[^{}]*?\bversion:\s*"([^"]+)"/dg],
  ["proxy serverInfo", /serverInfo:\s*\{[^{}]*?\bversion:\s*"([^"]+)"/dg],
];
const docFields = [
  ["docs/README.md", "docs entry", /当前仓库清单为插件 `([^`]+)`/dg],
  ["docs/architecture.md", "architecture", /插件标识 `([^`]+)`/dg],
  ["docs/sdk/README.md", "SDK plugin identity", /\| 仓库插件版本 \| `([^`]+)`/dg],
  ["docs/sdk/README.md", "SDK proxy identity", /\| 代理报告版本 \| `([^`]+)`/dg],
];

export function packageDeclarations(read, selectedProxyPath = proxyPath, { requireAntigravity = true } = {}) {
  const codex = readJson(read, ".codex-plugin/plugin.json");
  const claude = readJson(read, ".claude-plugin/plugin.json");
  const market = readJson(read, ".claude-plugin/marketplace.json");
  const antigravity = requireAntigravity ? readJson(read, antigravityManifestPath) : null;
  if (codex?.name !== "affinity-mcp" || claude?.name !== codex.name || market?.plugins?.length !== 1 || market.plugins[0]?.name !== codex.name || (requireAntigravity && antigravity?.name !== codex.name)) {
    fail(`Cannot identify the affinity-mcp package in all ${requireAntigravity ? "four" : "three"} manifests.`);
  }
  const proxy = read(selectedProxyPath);
  const declarations = [
    ["Codex manifest", codex.version],
    ["Claude Code manifest", claude.version],
    ["marketplace entry", market.plugins[0].version],
    ...(requireAntigravity ? [["Antigravity manifest", antigravity.version]] : []),
    ...proxyFields.map(([label, pattern]) => [label, matchOne(proxy, pattern, label)]),
  ];
  return declarations;
}

export function documentationDeclarations(read) {
  return docFields.map(([path, label, pattern]) => [label, matchOne(read(path), pattern, label)]);
}

export function planVersionUpdate(read, version, stableVersion) {
  const channel = version?.includes("-dev.") ? "development" : "stable";
  const target = parseVersion(version, channel);
  const declarations = [...packageDeclarations(read), ...documentationDeclarations(read)];
  const current = declarations[0][1];
  consistentVersion(declarations, typeof current === "string" && current.includes("-dev.") ? "development" : "stable");
  const changes = new Map();
  if (version === current) {
    const stable = parseVersion(stableVersion, "stable");
    if (version !== stableVersion && !isNextCore(target.core, stable.core)) fail("Current version is inconsistent with the stable baseline.");
    return changes;
  }
  if (channel === "stable" && current.split("-dev.")[0] !== version) fail("Promote a development candidate to its own stable core.");
  checkIncrement(version, channel === "stable" ? stableVersion : current, stableVersion, channel);
  const fields = [
    ...[...fixedManifestPaths, antigravityManifestPath].map(path => [path, path, /"version"\s*:\s*"([^"]+)"/dg]),
    ...proxyFields.map(field => [proxyPath, ...field]),
    ...docFields,
  ];
  for (const [path, label, pattern] of fields) {
    const source = changes.get(path) ?? read(path);
    const match = singleMatch(source, pattern, label);
    if (match[1] !== current) fail(`Unexpected version at ${label}.`);
    const [start, end] = match.indices[1];
    changes.set(path, source.slice(0, start) + version + source.slice(end));
  }
  const updated = path => changes.get(path) ?? read(path);
  consistentVersion([["target", version], ...packageDeclarations(updated), ...documentationDeclarations(updated)], channel);
  return changes;
}

function consistentVersion(declarations, channel) {
  const version = declarations[0][1];
  parseVersion(version, channel);
  for (const [label, value] of declarations) if (value !== version) fail(`Version mismatch: ${label}.`);
  return version;
}

function git(root, args) {
  try { return execFileSync("git", ["--no-replace-objects", "--no-lazy-fetch", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" }).trimEnd(); }
  catch { fail("Cannot verify the requested Git baseline locally; confirm the commit and available objects. No fetch was attempted."); }
}

export function baseline(root, ref, channel) {
  const commit = git(root, ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`]);
  if (!/^[0-9a-f]{40,64}$/.test(commit)) fail("Git baseline did not resolve to a commit.");
  const entries = new Map();
  for (const record of git(root, ["ls-tree", "-z", commit, "--", ...fixedManifestPaths, legacyProxyPath, proxyPath, antigravityManifestPath]).split("\0").filter(Boolean)) {
    const match = /^([0-7]{6}) (\S+) [0-9a-f]{40,64}\t(.+)$/.exec(record);
    if (!match) fail(`Unexpected Git baseline entry: ${record}`);
    const [, mode, type, entryPath] = match;
    if (type !== "blob" || (mode !== "100644" && mode !== "100755")) {
      fail(`Invalid Git baseline entry: ${entryPath}.`);
    }
    entries.set(entryPath, true);
  }
  const paths = [legacyProxyPath, proxyPath].filter(entryPath => entries.has(entryPath));
  if (paths.length !== 1) fail("Git baseline must contain exactly one supported proxy path.");
  const requireAntigravity = entries.has(antigravityManifestPath);
  const declarations = packageDeclarations(path => git(root, ["show", `${commit}:${path}`]), paths[0], { requireAntigravity });
  const version = declarations[0][1];
  return { commit, version: consistentVersion(declarations, channel ?? (typeof version === "string" && version.includes("-dev.") ? "development" : "stable")) };
}

export function checkBilingualChangelogs(englishText, chineseText) {
  const englishLabels = {
    "## 未发布": "## Unreleased", "## [Unreleased]": "## Unreleased", "## 日期待核实": "## Date unverified",
    "#### 新增": "#### Added", "#### 变更": "#### Changed", "#### 修复": "#### Fixed",
    "#### 废弃": "#### Deprecated", "#### 移除": "#### Removed", "#### 安全": "#### Security",
    "无用户可见变更。": "No user-visible changes.",
  };
  const structure = (text, noChanges) => text.split(/\r?\n/).map(line => line.trimEnd())
    .filter(line => /^#{2,4} |^- /.test(line) || line === noChanges)
    .map(line => line.startsWith("- ") ? "-" : englishLabels[line] ?? line);
  const english = structure(englishText, "No user-visible changes.");
  const chinese = structure(chineseText, "无用户可见变更。");
  if (JSON.stringify(english) !== JSON.stringify(chinese)) {
    fail("Bilingual CHANGELOG dates, versions, categories, entry counts and no-change markers must match.");
  }
}

export function checkSnapshot(read, exists, { channel } = {}) {
  const declarations = packageDeclarations(read);
  if (channel === "development" || exists("docs")) declarations.push(...documentationDeclarations(read));
  const changelog = read("CHANGELOG.md");
  const chineseChangelog = exists("CHANGELOG.zh-cn.md") ? read("CHANGELOG.zh-cn.md") : undefined;
  const unreleasedHeading = /^## (?:Unreleased|未发布|\[Unreleased\])[ \t]*\r?$/gm;
  const unreleasedCount = [...changelog.matchAll(unreleasedHeading)].length;
  if (unreleasedCount > 1) fail("CHANGELOG permits at most one Unreleased section.");
  const unreleased = unreleasedCount ? changelog.split(unreleasedHeading)[1].split(/^##(?:\s|$)/m)[0] : "";
  const version = consistentVersion(declarations, channel);
  const pending = [...unreleased.matchAll(/^### ([^\s]+)[ \t]*\r?$/gm)];
  if (channel === "development" && pending.length) {
    consistentVersion([...declarations, ["CHANGELOG candidate", matchOne(unreleased, /^### ([^\s]+)[ \t]*\r?$/gm, "CHANGELOG candidate")]], channel);
  }
  if (channel === "stable") {
    const hasLegacyCandidate = [changelog, chineseChangelog ?? ""].some(text => /^当前开发候选：/m.test(text));
    if (hasLegacyCandidate || /^### \S+-dev\.\d+[ \t]*\r?$/m.test(unreleased)) {
      fail("Stable CHANGELOG must not retain a current development candidate declaration.");
    }
  }
  const entries = [];
  let groupDate;
  for (const line of changelog.split(/\r?\n/)) {
    if (/^##(?:\s|$)/.test(line)) {
      groupDate = /^## (\d{4}-\d{2}-\d{2})[ \t]*$/.exec(line)?.[1];
      const legacy = /^## \[([^\]]+)\] - (\d{4}-\d{2}-\d{2})[ \t]*$/.exec(line);
      if (legacy?.[1] === version) entries.push([version, legacy[2]]);
    } else if (/^### ([^\s]+)[ \t]*$/.exec(line)?.[1] === version) entries.push([version, groupDate]);
  }
  if (channel === "development" && pending.length) {
    if (entries.length !== 1) fail("Development candidate requires exactly one CHANGELOG version entry.");
  } else {
    const date = entries[0]?.[1];
    if (entries.length !== 1 || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
      fail(`${channel === "stable" ? "Stable candidate" : "Delivered development version"} requires exactly one matching CHANGELOG entry with a valid YYYY-MM-DD date.`);
    }
  }
  if (chineseChangelog !== undefined) {
    checkBilingualChangelogs(changelog, chineseChangelog);
  }
  return { mode: "static", channel, version };
}

export function checkRepository(root, { channel, from, stable } = {}) {
  for (const ref of [from, stable]) if (ref !== undefined && (typeof ref !== "string" || !ref.trim())) fail("Git baseline must be a nonempty commit reference.");
  const result = checkSnapshot(path => readText(root, path), path => existsSync(join(root, path)), { channel });
  if ((stable && !from) || (from && channel === "development" && !stable) || (stable && channel === "stable")) {
    fail("Increment checks require --from; development also requires --stable. Stable checks use --from only.");
  }
  result.mode = from ? "increment" : "static";
  if (from) {
    const previous = baseline(root, from, channel === "stable" ? "stable" : undefined);
    const production = stable ? baseline(root, stable, "stable") : undefined;
    checkIncrement(result.version, previous.version, production?.version, channel);
    result.baselines = { from: previous, ...(production ? { stable: production } : {}) };
  }
  return result;
}

if (import.meta.main) {
  try {
    let values;
    try {
      ({ values } = parseArgs({ options: { channel: { type: "string" }, from: { type: "string" }, stable: { type: "string" }, root: { type: "string" } }, strict: true, allowPositionals: false }));
    } catch { fail("Usage: check-version.mjs --channel development|stable [--root directory] [--from commit] [--stable commit]"); }
    console.log(JSON.stringify(checkRepository(values.root ?? defaultRoot, values), null, 2));
  } catch (error) {
    console.error(error instanceof VersionCheckError ? error.message : "Version check failed; inspect the repository inputs.");
    process.exitCode = 1;
  }
}
