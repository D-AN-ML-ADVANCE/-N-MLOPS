#!/usr/bin/env node
// A11Y v80 BƯỚC 1 — extract EVERY Vietnamese UI string occurrence from
// app/clinic-2d/Clinic3DClient.tsx using the TypeScript AST (comments excluded
// by construction). Outputs occurrence table + unique table.
import ts from "./../frontend/node_modules/typescript/lib/typescript.js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const FILE = "frontend/app/clinic-2d/Clinic3DClient.tsx";
const src = readFileSync(FILE, "utf8");
const sf = ts.createSourceFile(FILE, src, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);

const VI = /[\u00C0-\u1EF9]/;
const hasVi = (s) => VI.test(s) && /[A-Za-zÀ-ỹ]/.test(s);

// decode TS/JS escapes inside literals ("\u006b" etc.)
function decode(raw) {
  return raw.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|n|r|t|b|f|v|0|\\)/g, (m, e) => {
    if (e[0] === "u") {
      const hex = e[1] === "{" ? e.slice(2, -1) : e.slice(1);
      return String.fromCodePoint(parseInt(hex, 16));
    }
    if (e[0] === "x") return String.fromCharCode(parseInt(e.slice(1), 16));
    return ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0", "\\": "\\" })[e] ?? m;
  });
}

const occ = [];
const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;

function ctxOf(node) {
  let p = node.parent;
  while (p) {
    if (ts.isJsxAttribute(p)) {
      const name = p.name.getText(sf);
      // find enclosing element for tag name
      let el = p.parent;
      const tag = el?.parent && ts.isJsxOpeningElement(el.parent) ? el.parent.tagName.getText(sf) : "?";
      return `attr:${name}@<${tag}>`;
    }
    if (ts.isCallExpression(p)) {
      const callee = p.expression.getText(sf);
      return `call:${callee}`;
    }
    if (ts.isPropertyAssignment(p)) return `prop:${p.name.getText(sf)}`;
    if (ts.isVariableDeclaration(p)) return `var:${p.name.getText(sf)}`;
    if (ts.isJsxExpression(p)) { p = p.parent; continue; }
    if (ts.isJsxElement(p) || ts.isJsxFragment(p) || ts.isJsxSelfClosingElement(p)) break;
    p = p.parent;
  }
  if (ts.isJsxText(node)) return "jsx-text";
  return "expr";
}

function visit(node) {
  // 1) JSX text nodes
  if (ts.isJsxText(node)) {
    const v = node.getText(sf).replace(/\s+/g, " ").trim();
    if (v && hasVi(v)) occ.push({ line: lineOf(node), kind: "jsx-text", ctx: "jsx-text", raw: JSON.stringify(v), value: v });
  }
  // 2) string literal anywhere (JSX attr values too)
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    const v = decode(node.text);
    if (hasVi(v)) occ.push({ line: lineOf(node), kind: ts.isStringLiteral(node) ? "string" : "template", ctx: ctxOf(node), raw: JSON.stringify(node.text), value: v });
  }
  // 3) template literal text chunks with expressions: capture each cooked chunk
  if (ts.isTemplateExpression(node)) {
    const head = decode(node.head.text);
    if (hasVi(head)) occ.push({ line: lineOf(node), kind: "template-chunk", ctx: ctxOf(node), raw: JSON.stringify(node.head.text), value: head });
    for (const span of node.templateSpans) {
      const t = decode(span.literal.text);
      if (hasVi(t)) occ.push({ line: lineOf(span.literal), kind: "template-chunk", ctx: ctxOf(node), raw: JSON.stringify(span.literal.text), value: t });
    }
  }
  ts.forEachChild(node, visit);
}
visit(sf);

// dedupe by line+value+ctx
const seen = new Set();
const rows = occ.filter((o) => { const k = `${o.line}|${o.ctx}|${o.value}`; if (seen.has(k)) return false; seen.add(k); return true; })
  .sort((a, b) => a.line - b.line);

// unique values with first line + all lines
const uniq = new Map();
for (const o of rows) {
  const k = o.value;
  if (!uniq.has(k)) uniq.set(k, { value: k, firstLine: o.line, lines: [o.line], ctx: [o.ctx], kind: o.kind, count: 0 });
  const u = uniq.get(k);
  u.count++;
  if (!u.lines.includes(o.line)) u.lines.push(o.line);
  if (!u.ctx.includes(o.ctx)) u.ctx.push(o.ctx);
}

console.log(`FILE=${FILE}`);
console.log(`SHA256=${createHash("sha256").update(src).digest("hex").slice(0, 12)}`);
console.log(`BYTES=${Buffer.byteLength(src)} LINES=${sf.getLineAndCharacterOfPosition(src.length).line + 1}`);
console.log(`OCCURRENCES=${rows.length} UNIQUE=${uniq.size}`);
console.log("\n== OCCURRENCES ==");
for (const o of rows) console.log(`${String(o.line).padStart(4)} | ${o.ctx.padEnd(46)} | ${o.kind.padEnd(14)} | ${JSON.stringify(o.value)}`);
console.log("\n== UNIQUE (by value) ==");
let i = 0;
for (const u of [...uniq.values()].sort((a, b) => a.firstLine - b.firstLine)) {
  console.log(`${String(++i).padStart(2)}. L${u.firstLine} lines[${u.lines.join(",")}] x${u.count} :: ${JSON.stringify(u.value)}   <= ${u.ctx.join(" ; ")}`);
}
process.exit(0);
