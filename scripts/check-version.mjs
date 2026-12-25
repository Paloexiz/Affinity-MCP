import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Lexer, marked, Parser, TextRenderer } from "./vendor/marked/marked.mjs";
import { isHtmlCommentBlock, scanMarkdownHtml } from "./html-tags.mjs";

class VersionCheckError extends Error {}
const fail = message => { throw new VersionCheckError(message); };
const defaultRoot = fileURLToPath(new URL("../", import.meta.url));
export const proxyPath = "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs";
export const marketplacePath = ".claude-plugin/marketplace.json";
export const pluginManifestPaths = [
  ".codex-plugin/plugin.json",
  ".claude-plugin/plugin.json",
  ".antigravity-plugin/plugin.json",
];

const STABLE_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?$/;
const CATEGORY_ORDER = ["Added", "Changed", "Fixed", "Deprecated", "Removed", "Security"];
const CATEGORY_MAP = new Map([
  ["新增", "Added"],
  ["变更", "Changed"],
  ["修复", "Fixed"],
  ["废弃", "Deprecated"],
  ["移除", "Removed"],
  ["安全", "Security"],
]);
const NO_CHANGE_EN = "No user-visible changes.";
const NO_CHANGE_ZH = "无用户可见变更。";
const UNRELEASED_TITLES = new Set(["Unreleased", "[Unreleased]", "未发布", "[未发布]"]);

export function parseVersion(value, channel = "development") {
  if (!["development", "stable"].includes(channel)) fail("Specify channel: development or stable.");
  const pattern = channel === "stable" ? STABLE_RE : SEMVER_RE;
  const match = typeof value === "string" && value.length <= 64 && pattern.exec(value);
  if (!match) fail(`Invalid ${channel} version.`);
  return {
    value,
    core: match.slice(1, 4).map(BigInt),
    prerelease: match[4] ?? null,
  };
}

function compareCore(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  return 0;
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

export function singleMatch(text, pattern, label) {
  const matches = [...text.matchAll(pattern)];
  if (matches.length !== 1) fail(`Expected one version declaration: ${label}.`);
  return matches[0];
}

export function packageDeclarations(read) {
  const codex = readJson(read, ".codex-plugin/plugin.json");
  const claude = readJson(read, ".claude-plugin/plugin.json");
  const market = readJson(read, marketplacePath);
  const antigravity = readJson(read, ".antigravity-plugin/plugin.json");
  if (
    codex?.name !== "affinity-mcp" ||
    claude?.name !== codex.name ||
    !Array.isArray(market?.plugins) ||
    market.plugins.length !== 1 ||
    market.plugins[0]?.name !== codex.name ||
    antigravity?.name !== codex.name
  ) {
    fail("Cannot identify the affinity-mcp package in all four manifests.");
  }
  const proxy = read(proxyPath);
  const proxyVersion = singleMatch(proxy, /\bconst\s+PROXY_VERSION\s*=\s*"([^"]+)"\s*;/dg, "proxy PROXY_VERSION")[1];
  singleMatch(proxy, /clientInfo:\s*\{[^{}]*?\bversion:\s*PROXY_VERSION\b/dg, "proxy clientInfo");
  singleMatch(proxy, /serverInfo:\s*\{[^{}]*?\bversion:\s*PROXY_VERSION\b/dg, "proxy serverInfo");
  return [
    ["Codex manifest", codex.version],
    ["Claude Code manifest", claude.version],
    ["marketplace entry", market.plugins[0].version],
    ["Antigravity manifest", antigravity.version],
    ["proxy PROXY_VERSION", proxyVersion],
  ];
}

function consistentVersion(declarations, channel) {
  const version = declarations[0][1];
  parseVersion(version, channel);
  for (const [label, value] of declarations) {
    if (value !== version) fail(`Version mismatch: ${label}.`);
  }
  return version;
}

const validDate = date => Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;

function createHeadingTextRenderer() {
  const renderer = new TextRenderer();
  renderer.html = () => "";
  renderer.text = ({ text }) => text
    .replaceAll("&period;", ".")
    .replace(/&(?:lbrack|lsqb);/g, "[")
    .replace(/&(?:rbrack|rsqb);/g, "]")
    .replace(/&(?:nbsp|NonBreakingSpace|Tab|NewLine|emsp(?:13|14)?|ensp|hairsp|MediumSpace|numsp|puncsp|ThickSpace|thinsp|ThinSpace|VeryThinSpace);/g, " ");
  return renderer;
}

function parseReleaseHeading(token, renderer) {
  const title = Parser.parseInline(token.tokens, { renderer }).trim();
  const bareDate = /^\d{4}-\d{2}-\d{2}$/.test(title);
  const standardMatch = /^(?:\[\s*)?(v?)(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\s*\])?\s+-\s+(\d{4}-\d{2}-\d{2})$/i.exec(title);
  const versionOnlyMatch = /^(?:\[\s*)?(v?)(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\s*\])?$/i.exec(title);
  return { title, bareDate, standardMatch, versionOnlyMatch };
}

function parseChangelog(text, language) {
  const normalized = text.replace(/\r\n/g, "\n");
  const blocks = Lexer.lex(normalized);
  const topLevel = new Set(blocks);
  const renderer = createHeadingTextRenderer();
  const noChangeMarker = language === "zh" ? NO_CHANGE_ZH : NO_CHANGE_EN;
  const unreleasedLabel = language === "zh" ? "未发布" : "Unreleased";
  const releases = [];
  let unreleased = null;
  let active = null;
  let activeCategory = null;
  let groupDate = null;
  let seenGroup = false;
  let hasHtml = false;
  let offset = 0;

  function finalizeCategory() {
    if (activeCategory && activeCategory.count === 0) {
      fail(`Empty changelog category ${activeCategory.name} for ${active.version ?? "Unreleased"}.`);
    }
    activeCategory = null;
  }

  function finalizeSection() {
    finalizeCategory();
    if (!active) return;
    const hasCategories = active.categories.length > 0;
    if (active.noChange && hasCategories) {
      fail(`Changelog section ${active.version ?? "Unreleased"} cannot mix no-change marker with categories.`);
    }
    if (!active.noChange && !hasCategories) {
      fail(`Empty changelog section for ${active.version ?? "Unreleased"}.`);
    }
    active = null;
  }

  function openCategory(token) {
    finalizeCategory();
    const name = language === "zh" ? CATEGORY_MAP.get(token.text) : token.text;
    if (!name || !CATEGORY_ORDER.includes(name)) fail(`Unknown changelog category: ${token.text}.`);
    const prev = active.categories.at(-1);
    if (prev && CATEGORY_ORDER.indexOf(name) <= CATEGORY_ORDER.indexOf(prev.name)) {
      fail(`Changelog categories must appear in standard order without duplicates: ${name}.`);
    }
    activeCategory = { name, count: 0 };
    active.categories.push(activeCategory);
  }

  marked.walkTokens(blocks, token => {
    if (token.type === "html") {
      hasHtml = true;
      return;
    }
    if (token.type !== "heading") return;
    const { title, bareDate, standardMatch, versionOnlyMatch } = parseReleaseHeading(token, renderer);
    const isUnreleased = UNRELEASED_TITLES.has(title);
    if (!topLevel.has(token)) fail("A CHANGELOG heading cannot be nested in another block.");
    if (standardMatch?.[1] || versionOnlyMatch?.[1]) fail("Use a CHANGELOG version heading without a v prefix.");
    if ((isUnreleased || bareDate) && token.depth !== 2) {
      fail("A CHANGELOG date or Unreleased heading must be a top-level heading.");
    }
  });

  if (hasHtml) {
    scanMarkdownHtml(blocks, undefined, tag => {
      if (/^h[1-6]$/.test(tag)) fail("Use Markdown headings in CHANGELOG instead of HTML headings.");
    });
  }

  for (const token of blocks) {
    offset += token.raw.length;
    if (token.type === "space" || token.type === "def" || (token.type === "html" && isHtmlCommentBlock(token.raw))) continue;
    if (token.type === "heading") {
      if (token.depth === 1) {
        finalizeSection();
        groupDate = null;
        continue;
      }
      const { title, bareDate, standardMatch, versionOnlyMatch } = parseReleaseHeading(token, renderer);
      const isUnreleased = UNRELEASED_TITLES.has(title);

      if (token.depth === 2) {
        finalizeSection();
        groupDate = null;
        if (isUnreleased) {
          if (unreleased) fail("CHANGELOG permits at most one Unreleased section.");
          if (seenGroup) fail("The Unreleased section must come first.");
          if (title !== unreleasedLabel && title !== `[${unreleasedLabel}]`) {
            fail(`Use ## ${unreleasedLabel} for the unreleased section.`);
          }
          unreleased = { kind: "unreleased", categories: [], noChange: false };
          active = unreleased;
          seenGroup = true;
          continue;
        }
        if (bareDate) {
          if (!validDate(title)) fail(`Invalid CHANGELOG date: ${title}.`);
          groupDate = title;
          seenGroup = true;
          continue;
        }
        if (standardMatch) {
          const version = standardMatch[2];
          const date = standardMatch[3];
          if (!validDate(date)) fail(`Invalid CHANGELOG date: ${date}.`);
          parseVersion(version, "stable");
          active = { kind: "release", style: "standard", version, date, bodyStart: offset, endDepth: 2, categories: [], noChange: false };
          releases.push(active);
          seenGroup = true;
          continue;
        }
        fail(`Unexpected CHANGELOG heading: ## ${title}.`);
      }

      if (token.depth === 3) {
        if (groupDate && versionOnlyMatch) {
          finalizeSection();
          const version = versionOnlyMatch[2];
          parseVersion(version, "stable");
          active = { kind: "release", style: "grouped", version, date: groupDate, bodyStart: offset, endDepth: 3, categories: [], noChange: false };
          releases.push(active);
          continue;
        }
        if (active && (active.kind === "unreleased" || active.style === "standard")) {
          openCategory(token);
          continue;
        }
        fail(`Unexpected CHANGELOG heading: ### ${title}.`);
      }

      if (token.depth === 4 && active?.style === "grouped") {
        openCategory(token);
        continue;
      }

      fail(`Unexpected CHANGELOG heading level ${token.depth}.`);
    }

    if (!active) {
      if (!seenGroup && token.type === "paragraph") continue;
      fail("Unexpected content outside a CHANGELOG section.");
    }
    if (token.type === "list" && activeCategory) {
      activeCategory.count += token.items.length;
    } else if (token.type === "paragraph" && token.text.trimEnd() === noChangeMarker && !activeCategory && active.kind === "release") {
      if (active.noChange) fail(`Duplicate no-change marker for ${active.version}.`);
      active.noChange = true;
    } else {
      fail(`Unexpected content in CHANGELOG section ${active.version ?? "Unreleased"}.`);
    }
  }
  finalizeSection();

  // Compute exact raw body slices for release-note extraction.
  const headingOffsets = [];
  let cursor = 0;
  for (const token of blocks) {
    if (token.type === "heading") headingOffsets.push({ depth: token.depth, start: cursor });
    cursor += token.raw.length;
  }
  for (const release of releases) {
    const next = headingOffsets.find(h => h.start >= release.bodyStart && h.depth <= release.endDepth);
    release.body = normalized.slice(release.bodyStart, next ? next.start : normalized.length).trim();
  }

  const seenVersions = new Set();
  for (const release of releases) {
    if (seenVersions.has(release.version)) fail(`Duplicate CHANGELOG version entry: ${release.version}.`);
    seenVersions.add(release.version);
  }
  return { unreleased, releases };
}

function structureOf(parsed) {
  return {
    unreleased: parsed.unreleased ? { categories: parsed.unreleased.categories } : null,
    releases: parsed.releases.map(({ version, date, style, categories, noChange }) => ({
      version, date, style, categories, noChange,
    })),
  };
}

export function extractReleaseNotes(markdown, version) {
  parseVersion(version, "stable");
  const parsed = parseChangelog(markdown, "en");
  const match = parsed.releases.find(item => item.version === version);
  if (!match) fail(`Release notes not found in CHANGELOG.md for version ${version}.`);
  return match.body;
}

export function checkSnapshot(read, exists, { channel = "development" } = {}) {
  const version = consistentVersion(packageDeclarations(read), channel);
  const parsedVersion = parseVersion(version, channel);
  const en = parseChangelog(read("CHANGELOG.md"), "en");
  if (exists("CHANGELOG.zh-cn.md")) {
    const zh = parseChangelog(read("CHANGELOG.zh-cn.md"), "zh");
    if (JSON.stringify(structureOf(en)) !== JSON.stringify(structureOf(zh))) {
      fail("Bilingual CHANGELOG sections, dates, versions, categories, entry counts and no-change markers must match.");
    }
  }
  if (!en.releases.length) fail("CHANGELOG.md must contain at least one release entry.");
  if (channel === "stable") {
    if (en.unreleased) fail("Stable CHANGELOG must not retain an Unreleased section.");
    if (en.releases[0].version !== version) fail("First stable CHANGELOG entry must match the plugin version.");
    if (en.releases.some(item => compareCore(parseVersion(item.version, "stable").core, parsedVersion.core) > 0)) {
      fail("Stable CHANGELOG contains a version newer than the plugin version.");
    }
  } else {
    const latestCore = parseVersion(en.releases[0].version, "stable").core;
    if (parsedVersion.prerelease) {
      if (compareCore(parsedVersion.core, latestCore) < 0) {
        fail("Development version core must not be older than the latest CHANGELOG release.");
      }
    } else if (!en.unreleased && en.releases[0].version !== version) {
      fail("Without an Unreleased section, the first CHANGELOG entry must match the plugin version.");
    }
  }
  return { mode: "static", channel, version };
}

export function checkRepository(root, { channel = "development" } = {}) {
  return checkSnapshot(path => readText(root, path), path => existsSync(join(root, path)), { channel });
}

if (import.meta.main) {
  try {
    let values;
    try {
      ({ values } = parseArgs({
        options: {
          channel: { type: "string" },
          root: { type: "string" },
          "extract-notes": { type: "string" },
        },
        strict: true,
        allowPositionals: false,
      }));
    } catch {
      fail("Usage: check-version.mjs [--channel development|stable] [--root directory] [--extract-notes version]");
    }
    const root = values.root ?? defaultRoot;
    if (values["extract-notes"] !== undefined) {
      console.log(extractReleaseNotes(readText(root, "CHANGELOG.md"), values["extract-notes"]));
    } else {
      console.log(JSON.stringify(checkRepository(root, { channel: values.channel ?? "development" }), null, 2));
    }
  } catch (error) {
    console.error(error instanceof VersionCheckError ? error.message : "Version check failed; inspect the repository inputs.");
    process.exitCode = 1;
  }
}
