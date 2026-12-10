// Structure rules oxlint can't express (CLAUDE.md "Structure"): the ones built from the src/features folders or
// from AST selectors. Each fails with the offending file:line. An allowlist entry is a deliberate exception and says why.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const SRC = join(ROOT, "src");

const FILES = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p))
  .map((p) => {
    const path = relative(ROOT, join(SRC, p));
    const text = readFileSync(join(SRC, p), "utf8");
    return { path, ast: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true) };
  });

const ALLOW: Record<string, Record<string, string>> = {
  arbitraryValues: {},
  featureImports: {},
  locationAssign: {},
};

/** Every `file:line` where `match` returns true for a node, skipping allowlisted files. */
function offenders(rule: keyof typeof ALLOW, match: (node: ts.Node, path: string) => boolean) {
  const hits: string[] = [];
  for (const { path, ast } of FILES) {
    if (path in ALLOW[rule]) continue;
    const visit = (node: ts.Node) => {
      if (match(node, path)) {
        const line = ast.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        hits.push(`${path}:${line}  ${node.getText().slice(0, 100)}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
  }
  return hits;
}

const isStringPart = (n: ts.Node): n is ts.LiteralLikeNode =>
  ts.isStringLiteral(n) ||
  ts.isNoSubstitutionTemplateLiteral(n) ||
  ts.isTemplateHead(n) ||
  ts.isTemplateMiddle(n) ||
  ts.isTemplateTail(n);

const inClassName = (n: ts.Node) => {
  for (let p = n.parent; p; p = p.parent) if (ts.isJsxAttribute(p)) return p.name.getText() === "className";
  return false;
};

describe("conventions", { timeout: 30_000 }, () => {
  it("no arbitrary Tailwind [values] in className, design values are tokens in globals.css", () => {
    expect(offenders("arbitraryValues", (n) => isStringPart(n) && /\S-\[/.test(n.text) && inClassName(n))).toEqual([]);
  });

  it("features never import another feature (move shared code to src/components or src/lib)", () => {
    expect(
      offenders("featureImports", (n, path) => {
        const own = path.match(/^src\/features\/([^/]+)\//)?.[1];
        if (!own || !(ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) || !n.moduleSpecifier) return false;
        const other = (n.moduleSpecifier as ts.StringLiteral).text.match(/^@\/features\/([^/]+)/)?.[1];
        return !!other && other !== own;
      }),
    ).toEqual([]);
  });

  // @next/next/no-location-assign-relative-destination, which oxlint doesn't have: use redirect() or router.push()
  it("no location.assign() or location.href = to a relative URL", () => {
    const isLocation = (e: ts.Expression) => /^((window|globalThis|document|self)\.)?location$/.test(e.getText());
    const relative = (e: ts.Node | undefined) =>
      !!e &&
      (isStringPart(e) || ts.isTemplateExpression(e)) &&
      !/^(?:[a-z][\d+.a-z-]*:|\/\/)/i.test(ts.isTemplateExpression(e) ? e.head.text : (e as ts.LiteralLikeNode).text);
    expect(
      offenders("locationAssign", (n) => {
        if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression))
          return n.expression.name.text === "assign" && isLocation(n.expression.expression) && relative(n.arguments[0]);
        if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken)
          return (
            ts.isPropertyAccessExpression(n.left) &&
            n.left.name.text === "href" &&
            isLocation(n.left.expression) &&
            relative(n.right)
          );
        return false;
      }),
    ).toEqual([]);
  });
});
