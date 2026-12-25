import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Lexer, marked, Parser, TextRenderer } from "./vendor/marked/marked.mjs";
import { isHtmlCommentBlock, scanMarkdownHtml } from "./html-tags.mjs";

class VersionCheckError extends Error {}
const fail = message => { throw new VersionCheckError(message); };
const defaultRoot = fileURLToPath(new URL("../", import.meta.url));
const proxyPath = "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs";
const legacyProxyPath = "scripts/affinity-mcp-proxy.mjs";
const antigravityManifestPath = ".antigravity-plugin/plugin.json";
const marketplacePath = ".claude-plugin/marketplace.json";
const pluginManifestPaths = [
  ".codex-plugin/plugin.json",
  ".claude-plugin/plugin.json",
  antigravityManifestPath,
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
  const market = readJson(read, marketplacePath);
  const antigravity = requireAntigravity ? readJson(read, antigravityManifestPath) : null;
  if (codex?.name !== "affinity-mcp" || claude?.name !== codex.name || !Array.isArray(market?.plugins) || market.plugins.length !== 1 || market.plugins[0]?.name !== codex.name || (requireAntigravity && antigravity?.name !== codex.name)) {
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

function updateMarketplaceEntry(source, version) {
  // packageDeclarations validated the JSON and the single plugin. Locate its value without reformatting the file.
  const tokens = [...source.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]:]|[^\s,{}\[\]:"]+/g)];
  function memberValue(object, key) {
    let depth = 0;
    let value;
    for (let i = object + 1; i < tokens.length; i++) {
      const token = tokens[i][0];
      if (depth === 0 && token === "}") break;
      if (token === "{" || token === "[") depth++;
      else if (token === "}" || token === "]") depth--;
      else if (depth === 0 && token.startsWith('"') && tokens[i + 1]?.[0] === ":" && JSON.parse(token) === key) {
        if (value !== undefined) fail(`Ambiguous marketplace field: ${key}.`);
        value = i + 2;
      }
    }
    if (value === undefined) fail(`Missing marketplace field: ${key}.`);
    return value;
  }
  const plugins = memberValue(0, "plugins");
  const plugin = plugins + 1; // First and only object in the plugins array.
  memberValue(plugin, "name"); // Reject duplicate identity keys masked by JSON.parse.
  const value = tokens[memberValue(plugin, "version")];
  return source.slice(0, value.index) + JSON.stringify(version) + source.slice(value.index + value[0].length);
}

export function planVersionUpdate(read, version, stableVersion, withdrawal) {
  const channel = version?.includes("-dev.") ? "development" : "stable";
  const target = parseVersion(version, channel);
  const declarations = [...packageDeclarations(read), ...documentationDeclarations(read)];
  const current = declarations[0][1];
  consistentVersion(declarations, typeof current === "string" && current.includes("-dev.") ? "development" : "stable");
  const marketplace = updateMarketplaceEntry(read(marketplacePath), version);
  const changes = new Map();
  if (withdrawal) {
    const core = target.core.join(".");
    if (channel !== "development" || withdrawal.version.split("-dev.")[0] !== core || (current !== core && current !== version)) {
      fail("Withdrawal requires a stable candidate and its own pre-promotion development baseline.");
    }
    checkIncrement(version, withdrawal.version, stableVersion, channel);
    if (current === version) return changes;
  } else if (version === current) {
    const stable = parseVersion(stableVersion, "stable");
    if (version !== stableVersion && !isNextCore(target.core, stable.core)) fail("Current version is inconsistent with the stable baseline.");
    return changes;
  } else {
    if (channel === "stable" && current.split("-dev.")[0] !== version) fail("Promote a development candidate to its own stable core.");
    checkIncrement(version, channel === "stable" ? stableVersion : current, stableVersion, channel);
  }
  const fields = [
    ...pluginManifestPaths.map(path => [path, path, /"version"\s*:\s*"([^"]+)"/dg]),
    ...proxyFields.map(field => [proxyPath, ...field]),
    ...docFields,
  ];
  changes.set(marketplacePath, marketplace);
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
  for (const record of git(root, ["ls-tree", "-z", commit, "--", ...pluginManifestPaths, marketplacePath, legacyProxyPath, proxyPath]).split("\0").filter(Boolean)) {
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

export function withdrawalBaseline(root, ref, version) {
  if (typeof ref !== "string" || !ref.trim()) fail("Specify the confirmed pre-promotion development commit.");
  const target = parseVersion(version, "development");
  const core = target.core.join(".");
  const previous = baseline(root, ref, "development");
  const parents = git(root, ["rev-list", "--first-parent", "HEAD"]).split("\n");
  if (!parents.includes(previous.commit)) fail("Withdrawal baseline must belong to the candidate's first-parent history.");
  const manifest = ".codex-plugin/plugin.json";
  // A date-only revision can sit between promotion and withdrawal.
  const revisions = git(root, ["log", "--first-parent", "--format=%H", `${previous.commit}..HEAD`, "--", manifest]);
  for (const sha of revisions.split("\n").filter(Boolean)) {
    const observed = readJson(path => git(root, ["show", `${sha}:${path}`]), manifest).version;
    if (observed !== previous.version && observed !== core) fail("Withdrawal baseline is not the latest pre-promotion development version.");
  }
  const tag = `refs/tags/v${core}`;
  const main = "refs/remotes/origin/main";
  const refs = git(root, ["for-each-ref", "--format=%(refname)", tag, main]).split("\n");
  if (refs.includes(tag) || (refs.includes(main) && compareCore(parseVersion(baseline(root, main, "stable").version, "stable").core, target.core) >= 0)) {
    fail("Cannot withdraw a candidate with a release tag or a published production version.");
  }
  return previous;
}

function createHeadingTextRenderer() {
  const renderer = new TextRenderer();
  renderer.html = () => ""; // Inline tags and comments do not contribute to the visible version.
  // Marked already decodes numeric references. Decode named punctuation/space used in
  // version headings only in ordinary text; code spans and escaped ampersands stay literal.
  renderer.text = ({ text }) => text
    .replaceAll("&period;", ".")
    .replace(/&(?:lbrack|lsqb);/g, "[")
    .replace(/&(?:rbrack|rsqb);/g, "]")
    .replace(/&(?:nbsp|NonBreakingSpace|Tab|NewLine|emsp(?:13|14)?|ensp|hairsp|MediumSpace|numsp|puncsp|ThickSpace|thinsp|ThinSpace|VeryThinSpace);/g, " ");
  return renderer;
}

function parseChangelogHeading(token, renderer) {
  const title = Parser.parseInline(token.tokens, { renderer }).trim();
  const bareDate = /^\d{4}-\d{2}-\d{2}$/.test(title);
  // A linked version or date contributes its visible label; historical unlinked versions retain brackets.
  const metadata = title.replace(/^\[\s*([^\]]+?)\s*\](?=\s*-|$)/, "$1")
    .replace(/(-\s*)\[\s*(\d{4}-\d{2}-\d{2})\s*\]$/, "$1$2");
  const release = /^(v?)(\d+\.\d+\.\d+(?:-dev\.\d+)?)(?:\s*-\s*(\d{4}-\d{2}-\d{2}))?$/i.exec(metadata);
  return { title, bareDate, release, version: release?.[2], legacyDate: release?.[3] };
}

export function checkBilingualChangelogs(englishText, chineseText) {
  const englishGroupLabels = {
    "## 未发布": "## Unreleased", "## [未发布]": "## Unreleased",
    "## [Unreleased]": "## Unreleased", "## 日期待核实": "## Date unverified",
  };
  const categoryLabels = {
    "新增": "Added", "变更": "Changed", "修复": "Fixed",
    "废弃": "Deprecated", "移除": "Removed", "安全": "Security",
  };
  const renderer = createHeadingTextRenderer();
  function structure(text, noChanges) {
    const labels = [];
    let inLegacyVersion = false;
    for (const token of Lexer.lex(text)) {
      if (token.type === "heading" && token.depth >= 1 && token.depth <= 4) {
        if (token.depth === 1) {
          inLegacyVersion = false;
          continue;
        }
        if (token.depth === 2) {
          const { version, legacyDate } = parseChangelogHeading(token, renderer);
          inLegacyVersion = Boolean(version && legacyDate);
        }
        const prefix = "#".repeat(token.depth);
        const rawLabel = `${prefix} ${token.text}`;
        if (token.depth === 2) {
          labels.push(englishGroupLabels[rawLabel] ?? rawLabel);
        } else if (token.depth === 4 || (token.depth === 3 && inLegacyVersion)) {
          const category = categoryLabels[token.text];
          labels.push(category ? `${prefix} ${category}` : rawLabel);
        } else {
          labels.push(rawLabel);
        }
      } else if (token.type === "list") {
        labels.push(...token.items.map(() => "-"));
      } else if (token.type === "paragraph" && token.text.trimEnd() === noChanges) {
        labels.push("No user-visible changes.");
      }
    }
    return labels;
  }
  const english = structure(englishText, "No user-visible changes.");
  const chinese = structure(chineseText, "无用户可见变更。");
  if (JSON.stringify(english) !== JSON.stringify(chinese)) {
    fail("Bilingual CHANGELOG dates, versions, categories, entry counts and no-change markers must match.");
  }
}

export function changelogVersionEntries(blocks, channel, { currentVersion, expectedPending } = {}) {
  const topLevel = new Set(blocks);
  const entries = [];
  const renderer = createHeadingTextRenderer();
  let date;
  let pending = false;
  let seenPending = false;
  let seenGroup = false;
  let unknownDate = false;
  let hasHtml = false;
  marked.walkTokens(blocks, token => {
    // A historical empty Unreleased group may contain whitespace, definitions or comments.
    if (pending && !entries.at(-1)?.pending && topLevel.has(token) &&
        !["heading", "space", "def"].includes(token.type) &&
        !(token.type === "html" && isHtmlCommentBlock(token.raw))) {
      fail("Unreleased content requires a version heading.");
    }
    if (token.type === "html") {
      hasHtml = true;
      return;
    }
    if (token.type !== "heading") return;
    // A version/date retains its meaning if an author indents it or chooses the wrong heading level.
    const { title, bareDate, release, version, legacyDate } = parseChangelogHeading(token, renderer);
    const pendingTitle = ["Unreleased", "[Unreleased]", "未发布", "[未发布]"].includes(title);
    const unknownDateTitle = ["Date unverified", "日期待核实"].includes(title);
    if ((pendingTitle || unknownDateTitle || bareDate) && (!topLevel.has(token) || token.depth !== 2)) {
      fail("A CHANGELOG date or Unreleased heading must be a top-level date group.");
    }
    if (topLevel.has(token) && token.depth === 2) {
      if (channel === "development" && bareDate && token.raw.trimEnd() !== `## ${title}`) {
        fail("Use a top-level ## YYYY-MM-DD heading with a valid YYYY-MM-DD date for a development group.");
      }
      if (channel === "development" && pendingTitle && token.raw.trimEnd() !== `## ${expectedPending ?? title}`) {
        fail(`Use a top-level ## ${expectedPending ?? title} heading for a development candidate.`);
      }
      date = bareDate ? title : undefined;
      pending = pendingTitle;
      unknownDate = unknownDateTitle;
      if (pending && seenPending) fail("CHANGELOG permits at most one Unreleased section.");
      if (pending && seenGroup) fail("The unreleased group must come first.");
      if (pending) seenPending = true;
      seenGroup = true;
    }
    if (!topLevel.has(token)) fail("A CHANGELOG heading cannot be nested in another block.");
    if (release?.[1]) fail("Use a CHANGELOG version heading without a v prefix.");
    if (!version) {
      if (channel === "stable" && pending && token.depth > 2 && !entries.at(-1)?.pending) {
        fail("Unreleased content requires a version heading.");
      }
      if (channel === "development" && pending && token.depth === 3) fail("Invalid CHANGELOG candidate version.");
      return;
    }
    if (token.depth !== (legacyDate ? 2 : 3)) fail("Invalid CHANGELOG version heading level.");
    // A historical single-log snapshot can carry its current version and date in one heading.
    const legacySingleLog = legacyDate && expectedPending === undefined;
    if (channel === "development" && !legacySingleLog && (pending || version === currentVersion) && token.raw.trimEnd() !== `### ${version}`) {
      fail("Use a top-level ### version heading for a development candidate.");
    }
    if (version.includes("-dev.") && !legacyDate && !date && !pending && !unknownDate) {
      fail("Development version outside a date group. A delivered version requires exactly one matching entry with a valid YYYY-MM-DD date.");
    }
    entries.push({ version, date: legacyDate ?? date, ...(pending && { pending: true }) });
  });
  if (hasHtml) {
    scanMarkdownHtml(blocks, undefined, tag => {
      if (/^h[1-6]$/.test(tag)) fail("Use Markdown headings in CHANGELOG instead of HTML headings.");
    });
  }
  return entries;
}

const validDate = date => Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;

function checkDevelopmentChangelog(history, version, expectedPending) {
  const entries = changelogVersionEntries(Lexer.lex(history), "development", { currentVersion: version, expectedPending });
  const pending = entries.filter(entry => entry.pending);
  if (pending.length > 1) fail("Expected one version declaration for CHANGELOG candidate.");
  if (pending.length && pending[0].version !== version) fail("Version mismatch: CHANGELOG candidate.");
  const matching = entries.filter(entry => entry.version === version);
  if (matching.length !== 1 || (!matching[0].pending && !validDate(matching[0].date))) {
    fail("Development version requires exactly one matching CHANGELOG entry, either pending or with a valid YYYY-MM-DD date.");
  }
  return entries;
}

function checkStableChangelog(history, version, production) {
  const entries = changelogVersionEntries(Lexer.lex(history), "stable");
  if (entries.some(entry => entry.pending && entry.version.includes("-dev."))) {
    fail("Stable CHANGELOG must not retain a current development candidate declaration.");
  }
  const stableEntries = entries.filter(entry => !entry.version.includes("-dev."));
  const matching = stableEntries.filter(entry => entry.version === version);
  if (matching.length !== 1 || !validDate(matching[0].date)) {
    fail("Stable candidate requires exactly one matching CHANGELOG entry with a valid YYYY-MM-DD date.");
  }
  if (stableEntries[0].version !== version) fail("First stable CHANGELOG entry must match the plugin version.");
  const currentCore = parseVersion(version, "stable").core;
  // Older published trees include dated dev history. Its core must not exceed the published version.
  const compared = production ? entries : stableEntries;
  if (compared.some(entry => compareCore(parseVersion(entry.version, entry.version.includes("-dev.") ? "development" : "stable").core, currentCore) > 0)) {
    fail("Stable CHANGELOG contains a version newer than the plugin version.");
  }
  return entries;
}

function hasLegacyCandidate(history) {
  const declaration = /^当前开发候选：/m;
  if (!declaration.test(history)) return false;
  return Lexer.lex(history).some(token =>
    declaration.test(token.raw) && token.type !== "def" && !(token.type === "html" && isHtmlCommentBlock(token.raw)));
}

export function checkSnapshot(read, exists, { channel } = {}) {
  const declarations = packageDeclarations(read);
  const hasDocs = exists("docs");
  if (channel === "development" || hasDocs) declarations.push(...documentationDeclarations(read));
  const changelog = read("CHANGELOG.md");
  const chineseChangelog = exists("CHANGELOG.zh-cn.md") ? read("CHANGELOG.zh-cn.md") : undefined;
  const version = consistentVersion(declarations, channel);
  if (channel === "stable" && [changelog, chineseChangelog ?? ""].some(hasLegacyCandidate)) {
    fail("Stable CHANGELOG must not retain a current development candidate declaration.");
  }
  const checkHistory = channel === "stable"
    ? history => checkStableChangelog(history, version, !hasDocs)
    : (history, expectedPending) => checkDevelopmentChangelog(history, version, expectedPending);
  const englishEntries = checkHistory(changelog, chineseChangelog === undefined ? undefined : "Unreleased");
  if (chineseChangelog !== undefined) {
    checkBilingualChangelogs(changelog, chineseChangelog);
    if (JSON.stringify(englishEntries) !== JSON.stringify(checkHistory(chineseChangelog, "未发布"))) {
      fail("Bilingual CHANGELOG version entries must match in date and order.");
    }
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
