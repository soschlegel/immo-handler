// Formularfelder der Kontakte (Namen wie in src/server/dienste/kontakt-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import { KONTAKT_ROLLE_BEZEICHNUNG, rollenFuerOrt, type KontaktOrt } from "@/lib/kontakt-rolle";
import { GEWERK_BEZEICHNUNG, GEWERKE, ROLLEN_MIT_GEWERK } from "@/lib/kontakte/gewerk";
import type { OrtsOption } from "@/lib/orts-optionen";

type Text = string | null;

const MIT_GEWERK = { feld: "rolle", werte: [...ROLLEN_MIT_GEWERK] };

/**
 * Felder; die Rollen-Auswahl zeigt nur die am Ort erlaubten Rollen (ohne Ort dieselben wie am Wohnobjekt).
 * `orte`: Auswahl des Objekts beim Anlegen aus dem Adressbuch. `mitFreigabe`: Schalter „für Mieter“ des einen Objekts.
 */
export function kontaktFelder(ort: KontaktOrt, o: { orte?: OrtsOption[]; mitFreigabe?: boolean } = {}): FeldDefinition[] {
  const mitFreigabe = o.mitFreigabe ?? ort === "wohnobjekt";
  return [
    ...(o.orte ? [{ name: "ort", beschriftung: "Gilt für", typ: "ort", pflicht: true, optionen: o.orte, auswahlTitel: "Objekt wählen", platzhalter: "Objekt wählen", breit: true, hinweis: "Weitere Objekte ordnen Sie danach auf der Kontaktkarte zu." } satisfies FeldDefinition] : []),
    {
      name: "rolle",
      beschriftung: "Rolle",
      typ: "auswahl",
      pflicht: true,
      leer: "Bitte wählen",
      optionen: rollenFuerOrt(ort).map((r) => ({ wert: r, text: KONTAKT_ROLLE_BEZEICHNUNG[r] })),
      breit: true,
    },
    ...(ort === "wohnobjekt"
      ? [
          { name: "gewerke", beschriftung: "Gewerke", typ: "mehrfach", breit: true, optionen: GEWERKE.map((g) => ({ wert: g, text: GEWERK_BEZEICHNUNG[g] })), nurWenn: MIT_GEWERK } satisfies FeldDefinition,
          { name: "bevorzugt", beschriftung: "Bevorzugt", typ: "schalter", breit: true, hinweis: "Wird bei einem Schaden mit passendem Gewerk zuerst angeboten.", nurWenn: MIT_GEWERK } satisfies FeldDefinition,
        ]
      : []),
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
    ...(mitFreigabe
      ? [
          {
            name: "fuerMieter",
            beschriftung: "Für alle Mieter des Objekts sichtbar",
            typ: "schalter",
            breit: true,
            hinweis: "Mieter sehen den Kontakt dann im Mieter-Bereich (ohne Notiz).",
            bereich: "mieterzugang",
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
  gewerke: string[];
  bevorzugt: boolean;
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
    gewerke: k.gewerke.join(","),
    bevorzugt: k.bevorzugt ? "ja" : "nein",
  };
}
