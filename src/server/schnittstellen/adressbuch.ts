// Adressbuch für REST und MCP (Paket „kontakte“), nur lesend: Kontakte, Mieter, Eigentümer und Hausverwaltungen in einer Liste,
// mit denselben Rechten wie an ihrem Ursprung (src/server/dienste/adressbuch.ts). Geändert wird über die Art des Ursprungs.

import { ADRESS_ARTEN, ART_GRUPPEN, leseArten } from "@/lib/kontakte/adressbuch";
import { EingabeFehler } from "@/server/access/fehler";
import { holeAdressbuchEintrag, listeAdressbuch, type AdressbuchFilter, type AdressbuchSeite } from "@/server/dienste/adressbuch";
import type { Art, Filter } from "./arten";
import { leseSeitenNummerWahl, seiteMitNummer } from "./seiten";

type Eintrag = Omit<AdressbuchSeite["eintraege"][number], "anzeige">;

function eintragAus(z: Eintrag) {
  const [quelle] = z.schluessel.split(":");
  return {
    id: z.schluessel,
    quelle,
    quelleId: z.id,
    art: z.art,
    name: z.name || null,
    firma: z.firma,
    bezeichnung: z.bezeichnung,
    telefon: z.telefon,
    mobil: z.mobil,
    email: z.email,
    orte: z.orte.map((o) => o.text),
    allgemein: z.allgemein,
    stand: z.stand,
    gewerke: z.gewerke,
    bevorzugt: z.bevorzugt,
    link: z.href,
  };
}

function filterAus(f: Filter): AdressbuchFilter {
  const { arten, unbekannt } = leseArten(typeof f.art === "string" ? [f.art] : []);
  if (unbekannt.length > 0) {
    const meldung = `Unbekannte Art: ${unbekannt.join(", ")}. Möglich sind die Gruppen ${ART_GRUPPEN.map((g) => g.id).join(", ")} oder einzelne Arten: ${ADRESS_ARTEN.join(", ")}.`;
    throw new EingabeFehler({ art: meldung }, meldung);
  }
  if ([f.wohnobjekt, f.wohnung, f.allgemein === true].filter(Boolean).length > 1) {
    const meldung = "Bitte höchstens eines angeben: wohnobjekt, wohnung oder allgemein.";
    throw new EingabeFehler({ wohnobjekt: meldung }, meldung);
  }
  return {
    arten,
    suche: f.suche as string | undefined,
    ort: f.wohnobjekt ? { art: "wohnobjekt", id: f.wohnobjekt as string } : f.wohnung ? { art: "wohnung", id: f.wohnung as string } : undefined,
    allgemein: f.allgemein === true,
    fruehere: f.fruehere === true,
    kandidaten: f.kandidaten === true,
    ...leseSeitenNummerWahl(f),
  };
}

export const adressbuch: Art = {
  name: "adressbuch",
  einzahl: "adressbucheintrag",
  bezeichnung: "Adressbuch-Eintrag",
  filter: [
    { name: "suche", typ: "text", beschreibung: "Wörter in Name, Firma, Bezeichnung, E-Mail, Telefon oder Gewerk; Nummern in jeder Schreibweise." },
    { name: "art", typ: "text", beschreibung: `Gruppen (${ART_GRUPPEN.map((g) => g.id).join(", ")}) oder Arten (${ADRESS_ARTEN.join(", ")}), mehrere mit Komma.` },
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur dieses Wohnobjekt mit seinen Einheiten und Mietverhältnissen (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "Nur diese Einheit: ihre Mieter, deren Kontakte und ihre Eigentümer (Id)." },
    { name: "allgemein", typ: "boolean", beschreibung: "true: nur allgemeine Kontakte (für alle Objekte wählbar)." },
    { name: "fruehere", typ: "boolean", beschreibung: "true: auch frühere Mieter. Ohne sie nennt fruehereAusgeblendet, wie viele fehlen." },
    { name: "kandidaten", typ: "boolean", beschreibung: "true: auch Personen an Kaufkandidaten und verworfenen Objekten." },
  ],
  blaettern: true,
  liste: async (a, f) => {
    const l = await listeAdressbuch(a, filterAus(f));
    return { ...seiteMitNummer({ ...l, eintraege: l.eintraege.map(eintragAus) }, "Einträgen"), fruehereAusgeblendet: l.fruehereAusgeblendet };
  },
  hole: async (a, id) => eintragAus(await holeAdressbuchEintrag(a, id)),
};
