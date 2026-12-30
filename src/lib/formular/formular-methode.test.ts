// Wächter (Paket „formpost“): Wer ein Formular abschickt, bevor React die Seite übernommen hat, überlässt es dem Browser. Ohne `method`
// sendet der GET, und alle Eingaben stehen in der Adresse, auch ein Passwort. Deshalb trägt jedes `<form>` eine Server Action (React setzt
// dann selbst POST) oder `method="post"`; GET nur mit Absicht und nur ohne Geheimnis.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/** Formulare mit `method="get"`: Suche und Filter, deren Wahl in der Adresse stehen soll (teilbar, „Zurück“ führt zum Stand davor). */
const GET_FORMULARE = [
  "src/app/(app)/belege/page.tsx",
  "src/app/(app)/finanzen/page.tsx",
  "src/app/(app)/kontakte/[id]/zusammenfuehren/page.tsx", // Wahl des zweiten Kontakts für die Vorschau
  "src/app/(app)/mieter/page.tsx",
  "src/app/(app)/postfach/page.tsx",
  "src/app/(app)/suche/page.tsx",
  "src/app/(app)/vertraege/page.tsx",
  "src/app/(app)/wissen/page.tsx",
  "src/app/(app)/wohnobjekte/page.tsx",
  "src/app/(app)/wohnungen/page.tsx",
  "src/components/aufgaben/aufgaben-filter.tsx",
  "src/components/auswertungen/filter.tsx",
  "src/components/dokumente/uebersicht-filter.tsx",
  "src/components/einstellungen/audit-liste.tsx",
  "src/components/finanzen/buchungs-filter.tsx",
  "src/components/interessenten/interessenten-filter.tsx",
  "src/components/interessenten/linkliste-filter.tsx",
  "src/components/kontakte/adressbuch-filter.tsx",
  "src/components/neuvermietung/neuvermietungen-filter.tsx",
  "src/components/schaeden/schaeden-filter.tsx",
];

const GEHEIM = /passwor[td]|geheim|secret|token|api-?key|(?:^|[^a-z])(?:pin|code|key)(?:$|[^a-z])/i;

interface Formular {
  stelle: string;
  art: "post" | "aktion" | "get" | "fehlt";
  /** Attribute und Felder im Formular, die nach einem Geheimnis aussehen */
  geheim: string[];
}

/** Alle `<form>` eines Quelltexts, über den Syntaxbaum (mehrzeilige Tags, Pfeilfunktionen in Attributen). */
function formulare(datei: string, text: string): Formular[] {
  const quelle = ts.createSourceFile(datei, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const gefunden: Formular[] = [];
  const attribute = (tag: ts.JsxOpeningLikeElement) => new Map(tag.attributes.properties.flatMap((a) => (ts.isJsxAttribute(a) ? [[a.name.getText(), a.initializer] as const] : [])));
  const fest = (w: ts.JsxAttributeValue | undefined) => (w && ts.isStringLiteral(w) ? w.text : undefined);
  const besuche = (k: ts.Node) => {
    if ((ts.isJsxOpeningElement(k) || ts.isJsxSelfClosingElement(k)) && k.tagName.getText() === "form") {
      const a = attribute(k);
      const aktion = a.get("action");
      const ausdruck = aktion && ts.isJsxExpression(aktion) ? aktion.expression : undefined;
      // Eine feste Adresse ist keine Server Action: Dann entscheidet `method`.
      const funktion = ausdruck !== undefined && !ts.isStringLiteralLike(ausdruck) && !ts.isTemplateExpression(ausdruck);
      const methode = a.has("method") ? (fest(a.get("method"))?.toLowerCase() ?? "unklar") : undefined;
      const geheim: string[] = [];
      const felder = (n: ts.Node) => {
        if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
          for (const [name, w] of attribute(n)) if (["name", "type", "autoComplete"].includes(name) && w && GEHEIM.test(w.getText())) geheim.push(`${name}=${w.getText()}`);
        }
        ts.forEachChild(n, felder);
      };
      felder(ts.isJsxOpeningElement(k) ? k.parent : k);
      gefunden.push({
        stelle: `${datei}:${quelle.getLineAndCharacterOfPosition(k.getStart()).line + 1}`,
        art: methode === "post" ? "post" : methode === "get" ? "get" : methode === undefined && funktion ? "aktion" : "fehlt",
        geheim,
      });
    }
    ts.forEachChild(k, besuche);
  };
  besuche(quelle);
  return gefunden;
}

const dateien = (ordner: string): string[] =>
  readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "generated" ? [] : dateien(join(ordner, e.name))) : e.name.endsWith(".tsx") ? [join(ordner, e.name).replaceAll("\\", "/")] : []));
const QUELLEN = [...dateien("src"), ...dateien("mieter-image/app")].map((d) => ({ datei: d, text: readFileSync(d, "utf8") }));
const ALLE = QUELLEN.flatMap((q) => formulare(q.datei, q.text));

describe("Formulare senden nie Eingaben in der Adresse", () => {
  it("jedes trägt eine Server Action, method=\"post\" oder steht in der Liste der GET-Formulare", () => {
    expect(ALLE.length).toBeGreaterThan(0);
    expect(ALLE.filter((f) => f.art === "fehlt").map((f) => f.stelle)).toEqual([]);
    expect([...new Set(ALLE.filter((f) => f.art === "get").map((f) => f.stelle.replace(/:\d+$/, "")))].sort()).toEqual([...GET_FORMULARE].sort());
  });

  it("kein GET-Formular fragt nach Passwort, PIN, Code oder Token", () => {
    expect(ALLE.filter((f) => f.art === "get" && f.geheim.length > 0)).toEqual([]);
  });

  it("kein Knopf stellt Methode oder Ziel um", () => {
    expect(QUELLEN.filter((q) => /\bform(?:Action|Method)=/.test(q.text)).map((q) => q.datei)).toEqual([]);
  });

  it("erkennt mehrzeilige Tags, feste Ziele und Geheimnisse", () => {
    const art = (jsx: string) => formulare("x.tsx", `const x = ${jsx};`).map((f) => [f.art, f.geheim.length]);
    expect(art('<form\n  noValidate\n  onSubmit={(e) => {\n    if (1 > 0) e.preventDefault();\n  }}\n><input name="pin" /></form>')).toEqual([["fehlt", 1]]);
    expect(art('<form\n  onSubmit={(e) => a > b}\n  method="post"\n/>')).toEqual([["post", 0]]);
    expect(art("<form action={sende.bind(null, 1)} />")).toEqual([["aktion", 0]]);
    expect(art('<form action="/suche" />')).toEqual([["fehlt", 0]]);
    expect(art("<form action={`/suche/${x}`} />")).toEqual([["fehlt", 0]]);
    expect(art('<form action={sende} method={"get"} />')).toEqual([["fehlt", 0]]);
    expect(art('<form method="get"><Eingabefeld type="password" name="x" /><input name="pinnwand" /><input name="api-key" /></form>')).toEqual([["get", 2]]);
  });
});
