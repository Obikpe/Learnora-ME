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

const withOptions = render("1. First question?\n\nA. First option\n\nB. Second option\n\n1. Second question?");
assert.equal(
  withOptions,
  "<ol><li>First question?<br/>A. First option<br/>B. Second option</li><li>Second question?</li></ol>",
  "Lettered answer options must stay inside their parent question and not reset numbering.",
);

const repeatedHeadings = render("### 1. First question\n\n### 1. Second question\n\n### 1. Third question");
assert.equal(
  repeatedHeadings,
  "<ol><li>First question</li><li>Second question</li><li>Third question</li></ol>",
  "Repeated numbered Markdown headings must be normalised to one continuous sequence.",
);

const continuedHeading = render("### **4.** Fourth question\n\n### **1.** Fifth question");
assert.equal(
  continuedHeading,
  '<ol start="4"><li>Fourth question</li><li>Fifth question</li></ol>',
  "A continued quiz heading must preserve its starting number.",
);

const tenQuestions = render(Array.from({ length: 10 }, (_, index) => `1. Question ${index + 1}`).join("\n\n"));
assert.equal(
  (tenQuestions.match(/<li>/g) || []).length,
  10,
  "A ten-question quiz must render ten ordered items.",
);
assert.equal((tenQuestions.match(/<ol>/g) || []).length, 1, "A ten-question quiz must use one ordered list.");


const threeQuestionQuiz = render([
  "### 1. What is a variable?",
  "A. A named storage location",
  "B. A loop",
  "C. A function",
  "D. A database",
  "### 1. Which type stores whole numbers?",
  "A. int",
  "B. str",
  "C. bool",
  "D. list",
  "### 1. Which keyword defines a function?",
  "A. class",
  "B. def",
  "C. import",
  "D. return",
].join("\n\n"));
assert.equal((threeQuestionQuiz.match(/<li>/g) || []).length, 3, "A three-question quiz must render exactly three question items.");
assert.equal((threeQuestionQuiz.match(/<ol>/g) || []).length, 1, "A three-question quiz must render as one ordered list.");
assert.equal((threeQuestionQuiz.match(/<br\/>A\./g) || []).length, 3, "Each question's A option must remain inside its question item.");

const continuedAfterThree = render("### **4.** Fourth question\n\n### **1.** Fifth question");
assert.equal(
  continuedAfterThree,
  '<ol start="4"><li>Fourth question</li><li>Fifth question</li></ol>',
  "A quiz continued after question three must display from question four.",
);

const streamedLines = ["### 1. First", "### 1. Second", "### 1. Third"];
for (let index = 1; index <= streamedLines.length; index++) {
  const partial = render(streamedLines.slice(0, index).join("\n\n"));
  assert.equal((partial.match(/<li>/g) || []).length, index, "Streaming prefix must preserve every question item.");
  assert.equal((partial.match(/<ol>/g) || []).length, 1, "Streaming prefix must remain one ordered list.");
}
console.log("Pheonix ordered-list numbering regression tests passed.");
