const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const sourcePath = path.join(__dirname, "../lib/rich-content.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleRecord = { exports: {} };
new Function("exports", "require", "module", "__filename", "__dirname", compiled)(
  moduleRecord.exports,
  require,
  moduleRecord,
  sourcePath,
  path.dirname(sourcePath),
);
const render = moduleRecord.exports.lessonContentToHtml;

const repeatedOne = render("1. First question\n\n1. Second question\n\n1. Third question");
assert.equal(
  repeatedOne,
  "<ol><li>First question</li><li>Second question</li><li>Third question</li></ol>",
  "Repeated 1. entries separated by blank lines must render as one continuous ordered list.",
);

const continuation = render("4. Fourth question\n\n1. Fifth question");
assert.equal(
  continuation,
  '<ol start="4"><li>Fourth question</li><li>Fifth question</li></ol>',
  "A continued quiz must preserve its starting question number.",
);

const separateLists = render("1. First item\n\nA short explanation.\n\n1. A new list");
assert.equal(
  separateLists,
  "<ol><li>First item</li></ol><p>A short explanation.</p><ol><li>A new list</li></ol>",
  "A paragraph must still separate independent ordered lists.",
);

console.log("Pheonix ordered-list numbering regression tests passed.");
