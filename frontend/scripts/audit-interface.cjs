// Follow the real app import graph; unused design specimens are not routed UI.
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../src");
const seen = new Set();
const findings = [];
const identifiers = /^(Sehaty|sehaty|Google|CSV|JSON|PDF|ID|EN|AR|FR|SH-\d+)$/;
function resolve(from, specifier) {
  if (!specifier.startsWith(".") && !specifier.startsWith("@/")) return;
  const candidate = specifier.startsWith("@/")
    ? path.join(root, specifier.slice(2))
    : path.resolve(path.dirname(from), specifier);
  return [
    candidate,
    candidate + ".tsx",
    candidate + ".ts",
    path.join(candidate, "index.tsx"),
    path.join(candidate, "index.ts"),
  ].find((file) => fs.existsSync(file) && /\.tsx?$/.test(file));
}
function scan(file) {
  if (seen.has(file)) return;
  seen.add(file);
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  function note(node, text) {
    text = text.replace(/\s+/g, " ").trim();
    if (text.length > 1 && /[A-Za-z]/.test(text) && !identifiers.test(text))
      findings.push(
        `${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${text}`,
      );
  }
  function walk(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const target = resolve(file, node.moduleSpecifier.text);
      if (target) scan(target);
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      const target = resolve(file, node.arguments[0].text);
      if (target) scan(target);
    }
    if (ts.isJsxText(node)) note(node, node.text);
    if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      const expression = node.expression;
      if (ts.isStringLiteral(expression)) note(node, expression.text);
      if (ts.isConditionalExpression(expression)) {
        for (const branch of [expression.whenTrue, expression.whenFalse])
          if (ts.isStringLiteral(branch)) note(node, branch.text);
      }
    }
    if (
      ts.isJsxAttribute(node) &&
      [
        "aria-label",
        "title",
        "placeholder",
        "alt",
        "label",
        "message",
        "hint",
        "description",
      ].includes(node.name.getText()) &&
      node.initializer &&
      ts.isStringLiteral(node.initializer)
    )
      note(node, node.initializer.text);
    if (
      ts.isJsxAttribute(node) &&
      ["aria-label", "title", "placeholder", "alt"].includes(
        node.name.getText(),
      ) &&
      node.initializer &&
      ts.isJsxExpression(node.initializer)
    ) {
      const expression = node.initializer.expression;
      if (expression && ts.isStringLiteral(expression))
        note(node, expression.text);
      if (expression && ts.isTemplateExpression(expression))
        note(
          node,
          expression.head.text +
            expression.templateSpans.map((span) => span.literal.text).join(""),
        );
      if (expression && ts.isConditionalExpression(expression)) {
        for (const branch of [expression.whenTrue, expression.whenFalse])
          if (ts.isStringLiteral(branch)) note(node, branch.text);
      }
    }
    ts.forEachChild(node, walk);
  }
  walk(source);
}
scan(path.join(root, "main.tsx"));
console.log(
  `Inspected ${seen.size} reachable source files; ${findings.length} hardcoded JSX text/label candidates.`,
);
if (findings.length) {
  console.error(findings.join("\n"));
  process.exitCode = 1;
}
