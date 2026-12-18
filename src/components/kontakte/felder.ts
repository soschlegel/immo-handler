// Formularfelder der Kontakte (Namen wie in src/server/dienste/kontakt-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import { KONTAKT_ROLLE_BEZEICHNUNG, rollenFuerOrt, type KontaktOrt } from "@/lib/kontakt-rolle";

type Text = string | null;

/** Felder; die Rollen-Auswahl zeigt nur die am Ort erlaubten Rollen. */
export function kontaktFelder(ort: KontaktOrt): FeldDefinition[] {
  return [
    {
      name: "rolle",
      beschriftung: "Rolle",
      typ: "auswahl",
      pflicht: true,
      leer: "Bitte wählen",
      optionen: rollenFuerOrt(ort).map((r) => ({ wert: r, text: KONTAKT_ROLLE_BEZEICHNUNG[r] })),
      breit: true,
    },
    { name: "name", beschriftung: "Name", hinweis: "Name oder Firma angeben" },
    { name: "firma", beschriftung: "Firma" },
    {
      name: "bezeichnung",
      beschriftung: "Bezeichnung",
      platzhalter: ort === "wohnobjekt" ? "z. B. Vorsitzender Beirat" : "z. B. Tochter der Mieterin",
      breit: true,
    },
    { name: "email", beschriftung: "E-Mail", typ: "email", breit: true },
    { name: "telefon", beschriftung: "Telefon", typ: "tel" },
    { name: "mobil", beschriftung: "Mobil", typ: "tel" },
    { name: "anschrift", beschriftung: "Anschrift", typ: "textbereich", breit: true },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
    ...(ort === "wohnobjekt"
      ? [
          {
            name: "fuerMieter",
            beschriftung: "Für alle Mieter des Objekts sichtbar",
            typ: "schalter",
            breit: true,
            hinweis: "Mieter sehen den Kontakt dann im Mieter-Bereich (ohne Notiz).",
          } satisfies FeldDefinition,
        ]
      : []),
  ];
}

export function kontaktWerte(k: {
  rolle: string;
  bezeichnung: Text;
  name: string;
  firma: Text;
  email: Text;
  telefon: Text;
  mobil: Text;
  anschrift: Text;
  notiz: Text;
  fuerMieter?: boolean;
}): Record<string, string> {
  return {
    rolle: k.rolle,
    bezeichnung: k.bezeichnung ?? "",
    name: k.name,
    firma: k.firma ?? "",
    email: k.email ?? "",
    telefon: k.telefon ?? "",
    mobil: k.mobil ?? "",
    anschrift: k.anschrift ?? "",
    notiz: k.notiz ?? "",
    fuerMieter: k.fuerMieter ? "ja" : "nein",
  };
}
