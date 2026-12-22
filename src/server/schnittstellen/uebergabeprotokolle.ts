// Art „uebergabeprotokolle“ für REST und MCP (Paket „Protokoll über MCP“): lesen ab VIEWER; Entwurf anlegen und ändern
// mit Schreib-Key (z. B. ein KI-Assistent, der ein Papierprotokoll abschreibt). Räume (Zustand, Mängel als Beschreibung),
// Schlüssel und Zählerstände werden je Bereich als ganze Liste gesetzt. Fotos über den Upload-Weg (Ziel
// `uebergabeprotokollId`, MCP) bzw. REST `POST uebergabeprotokolle/{id}/fotos`. Unterschreiben, Abschließen, Verwerfen,
// Fotos entfernen und Löschen gibt es nur in der Web-Oberfläche: Der Assistent legt den Entwurf an; ein Mensch prüft und
// schließt ihn in der App ab. Außen: Datum „JJJJ-MM-TT“, Stände als Text mit Punkt (Eingabe auch als Zahl).

import { z } from "zod";
import { datumZuEingabe } from "@/lib/datum";
import { RAUM_ZUSTAENDE, UEBERGABE_ARTEN } from "@/lib/uebergabe";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { fuegeUebergabeFotoHinzu } from "@/server/dienste/uebergabe-dateien";
import {
  aendereUebergabeprotokoll,
  holeUebergabeprotokoll,
  legeUebergabeprotokollAn,
  listeUebergabeprotokolle,
} from "@/server/dienste/uebergabeprotokolle";
import type { Art } from "./arten";
import { leseUploadFormular } from "./dokument-upload";
import { feldnamenNachAussen, pruefeEingabe, type Felder } from "./eingabe";
import { jsonAntwort } from "./json-antwort";
import { seiteAusDienst } from "./seiten";

const MELDUNG_DATUM = "Bitte ein Datum als JJJJ-MM-TT angeben.";
const text = () => z.string({ error: "Bitte einen Text oder null angeben." }).nullable().optional();

const RAUM = z.strictObject({
  name: z.string({ error: "Bitte den Raum benennen." }).describe("z. B. Küche, Bad, Zimmer 1"),
  zustand: z
    .enum(RAUM_ZUSTAENDE, { error: `Bitte einen Zustand angeben: ${RAUM_ZUSTAENDE.join(", ")}.` })
    .describe("IN_ORDNUNG, GEBRAUCHSSPUREN oder MANGEL"),
  beschreibung: text().describe("Mängel und Anmerkungen zum Raum (Pflicht sinnvoll bei MANGEL)."),
  index: z
    .number()
    .int()
    .min(0)
    .nullable()
    .optional()
    .describe("Nur beim Ändern: bisheriger Index des Raums (aus get), damit seine Fotos beim Raum bleiben. Ohne: gleicher Name, sonst neuer Raum."),
});
const SCHLUESSEL = z.strictObject({
  art: z.string({ error: "Bitte die Art des Schlüssels angeben." }).describe("z. B. Haustür, Wohnungstür, Briefkasten"),
  anzahl: z.number({ error: "Bitte eine Anzahl angeben." }).int().min(0).max(99).describe("Einträge mit 0 entfallen."),
  notiz: text(),
});
const ZAEHLERANGABE = z.strictObject({
  zaehlerId: z.string({ error: "Bitte die Id des Zählers angeben." }).describe("Zähler der Wohnung (liste_zaehler mit wohnung)."),
  stand: z
    .union([z.string(), z.number()], { error: "Bitte den Stand als Zahl oder Text angeben, z. B. 12345.678." })
    .nullable()
    .describe("Höchstens drei Nachkommastellen; null = nicht abgelesen."),
  notiz: text().describe("Pflicht, wenn der Stand kleiner ist als der letzte frühere (Zählertausch)."),
});

const PROTOKOLL_FELDER: Felder = {
  datum: z.string({ error: MELDUNG_DATUM }).regex(/^\d{4}-\d{2}-\d{2}$/, MELDUNG_DATUM).optional().describe("Datum der Übergabe."),
  anwesende: text().describe("Anwesende, z. B. „Vera Vermieter, Anna Müller (Mieterin)“."),
  bemerkungen: text().describe("Vereinbarungen, Renovierung, Hinweise (bis 4000 Zeichen)."),
  raeume: z
    .array(RAUM, { error: "Bitte eine Liste von Räumen angeben." })
    .max(30)
    .optional()
    .describe("Ersetzt die ganze Raumliste. Ein Raum mit Fotos lässt sich nicht entfernen."),
  schluessel: z
    .array(SCHLUESSEL, { error: "Bitte eine Liste von Schlüsseln angeben." })
    .max(20)
    .optional()
    .describe("Ersetzt die ganze Schlüsselliste."),
  zaehlerangaben: z
    .array(ZAEHLERANGABE, { error: "Bitte eine Liste von Zählerständen angeben." })
    .max(100)
    .optional()
    .describe("Ersetzt alle Zählerstände des Entwurfs; nur Zähler der Wohnung. Zähler fehlen? Erst create_zaehler."),
  keineZaehler: z.boolean().optional().describe("true: die Wohnung hat keine Zähler (statt Zählerständen)."),
};
const ANLEGEN_FELDER: Felder = {
  mietverhaeltnisId: z.string({ error: "Bitte die Id des Mietverhältnisses angeben." }).describe("Mietverhältnis (liste_mietverhaeltnisse)."),
  art: z.enum(UEBERGABE_ARTEN, { error: "Bitte EINZUG oder AUSZUG angeben." }).describe("EINZUG oder AUSZUG"),
  ...PROTOKOLL_FELDER,
};

async function mitAussenNamen<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    if (fehler instanceof EingabeFehler && fehler.feldFehler.baseVersion) {
      const { baseVersion, ...rest } = fehler.feldFehler;
      throw new EingabeFehler({ ...rest, base_version: baseVersion }, fehler.message);
    }
    throw feldnamenNachAussen(fehler);
  }
}

type RaumAussen = z.output<typeof RAUM>;

/** Außen → Dienst: Stände als Text, Räume mit `herkunft` (Index, sonst gleicher Name eines noch nicht vergebenen Raums). */
function zuDienst(daten: Record<string, unknown>, alteRaeume: { name: string }[] = []): Record<string, unknown> {
  const aus: Record<string, unknown> = { ...daten };
  if (Array.isArray(daten.zaehlerangaben)) {
    aus.zaehlerangaben = (daten.zaehlerangaben as z.output<typeof ZAEHLERANGABE>[]).map((a) => ({
      ...a,
      stand: typeof a.stand === "number" ? String(a.stand) : a.stand,
    }));
  }
  if (Array.isArray(daten.raeume)) {
    const raeume = daten.raeume as RaumAussen[];
    const vergeben = new Set(raeume.flatMap((r) => (typeof r.index === "number" ? [r.index] : [])));
    aus.raeume = raeume.map(({ index, ...r }) => {
      if (typeof index === "number") return { ...r, herkunft: index };
      const gleich = alteRaeume.findIndex((alt, i) => !vergeben.has(i) && alt.name.trim().toLowerCase() === r.name.trim().toLowerCase());
      if (gleich >= 0) vergeben.add(gleich);
      return { ...r, herkunft: gleich >= 0 ? gleich : null };
    });
  }
  return aus;
}

const tag = (d: Date | null) => (d ? datumZuEingabe(d) : null);

type ProtokollRoh = Awaited<ReturnType<typeof holeUebergabeprotokoll>>;

/** Protokoll ohne Bilddaten: Räume mit Index (Fotos über raumIndex), Unterschriften nur Name und „vorhanden“. */
export function protokollAus(p: ProtokollRoh) {
  const foto = (f: ProtokollRoh["fotos"][number]) => ({
    id: f.id,
    raumIndex: f.raumIndex,
    beschriftung: f.beschriftung,
    dateiname: f.dateiname,
    mimeTyp: f.mimeTyp,
    groesse: f.groesse,
  });
  return {
    id: p.id,
    version: p.version,
    erstelltAm: p.erstelltAm.toISOString(),
    geaendertAm: p.geaendertAm.toISOString(),
    mietverhaeltnisId: p.mietverhaeltnisId,
    art: p.art,
    status: p.status,
    datum: tag(p.datum),
    anwesende: p.anwesende,
    bemerkungen: p.bemerkungen,
    schluessel: p.schluessel,
    raeume: p.raeume.map((r, index) => ({ index, ...r })),
    keineZaehler: p.keineZaehler,
    zaehlerangaben: p.zaehlerangaben,
    zaehlerstaende: p.staende.map((s) => ({ id: s.id, zaehlerId: s.zaehlerId, datum: tag(s.datum), stand: s.stand, notiz: s.notiz })),
    fotos: p.fotos.map(foto),
    unterschriftVermieter: { name: p.unterschriftVermieterName, vorhanden: !!p.unterschriftVermieterSha },
    unterschriftMieter: { name: p.unterschriftMieterName, vorhanden: !!p.unterschriftMieterSha },
    papierUnterschrift: p.papierUnterschriftHinweis
      ? { am: tag(p.papierUnterschriftAm), hinweis: p.papierUnterschriftHinweis, dokumentId: p.papierDokument?.id ?? null }
      : null,
    eingetragenPerKey: p.perKey ? { anzahl: p.perKey.anzahl, zuletzt: p.perKey.zuletzt.toISOString() } : null,
    abgeschlossenAm: p.abgeschlossenAm?.toISOString() ?? null,
    dokumentId: p.dokumentId,
  };
}

/** REST: Foto als multipart/form-data (Datei im Feld „datei“, optional raumIndex, beschriftung). */
async function fotoAusFormular(request: Request) {
  const form = await leseUploadFormular(request);
  const fehler: Record<string, string> = {};
  const angaben: Record<string, string> = {};
  const dateien: File[] = [];
  for (const [name, wert] of form.entries()) {
    if (name === "datei" && typeof wert !== "string") dateien.push(wert);
    else if ((name === "raumIndex" || name === "beschriftung") && typeof wert === "string" && !(name in angaben)) angaben[name] = wert;
    else fehler[name] = "Unbekanntes oder doppeltes Feld.";
  }
  if (dateien.length !== 1) fehler.datei = "Bitte genau ein Foto im Feld „datei“ senden.";
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler);
  return { angaben, datei: { name: dateien[0].name ?? "", inhalt: new Uint8Array(await dateien[0].arrayBuffer()) } };
}

export const uebergabeprotokolle: Art = {
  name: "uebergabeprotokolle",
  einzahl: "uebergabeprotokoll",
  bezeichnung: "Übergabeprotokoll",
  filter: [{ name: "mietverhaeltnis", typ: "id", beschreibung: "Protokolle dieses Mietverhältnisses (Id). Pflicht." }],
  anlegenFelder: ANLEGEN_FELDER,
  aendernFelder: PROTOKOLL_FELDER,
  blaettern: true,
  hinweisSchreiben:
    "Nur Entwürfe: Der Assistent legt den Entwurf an; ein Mensch prüft und schließt ihn in der App ab. Abschließen, " +
    "Unterschreiben, Fotos entfernen, Verwerfen und Löschen gibt es hier nicht. raeume, schluessel und zaehlerangaben " +
    "ersetzen jeweils die ganze Liste. Fotos: anfordern_dokument_upload/upload_dokument mit uebergabeprotokollId.",
  liste: async (a, f) => {
    const mv = f.mietverhaeltnis;
    if (typeof mv !== "string" || !mv) {
      throw new EingabeFehler({ mietverhaeltnis: "Bitte den Filter mietverhaeltnis angeben." }, "Bitte den Filter mietverhaeltnis angeben.");
    }
    return seiteAusDienst(f, "Übergabeprotokollen", (b) => listeUebergabeprotokolle(a, mv, b), (p) => ({
      id: p.id,
      version: p.version,
      erstelltAm: p.erstelltAm.toISOString(),
      geaendertAm: p.geaendertAm.toISOString(),
      mietverhaeltnisId: p.mietverhaeltnisId,
      art: p.art,
      status: p.status,
      datum: tag(p.datum),
      abgeschlossenAm: p.abgeschlossenAm?.toISOString() ?? null,
      fotos: p._count.fotos,
      zaehlerstaende: p._count.staende,
      eingetragenPerKey: !!p.perKey,
    }));
  },
  hole: async (a, id) => protokollAus(await holeUebergabeprotokoll(a, id)),
  // Legt nur einen Entwurf an, gleich mit allen übergebenen Inhalten (ohne raeume: Vorschlag aus der Zimmerzahl).
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { mietverhaeltnisId, ...daten } = pruefeEingabe(ANLEGEN_FELDER, eingabe);
    const p = await mitAussenNamen(() => legeUebergabeprotokollAn(a, mietverhaeltnisId as string, zuDienst(daten)));
    return protokollAus(await holeUebergabeprotokoll(a, p.id));
  },
  // Nur Entwürfe; fehlende Teile bleiben. Ein abgeschlossenes Protokoll ist unveränderlich (Fehler vom Dienst).
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    if (baseVersion === undefined || baseVersion === null) {
      throw new EingabeFehler({ base_version: "Pflichtfeld: die zuletzt gelesene Version." });
    }
    const daten = pruefeEingabe(PROTOKOLL_FELDER, eingabe);
    const alt = daten.raeume ? (await holeUebergabeprotokoll(a, id)).raeume : [];
    await mitAussenNamen(() => aendereUebergabeprotokoll(a, id, baseVersion, zuDienst(daten, alt)));
    return protokollAus(await holeUebergabeprotokoll(a, id));
  },
  unterpfade: {
    fotos: {
      POST: async (a, id, request) => {
        verlangeSchreiben(a); // vor dem Lesen des Rumpfs
        const { angaben, datei } = await fotoAusFormular(request);
        const r = await mitAussenNamen(() => fuegeUebergabeFotoHinzu(a, id, datei, angaben, { via: "rest" }));
        return jsonAntwort({ uebergabeprotokollId: id, version: r.version, foto: r.foto }, 201);
      },
    },
  },
};
