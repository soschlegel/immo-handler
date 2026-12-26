// Arten „exposes“ und „energieausweise“ für REST und MCP (Paket „Exposé“): Angaben fürs Exposé lesen und ändern
// (damit ein Assistent den Beschreibungstext aus den Daten vorschlagen und eintragen kann – die App ruft dafür selbst
// keine KI auf), Energieausweis-Angaben am Gebäude. Fotos und Grundriss kommen über die vorhandenen Upload-Wege
// (Dokument an der Einheit, Kategorie FOTO bzw. GRUNDRISS). Das PDF erzeugt nur ein Mensch in der Web-Oberfläche.
// Kein Löschen.

import { z } from "zod";
import { datumZuEingabe } from "@/lib/datum";
import { EFFIZIENZKLASSEN, ENERGIEAUSWEIS_ARTEN, MERKMAL_SCHLUESSEL } from "@/lib/expose";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { aendereEnergieausweis, holeEnergieausweis, legeEnergieausweisAn, listeEnergieausweise } from "@/server/dienste/energieausweise";
import { holeExpose, listeExposes, speichereExpose, type ExposeAnsicht } from "@/server/dienste/expose";
import type { Art } from "./arten";
import { ergaenze, pruefeEingabe, zuDienstEingabe, type Felder } from "./eingabe";
import { seiteAusDienst } from "./seiten";
import { datum, mitAussenNamen, nachAussen, text, verlangeBaseVersion } from "./gemeinsam";

const texte = () => z.array(z.string(), { error: "Bitte eine Liste von Texten angeben." }).nullable().optional();

const EXPOSE_FELDER: Felder = {
  ueberschrift: text().describe("Überschrift des Exposés (höchstens 150 Zeichen); leer = Vorschlag der App."),
  beschreibung: text().describe("Objektbeschreibung, mehrzeilig; Leerzeile = neuer Absatz. Keine Angaben zu Mietern."),
  ausstattungText: text().describe("Ausstattung als Fließtext."),
  lageText: text().describe("Lage (Umgebung, Verkehr, Einkauf)."),
  sonstiges: text(),
  merkmale: z
    .array(z.enum(MERKMAL_SCHLUESSEL as [string, ...string[]]), { error: `Bitte eine Liste aus ${MERKMAL_SCHLUESSEL.join(", ")} angeben.` })
    .nullable()
    .optional()
    .describe(`Feste Ausstattungsmerkmale: ${MERKMAL_SCHLUESSEL.join(", ")}.`),
  freieMerkmale: texte().describe("Weitere Ausstattungspunkte (höchstens 30, je 100 Zeichen)."),
  kontaktName: text().describe("Kontakt fürs Exposé; leer = Vermieter-Angaben."),
  kontaktEmail: text(),
  kontaktTelefon: text(),
  rundgangUrl: text().describe("Link auf einen externen 3D-Rundgang, nur https; im PDF als Link und QR-Code."),
  titelbildId: text().describe("Id eines Fotos (Dokument FOTO an der Einheit); leer = erstes Foto."),
  grundrissId: text().describe("Id eines Grundrisses (Dokument GRUNDRISS an der Einheit); leer = neuester."),
  fotoReihenfolge: texte().describe("Ids der Fotos in der gewünschten Reihenfolge; fehlende folgen nach dem Hochladen."),
};
const EXPOSE_ANLEGEN_FELDER: Felder = { wohnungId: z.string({ error: "Bitte die Id der Einheit angeben." }), ...EXPOSE_FELDER };

const aussen = <T>(f: () => Promise<T>) => mitAussenNamen(f, nachAussen({}));

/** Bis 0.2.95 Felder des Exposés: Wer sie noch schickt, erfährt, wo sie jetzt stehen, statt nur „Unbekanntes Feld“. */
const IM_ANGEBOT = ["kaltmieteCent", "nebenkostenCent", "kautionCent", "freiAb"];
export const MELDUNG_IM_ANGEBOT = "Steht nicht mehr am Exposé, sondern im Angebot der Neuvermietung (liste_neuvermietungen, update_neuvermietung).";
function verlangeOhneAngebot(eingabe: unknown): void {
  const alte = typeof eingabe === "object" && eingabe !== null ? IM_ANGEBOT.filter((k) => k in eingabe) : [];
  if (alte.length) throw new EingabeFehler(Object.fromEntries(alte.map((k) => [k, MELDUNG_IM_ANGEBOT])), `${alte.join(", ")}: ${MELDUNG_IM_ANGEBOT}`);
}

const zeit = (d: Date | null) => (d ? d.toISOString() : null);

/** Ausgabe eines Exposés (Id = Id der Einheit). */
export function exposeAus(x: ExposeAnsicht) {
  const e = x.angaben;
  const a = x.energieausweis.angaben;
  return {
    id: x.wohnung.id,
    wohnungId: x.wohnung.id,
    version: e.version,
    vorhanden: e.version > 0,
    einheit: {
      art: x.wohnung.art,
      bezeichnung: x.wohnung.bezeichnung,
      lage: x.wohnung.lage,
      wohnflaecheQm: x.wohnung.wohnflaecheQm === null ? null : Number(x.wohnung.wohnflaecheQm),
      zimmer: x.wohnung.zimmer === null ? null : Number(x.wohnung.zimmer),
      grundstuecksflaecheQm: x.wohnung.grundstuecksflaecheQm === null ? null : Number(x.wohnung.grundstuecksflaecheQm),
      wohnobjekt: x.wohnung.wohnobjekt,
    },
    ueberschrift: e.ueberschrift,
    beschreibung: e.beschreibung,
    ausstattungText: e.ausstattungText,
    lageText: e.lageText,
    sonstiges: e.sonstiges,
    merkmale: e.merkmale,
    freieMerkmale: e.freieMerkmale,
    /** nur lesbar: Angebot der Neuvermietung; angebotQuelle VORSCHLAG = noch nie eine Neuvermietung, Werte aus früheren Angaben */
    angebotQuelle: x.angebot.quelle.toUpperCase(),
    neuvermietungId: x.angebot.neuvermietungId,
    kaltmieteCent: x.angebot.kaltmieteCent,
    nebenkostenCent: x.angebot.nebenkostenCent,
    kalteNebenkostenCent: x.angebot.kalteNebenkostenCent,
    heizkostenCent: x.angebot.heizkostenCent,
    haushaltsstromCent: x.angebot.haushaltsstromCent,
    kautionCent: x.angebot.kautionCent,
    freiAb: x.angebot.freiAb ? datumZuEingabe(x.angebot.freiAb) : null,
    kontaktName: e.kontaktName,
    kontaktEmail: e.kontaktEmail,
    kontaktTelefon: e.kontaktTelefon,
    rundgangUrl: e.rundgangUrl,
    titelbildId: e.titelbildId,
    grundrissId: e.grundrissId,
    fotoReihenfolge: e.fotoReihenfolge,
    geaendertAm: zeit(e.geaendertAm),
    fotos: x.fotos.map((f) => ({ id: f.id, titel: f.titel, mimeTyp: f.mimeTyp, titelbild: f.titelbild })),
    grundrisse: x.grundrisse.map((g) => ({ id: g.id, titel: g.titel, mimeTyp: g.mimeTyp, gewaehlt: g.gewaehlt })),
    energieausweis: {
      ort: x.energieausweis.ort,
      ortId: x.energieausweis.ortId,
      noetig: x.energieausweis.noetig,
      id: a?.id ?? null,
      fehlendePflichtangaben: x.energieausweis.fehlend,
    },
    vorschlaege: x.vorschlaege,
    erzeugt: x.erzeugte.map((d) => ({ id: d.id, titel: d.titel, erstelltAm: zeit(d.erstelltAm) })),
  };
}

export const exposes: Art = {
  name: "exposes",
  einzahl: "expose",
  bezeichnung: "Exposé einer Einheit (Id = Id der Einheit)",
  filter: [],
  anlegenFelder: EXPOSE_ANLEGEN_FELDER,
  aendernFelder: EXPOSE_FELDER,
  blaettern: true,
  liste: (a, f) =>
    seiteAusDienst(f, "Exposés", (b) => listeExposes(a, b), (e) => ({
      id: e.wohnungId,
      wohnungId: e.wohnungId,
      version: e.version,
      ueberschrift: e.ueberschrift,
      einheit: e.wohnung,
      geaendertAm: zeit(e.geaendertAm),
    })),
  hole: async (a, id) => exposeAus(await holeExpose(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    verlangeOhneAngebot(eingabe);
    const { wohnungId, ...daten } = pruefeEingabe(EXPOSE_ANLEGEN_FELDER, eingabe);
    await aussen(() => speichereExpose(a, wohnungId as string, 0, daten));
    return exposeAus(await holeExpose(a, wohnungId as string));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    verlangeOhneAngebot(eingabe);
    const daten = pruefeEingabe(EXPOSE_FELDER, eingabe);
    await aussen(() => speichereExpose(a, id, baseVersion, daten));
    return exposeAus(await holeExpose(a, id));
  },
  hinweisSchreiben:
    "Id = Id der Einheit; create_expose nur, solange get_expose vorhanden=false liefert. Nur übergebene Felder ändern sich. " +
    "Kaltmiete, Nebenkosten, Kaution und frei ab stehen im Angebot der Neuvermietung (update_neuvermietung) und sind hier nur lesbar. " +
    "Fotos und Grundriss über anfordern_dokument_upload bzw. upload_dokument mit wohnungId und kategorie FOTO bzw. GRUNDRISS (Titel = Bildunterschrift). " +
    "Energieausweis über create_/update_energieausweis. Das PDF erzeugt nur ein Mensch in der Web-Oberfläche.",
};

// ---------------------------------------------------------------------------
// Energieausweis
// ---------------------------------------------------------------------------

const AUSWEIS_FELDER: Felder = {
  liegtVor: z.boolean({ error: "Bitte true oder false angeben." }).nullable().optional().describe("false = Ausweis liegt noch nicht vor (dann keine weiteren Angaben)."),
  art: z
    .enum(ENERGIEAUSWEIS_ARTEN, { error: `Bitte ${ENERGIEAUSWEIS_ARTEN.join(" oder ")} angeben.` })
    .nullable()
    .optional()
    .describe("BEDARF (Energiebedarfsausweis) oder VERBRAUCH (Energieverbrauchsausweis)."),
  kennwert: z.number({ error: "Bitte eine Zahl ≥ 0 angeben." }).min(0).nullable().optional().describe("Endenergiebedarf bzw. -verbrauch in kWh/(m²·a), eine Nachkommastelle."),
  energietraeger: text().describe("Wesentlicher Energieträger der Heizung wie im Ausweis, z. B. Gas, Fernwärme."),
  baujahr: z.number({ error: "Bitte ein Jahr angeben." }).int().nullable().optional().describe("Baujahr laut Energieausweis."),
  effizienzklasse: z
    .enum(EFFIZIENZKLASSEN, { error: `Bitte eine von ${EFFIZIENZKLASSEN.join(", ")} angeben.` })
    .nullable()
    .optional(),
  gueltigBis: datum(),
  notiz: text(),
};
const AUSWEIS_ANLEGEN_FELDER: Felder = {
  wohnobjektId: text().describe("Gebäude = Wohnobjekt; genau eines von wohnobjektId und wohnungId; danach fest."),
  wohnungId: text().describe("Nur bei einer Einheit der Art HAUS (das Haus ist das Gebäude)."),
  ...AUSWEIS_FELDER,
};

interface AusweisRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  wohnobjektId: string | null;
  wohnungId: string | null;
  liegtVor: boolean;
  art: string | null;
  kennwert: { toString(): string } | null;
  energietraeger: string | null;
  baujahr: number | null;
  effizienzklasse: string | null;
  gueltigBis: Date | null;
  notiz: string | null;
}

export function energieausweisAus(a: AusweisRoh) {
  return {
    id: a.id,
    version: a.version,
    erstelltAm: a.erstelltAm.toISOString(),
    geaendertAm: a.geaendertAm.toISOString(),
    wohnobjektId: a.wohnobjektId,
    wohnungId: a.wohnungId,
    liegtVor: a.liegtVor,
    art: a.art,
    kennwert: a.kennwert === null ? null : Number(a.kennwert.toString()),
    energietraeger: a.energietraeger,
    baujahr: a.baujahr,
    effizienzklasse: a.effizienzklasse,
    gueltigBis: a.gueltigBis ? datumZuEingabe(a.gueltigBis) : null,
    notiz: a.notiz,
  };
}

export const energieausweise: Art = {
  name: "energieausweise",
  einzahl: "energieausweis",
  bezeichnung: "Energieausweis-Angaben eines Gebäudes (§ 87 GEG)",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Angaben dieses Wohnobjekts (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "Angaben dieser Einheit (nur Häuser, Id)." },
  ],
  anlegenFelder: AUSWEIS_ANLEGEN_FELDER,
  aendernFelder: AUSWEIS_FELDER,
  blaettern: true,
  liste: (a, f) =>
    seiteAusDienst(
      f,
      "Energieausweisen",
      (b) => listeEnergieausweise(a, { wohnobjektId: f.wohnobjekt as string | undefined, wohnungId: f.wohnung as string | undefined }, b),
      energieausweisAus,
    ),
  hole: async (a, id) => energieausweisAus(await holeEnergieausweis(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(AUSWEIS_ANLEGEN_FELDER, eingabe);
    return energieausweisAus(await aussen(() => legeEnergieausweisAn(a, zuDienstEingabe(daten))));
  },
  // Der Dienst ersetzt alle Angaben; fehlende Felder kommen aus dem gespeicherten Stand.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(AUSWEIS_FELDER, eingabe);
    const alles = ergaenze(AUSWEIS_FELDER, energieausweisAus(await holeEnergieausweis(a, id)), daten);
    return energieausweisAus(await aussen(() => aendereEnergieausweis(a, id, baseVersion, zuDienstEingabe(alles))));
  },
  hinweisSchreiben:
    "Pflichtangaben für Anzeigen nach § 87 GEG: art, kennwert, energietraeger, bei Wohngebäuden baujahr und effizienzklasse (wie im Ausweis). " +
    "Für Wohnungen gilt der Ausweis des Wohnobjekts, bei einem Haus der der Einheit. Löschen nur in der Web-Oberfläche.",
};
