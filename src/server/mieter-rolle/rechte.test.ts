// Hält die Rechteliste des Mieter-Images gegen das Prisma-Schema: Jede Tabelle und jede Spalte ist eingeordnet. Eine neue ohne Eintrag
// lässt den Test scheitern; ob die Liste zum Bedienen des Mieter-Images reicht, zeigt mieter-rolle.db.test.ts.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OHNE_ZUGRIFF, RECHTE, rechteBefehle } from "./rechte";

const schema = readFileSync("prisma/schema.prisma", "utf8").replaceAll("\r\n", "\n");
const enums = new Set([...schema.matchAll(/^enum (\w+)/gm)].map((m) => m[1]));
const EINFACH = new Set(["String", "Int", "BigInt", "Float", "Decimal", "Boolean", "DateTime", "Json", "Bytes"]);
/** Tabelle → Spalten, mit den Namen in der Datenbank. */
const tabellen = new Map(
  [...schema.matchAll(/^model (\w+) \{\n([\s\S]*?)^\}/gm)].map((m) => {
    const spalten = m[2].split("\n").flatMap((zeile) => {
      const f = /^\s+(\w+)\s+(\w+)/.exec(zeile);
      return f && (EINFACH.has(f[2]) || enums.has(f[2])) ? [/@map\("(\w+)"\)/.exec(zeile)?.[1] ?? f[1]] : [];
    });
    return [/^\s*@@map\("(\w+)"\)/m.exec(m[2])?.[1] ?? m[1], spalten] as const;
  }),
);

describe("Rechte der Datenbank-Rolle des Mieter-Images", () => {
  it("jede Tabelle steht genau einmal in RECHTE oder OHNE_ZUGRIFF", () => {
    expect(tabellen.size).toBeGreaterThan(90);
    expect([...Object.keys(RECHTE), ...OHNE_ZUGRIFF].sort(), "Neue Tabelle: Braucht das Mieter-Image sie nicht, nach OHNE_ZUGRIFF (src/server/mieter-rolle/rechte.ts)").toEqual([...tabellen.keys()].sort());
  });

  it("jede Spalte dieser Tabellen ist als lesbar oder gesperrt eingeordnet", () => {
    for (const [tabelle, r] of Object.entries(RECHTE)) {
      const spalten = tabellen.get(tabelle) ?? [];
      expect([...r.lesen, ...(r.gesperrt ?? [])].sort(), `${tabelle}: neue Spalte nach \`gesperrt\`, wenn das Mieter-Image sie nicht braucht`).toEqual([...spalten].sort());
      for (const s of [...(r.anlegen ?? []), ...(r.aendern ?? [])]) expect(spalten, tabelle).toContain(s);
    }
  });

  it("Zugänge und Geheimnisse der Verwaltung, Bankverbindungen und Notizen sind nie lesbar", () => {
    for (const t of ["Account", "ApiKey", "GmailVerbindung", "KiEndpunkt", "Versandweg", "Systemzustand", "Unterschriftsbild", "Bankverbindung", "MieterBankverbindung", "Einladung", "UploadAdresse", "Kontoumsatz", "Email", "AusgehendeMail"]) expect(OHNE_ZUGRIFF, t).toContain(t);
    // Ausnahmen: das eigene Geheimnis des Mieter-Images (nur Konten der Mieter) und die Bemerkung am Zählerstand im eigenen Protokoll
    const ausnahmen = ["User.totpGeheimnisVerschluesselt", "User.passwortHash", "Zaehlerstand.notiz", "MieterImageAngaben.aboSchluessel", "Uebergabeprotokoll.schluessel", "Abrechnungsposten.schluessel"];
    const verdaechtig = Object.entries(RECHTE).flatMap(([t, r]) => r.lesen.filter((s) => /iban|bank|kontoinhaber|verschluesselt|geheim|secret|schluessel$|notiz|passwort|steuerId/i.test(s)).map((s) => `${t}.${s}`));
    expect(verdaechtig.filter((x) => !ausnahmen.includes(x))).toEqual([]);
  });

  it("vergibt nur gezielt: keine Vorgaben für künftige Tabellen, kein Recht auf ganze Tabellen außer Löschen", () => {
    const sql = rechteBefehle("rolle");
    expect(sql.join("\n")).not.toMatch(/DEFAULT PRIVILEGES|GRANT ALL|TRUNCATE|WITH GRANT OPTION/);
    expect(sql.filter((b) => /^GRANT (SELECT|INSERT|UPDATE) ON/.test(b))).toEqual([]);
    expect(sql[0]).toBe("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM rolle");
    // Die Rolle eines Kontos ändert das Mieter-Image nie, sonst entstünde dort ein Verwalter.
    expect(RECHTE.User.aendern).not.toContain("rolle");
    for (const t of ["User", "Session", "WiederherstellungsCode"]) expect(RECHTE[t].zeilen).toContain("rolle = 'MIETER'");
  });
});
