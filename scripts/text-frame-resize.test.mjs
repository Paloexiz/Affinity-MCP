import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the bundled resize recipe requires a finite height within the strict tolerance after writing", () => {
  const guide = readFileSync(new URL("../skills/affinity-mcp/references/sdk-verified.md", import.meta.url), "utf8");
  const blocks = [...guide.matchAll(/^```js\r?\n([\s\S]*?)^```\r?$/gm)]
    .map(match => match[1])
    .filter(code => code.includes("HEIGHT_MISMATCH_AFTER_TRANSFORM"));
  assert.equal(blocks.length, 1, "expected one runnable known-height resize recipe");
  const resize = new Function("require", "doc", "textNode", "targetHeight", blocks[0]);
  const modules = {
    "/commands.js": { DocumentCommand: { createTransform: () => ({}) } },
    "/selections.js": { Selection: { create: () => ({}) } },
    "/geometry.js": { Transform: {
      createTranslate: () => ({ multiply: () => ({}) }),
      createScale: () => ({}),
    } },
  };

  function check(target, readback, shouldPass) {
    let writes = 0;
    let readsAfterWrite = 0;
    const doc = { executeCommand() { writes++; } };
    const textNode = {
      getSpreadBaseBox() {
        if (!writes) return { x: 40, y: 40, width: 250, height: 220 };
        readsAfterWrite++;
        return readback;
      },
    };
    const run = () => resize(name => modules[name], doc, textNode, target);
    if (shouldPass) run();
    else assert.throws(run, { message: "HEIGHT_MISMATCH_AFTER_TRANSFORM" });
    assert.equal(writes, 1);
    assert.equal(readsAfterWrite, 1);
  }

  for (const height of [120, 120 - 5e-8, 120 + 5e-8]) check(120, { height }, true);
  for (const height of [118, 122, NaN, Infinity, -Infinity, "120"]) check(120, { height }, false);
  for (const box of [null, undefined, {}]) check(120, box, false);
  // Doubling this target makes the computed difference equal to the JavaScript tolerance.
  check(1e-7, { height: 2e-7 }, false);
});
