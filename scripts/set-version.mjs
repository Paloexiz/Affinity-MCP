import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { marketplacePath, packageDeclarations, parseVersion, pluginManifestPaths, proxyPath, singleMatch } from "./check-version.mjs";

function updateMarketplaceEntry(source, version) {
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
        if (value !== undefined) throw new Error(`Ambiguous marketplace field: ${key}.`);
        value = i + 2;
      }
    }
    if (value === undefined) throw new Error(`Missing marketplace field: ${key}.`);
    return value;
  }
  const plugins = memberValue(0, "plugins");
  const plugin = plugins + 1;
  memberValue(plugin, "name");
  const value = tokens[memberValue(plugin, "version")];
  return source.slice(0, value.index) + JSON.stringify(version) + source.slice(value.index + value[0].length);
}

export function setVersion(root, version) {
  root = realpathSync(root);
  if (!version) throw new Error("Usage: set-version.mjs --version <semver> [--root <directory>]");
  parseVersion(version, "development");
  const originals = new Map();
  const read = path => {
    if (!originals.has(path)) originals.set(path, readFileSync(join(root, path), "utf8"));
    return originals.get(path);
  };
  const current = packageDeclarations(read);
  const currentVersion = current[0][1];
  for (const [label, value] of current) {
    if (value !== currentVersion) throw new Error(`Version mismatch before update: ${label}.`);
  }
  if (version === currentVersion) return { version, updated: [] };

  const updates = new Map();
  updates.set(marketplacePath, updateMarketplaceEntry(read(marketplacePath), version));
  for (const path of pluginManifestPaths) {
    const source = read(path);
    const match = singleMatch(source, /"version"\s*:\s*"([^"]+)"/dg, path);
    const [start, end] = match.indices[1];
    updates.set(path, source.slice(0, start) + version + source.slice(end));
  }
  const proxySource = read(proxyPath);
  const proxyMatch = singleMatch(proxySource, /\bconst\s+PROXY_VERSION\s*=\s*"([^"]+)"\s*;/dg, "proxy PROXY_VERSION");
  const [start, end] = proxyMatch.indices[1];
  updates.set(proxyPath, proxySource.slice(0, start) + version + proxySource.slice(end));

  const readUpdated = path => updates.get(path) ?? read(path);
  for (const [label, value] of packageDeclarations(readUpdated)) {
    if (value !== version) throw new Error(`Version mismatch after planning update: ${label}.`);
  }
  for (const [path, content] of updates) {
    writeFileSync(join(root, path), content, "utf8");
  }
  return { version, updated: [...updates.keys()] };
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { version: { type: "string" }, root: { type: "string" } }, strict: true, allowPositionals: false });
    console.log(JSON.stringify(setVersion(values.root ?? process.cwd(), values.version)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
