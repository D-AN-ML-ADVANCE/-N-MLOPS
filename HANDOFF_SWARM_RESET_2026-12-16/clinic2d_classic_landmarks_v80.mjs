/**
 * CLINIC2D-CLASSIC v80 — landmark harness (static AST, no browser, no build).
 *
 * Checks the new route /clinic-2d/classic against the 4 registered rules:
 *   C1 skip-first: SkipLink is the first focusable element in document order
 *   C2 href targets: every href="#x" resolves to an id in the same surface,
 *      and SkipLink's own href resolves (#main)
 *   C3 exactly one <main id="main"> in the rendered surface
 *   C4 no <main> nested inside another <main>
 * plus route wiring: classic/page.tsx renders Clinic2DClient and adds no <main>.
 *
 * Usage: node clinic2d_classic_landmarks_v80.mjs [--client <path>] [--page <path>]
 * Negative controls are run by the caller with --client pointing at a mutated copy.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "frontend");
const ts = require(path.join(root, "node_modules", "typescript"));

const argv = process.argv.slice(2);
const arg = (flag, fallback) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const CLIENT = path.resolve(root, arg("--client", "app/clinic-2d/Clinic2DClient.tsx"));
const PAGE = path.resolve(root, arg("--page", "app/clinic-2d/classic/page.tsx"));
const SKIP = path.join(root, "components/SkipLink.tsx");

const tagName = (node) => {
  const n = node.tagName;
  if (!n) return null;
  if (typeof n.getText === "function") return n.getText();
  return n.getText();
};

function parse(file) {
  const src = fs.readFileSync(file, "utf8");
  return { src, sf: ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX) };
}

const FOCUSABLE_TAGS = new Set(["a", "button", "input", "select", "textarea", "summary"]);

function attrValue(el, name) {
  const attrs = el.attributes?.properties || [];
  for (const a of attrs) {
    if (a.name?.getText() === name) {
      const init = a.initializer;
      if (!init) return true;
      if (ts.isStringLiteral(init)) return init.text;
      if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression)) return init.expression.text;
      return init.getText();
    }
  }
  return undefined;
}

function collect(file) {
  const { src, sf } = parse(file);
  const mains = [];
  const focusables = [];
  const nestedMains = [];
  const mainStack = [];

  const visit = (node) => {
    let isMain = false;
    let isFocusable = false;
    let el = null;
    if (ts.isJsxElement(node)) {
      el = node.openingElement;
      isMain = tagName(el) === "main";
      isFocusable = FOCUSABLE_TAGS.has(tagName(el)) || attrValue(el, "tabIndex") !== undefined;
    } else if (ts.isJsxSelfClosingElement(node)) {
      el = node;
      isMain = tagName(el) === "main";
      isFocusable = FOCUSABLE_TAGS.has(tagName(el)) || attrValue(el, "tabIndex") !== undefined;
    } else if (ts.isJsxOpeningElement(node)) {
      // handled via the enclosing JsxElement
    }
    if (el) {
      const name = tagName(el);
      if (isMain) {
        if (mainStack.length > 0) nestedMains.push(node.getStart(sf));
        mains.push({ pos: node.getStart(sf), id: attrValue(el, "id") });
        mainStack.push(node);
      }
      if (isFocusable || name === "SkipLink") {
        focusables.push({ tag: name, pos: node.getStart(sf), href: attrValue(el, "href") });
      }
      ts.forEachChild(node, visit);
      if (isMain) mainStack.pop();
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return { src, sf, mains, focusables, nestedMains };
}

function defaultReturn(sf) {
  let found = null;
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) {
      const walk = (n) => {
        if (found) return;
        if (ts.isReturnStatement(n) && n.expression) found = n.expression;
        ts.forEachChild(n, walk);
      };
      walk(stmt);
    }
  }
  return found;
}

const results = [];
const ok = (id, pass, detail) => { results.push({ id, pass, detail }); };

const C = collect(CLIENT);
const P = collect(PAGE);
const skipSrc = fs.readFileSync(SKIP, "utf8");
const skipHref = (skipSrc.match(/href="([^"]+)"/) || [])[1];

// ---- C1: skip link is the first focusable in document order ---------------
{
  const first = C.focusables[0];
  ok("C1 skip-first", first?.tag === "SkipLink", `first focusable = ${first ? `<${first.tag}>` : "none"}`);
}

// ---- C2: href="#x" targets exist; SkipLink href resolves ------------------
{
  const ids = new Set(C.mains.filter((m) => m.id).map((m) => m.id));
  for (const m of C.src.matchAll(/\bid="([^"{}]+)"/g)) ids.add(m[1]);
  const targets = [...C.src.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  const dangling = targets.filter((t) => !ids.has(t));
  const skipOk = skipHref === "#main" && ids.has("main");
  ok("C2 href targets", dangling.length === 0 && skipOk && targets.length > 0,
    `href#=${targets.length} ids=${ids.size} dangling=[${dangling}] skipHref=${skipHref}`);
}

// ---- C3: exactly one <main id="main"> -------------------------------------
{
  const withId = C.mains.filter((m) => m.id === "main");
  ok("C3 one main#main", C.mains.length === 1 && withId.length === 1,
    `main=${C.mains.length} main#main=${withId.length}`);
}

// ---- C4: no nested <main> -------------------------------------------------
{
  ok("C4 no nested main", C.nestedMains.length === 0, `nested=${C.nestedMains.length}`);
}

// ---- route wiring ---------------------------------------------------------
{
  const importsClient = /import\s+Clinic2DClient\s+from\s+["'][^"']*Clinic2DClient["']/.test(P.src);
  const rendersClient = /<Clinic2DClient\s*\/>/.test(P.src);
  const pageMains = P.mains.length;
  ok("R1 page renders client", importsClient && rendersClient, `import=${importsClient} render=${rendersClient}`);
  ok("R2 page adds no main", pageMains === 0, `page main=${pageMains}`);
  ok("R3 metadata", /export\s+const\s+metadata\s*:\s*Metadata/.test(P.src), "export const metadata");
  ok("R4 default return exists", !!defaultReturn(parse(CLIENT).sf), "return expression found");
}

let failed = 0;
for (const r of results) {
  if (!r.pass) failed++;
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.id}  (${r.detail})`);
}
console.log(`RESULT: ${results.length - failed}/${results.length} checks pass`);
process.exit(failed === 0 ? 0 : 1);
