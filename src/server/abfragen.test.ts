// Wächter (Issue #4): kein `Promise.all` über einen `tx`. Eine Transaktion hat nur eine Verbindung; Abfragen darüber laufen nacheinander oder,
// wenn eine Funktion `db` und `tx` annimmt, über `ladeZusammen`. Gelesen wird der Syntaxbaum: Als `tx` gilt der Parameter eines
// `$transaction(async (tx) => …)` und jeder Parameter mit dem Typ `Tx` (auch als `Tx | typeof db`, `Pick<Tx, …>` oder der Kurzname `Client`).
// Was dabei nicht auffällt (Prisma lädt Geschwister-Beziehungen selbst gleichzeitig), fängt src/server/testdatenbank/waechter.ts im Lauf.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const GLEICHZEITIG = /^Promise\.(all|allSettled|race|any)$/;

function istTx(p: ts.ParameterDeclaration): boolean {
  if (p.type && /\b(Tx|Client|TransactionClient|typeof db)\b/.test(p.type.getText())) return true;
  const aufruf = p.parent.parent;
  return ts.isCallExpression(aufruf) && /\$transaction$/.test(aufruf.expression.getText()) && aufruf.arguments[0] === p.parent && p.parent.parameters[0] === p;
}

/** Zeilen mit `Promise.all(…)`, in dessen Klammern ein `tx` der umgebenden Funktionen vorkommt. */
function fundeIn(name: string, text: string): string[] {
  const quelle = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const funde: string[] = [];
  const besuche = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && GLEICHZEITIG.test(n.expression.getText())) {
      const namen = new Set<string>();
      for (let x: ts.Node = n.parent; x; x = x.parent) if (ts.isFunctionLike(x)) for (const p of x.parameters) if (ts.isParameter(p) && istTx(p)) namen.add(p.name.getText());
      const nutzt = (m: ts.Node): boolean => (ts.isIdentifier(m) && namen.has(m.text) && !(ts.isPropertyAccessExpression(m.parent) && m.parent.name === m)) || (ts.forEachChild(m, nutzt) ?? false);
      if (namen.size > 0 && n.arguments.some(nutzt)) funde.push(`${name}:${quelle.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
    }
    ts.forEachChild(n, besuche);
  };
  besuche(quelle);
  return funde;
}

const dateien = (ordner: string): string[] =>
  readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "generated" ? [] : dateien(join(ordner, e.name))) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(ordner, e.name)] : []));

describe("Abfragen in einer Transaktion", () => {
  it("kein Promise.all über einen tx in src und scripts", () => {
    const quellen = [...dateien("src"), ...dateien("scripts")].map((d) => [d, readFileSync(d, "utf8")] as const).filter(([, text]) => text.includes("Promise."));
    expect(quellen.length).toBeGreaterThan(50);
    expect(quellen.flatMap(([d, text]) => fundeIn(d, text))).toEqual([]);
  });

  it("jeder Prisma-Client nutzt den Adapter, der Abfragen in Transaktionen einreiht", () => {
    const direkt = [...dateien("src"), ...dateien("scripts")].filter((d) => /new PrismaPg\b/.test(readFileSync(d, "utf8")));
    expect(direkt).toEqual([]);
  });

  it("erkennt die verbotenen Formen und lässt die erlaubten", () => {
    expect(fundeIn("a.ts", "db.$transaction(async (tx) => { await Promise.all([tx.a.findMany(), tx.b.findMany()]); });")).toEqual(["a.ts:1"]);
    expect(fundeIn("b.ts", "async function f(c: Tx | typeof db, ids: string[]) {\n  return Promise.all(ids.map((id) => lade(c, id)));\n}")).toEqual(["b.ts:2"]);
    expect(fundeIn("c.ts", "async function f(client: Pick<Tx, 'a'>) { return Promise.allSettled([client.a.count()]); }")).toEqual(["c.ts:1"]);
    expect(fundeIn("d.ts", "async function f() { return Promise.all([db.a.count(), db.b.count()]); }")).toEqual([]);
    expect(fundeIn("e.ts", "db.$transaction(async (tx) => { const a = await tx.a.count(); await Promise.all([datei(), lade(x.tx)]); });")).toEqual([]);
  });
});
