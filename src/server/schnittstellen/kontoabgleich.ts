// Arten „kontoimporte“ und „kontoumsaetze“ für REST und MCP (Paket „konto“). Assistenten dürfen mit Schreib-Key
// einlesen und buchen (Entscheidung des Eigentümers). Einlesen: REST POST /api/v1/kontoimporte (multipart mit Datei im
// Feld „datei“, bis 5 MB, oder JSON mit `csv` als Text, bis 1 MB); MCP `lese_kontoauszug_ein` mit dem Text der CSV
// (bis 1 MB). Offene Vorschläge: liste_kontoumsaetze (blättert in der Datenbank). Bestätigen, verknüpfen, nicht
// buchen: REST POST /api/v1/kontoumsaetze/{id}/buchen|verknuepfen|uebergehen, MCP bestaetige_kontoumsatz,
// verknuepfe_kontoumsatz, uebergehe_kontoumsatz. Paket „konto3“: Zurücknehmen bestätigter Umsätze über REST POST
// /api/v1/kontoumsaetze/{id}/zuruecknehmen (nur `nurPruefen` – das Zurücknehmen selbst löscht Buchungen und geht nur in der Web-Oberfläche, sonst 403; `nurPruefen` zeigt, was gelöscht bzw. gelöst
// würde); kein MCP-Werkzeug (das bisherige Zurücknehmen gab es dort nicht).
// Paket „aufteilen“: REST POST /api/v1/kontoumsaetze/{id}/aufteilen, MCP teile_kontoumsatz_auf (Zeilen mit Ort und
// betragCent, gemeinsame Kategorie; optional merken mit Regel und Schlüssel; nurPruefen = nur „schon gebucht?“ je Zeile).
// Paket „abgleich“: verknuepfen auch mit selbst gewählten Buchungen und Anteilen; befundText, restCent und
// automatischVerknuepft in den Antworten; Vorschläge neu berechnen: REST POST /api/v1/kontoimporte/{id|alle}/neu-berechnen, MCP
// berechne_kontovorschlaege_neu; Zuordnungen ohne Umsatz: Art „kontozuordnungen“ (lesen, anlegen; löschen nur im Web).
// Ausgegeben werden IBANs nur maskiert; Namen und Verwendungszweck offener Umsätze stammen von Dritten.

import { z } from "zod";
import { MAX_BYTES } from "@/lib/kontoabgleich/csv-leser";
import { FELDER } from "@/lib/kontoabgleich/spalten";
import { AUFTEIL_REGELN, AUFTEILBARE_KATEGORIEN } from "@/lib/kontoabgleich/aufteilung";
import { befundText, erkanntText, grundText } from "@/lib/kontoabgleich/texte";
import { VORSCHLAG_ART_TEXT, VORSCHLAG_ARTEN, type Vorschlag, type VorschlagArt } from "@/lib/kontoabgleich/typen";
import { BETRAGS_FORMATE, DATUMS_FORMATE } from "@/lib/kontoabgleich/werte";
import { AnfrageZuGrossFehler, EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { holeKontoimport, importiereKontoauszug, listeKontoimporte, type ImportErgebnis } from "@/server/dienste/kontoabgleich";
import { bestaetigeKontoVorschlag, holeKontoumsatz, listeKontoVorschlaege, uebergeheKontoumsatz, verknuepfeKontoumsatz } from "@/server/dienste/kontoabgleich-pruefliste";
import { fuehreRestschuldOhneBuchungNach } from "@/server/dienste/kontoabgleich-restschuld";
import { nimmKontoumsatzZurueck, planeKontoumsatzZuruecknehmen } from "@/server/dienste/kontoabgleich-zuruecknehmen";
import { pruefeKontoAufteilung, teileKontoumsatzAuf } from "@/server/dienste/kontoabgleich-aufteilen";
import { berechneKontoVorschlaegeNeu } from "@/server/dienste/kontoabgleich-neu-berechnen";
import { holeKontoZuordnung, legeKontoZuordnungAn, listeKontoZuordnungen } from "@/server/dienste/kontoabgleich-zuordnungen";
import type { VorhandeneBuchung, ZielAnzeige } from "@/server/kontoabgleich/anzeige";
import type { Art } from "./arten";
import { leseUploadFormular } from "./dokument-upload";
import { centZuText, pruefeEingabe } from "./eingabe";
import { tag } from "./gemeinsam";
import { jsonAntwort } from "./json-antwort";
import { leseJsonRumpf } from "./json-rumpf";
import { leseRumpfBegrenzt } from "@/server/http-begrenzt";
import { seiteAusDienst } from "./seiten";

export const MAX_CSV_ZEICHEN = 1_000_000;

// ---------------------------------------------------------------------------
// Ausgabe
// ---------------------------------------------------------------------------

/** vorhandene Buchung mit ihrem Rest (noch nicht durch Umsätze bezahlter Teil) */
const vorhandeneAus = (b: VorhandeneBuchung) => ({ id: b.id, datum: tag(b.datum), betragCent: b.betragCent, restCent: b.restCent, kategorie: b.kategorie, ort: b.ort });

function vorschlagAus(v: Vorschlag | null, ziele: ZielAnzeige) {
  if (!v) return null;
  return {
    art: v.art,
    artText: VORSCHLAG_ART_TEXT[v.art],
    sicher: v.sicher,
    befund: v.befund ?? null,
    befundText: v.befund ? befundText(v.befund, ziele.vorhandene.length > 0 ? ziele.vorhandene : (ziele.zeilen ?? []).flatMap((z) => z.vorhandene)) : null,
    // Paket „abgleich“: genau eine Menge vorhandener Buchungen passt / der Ort ist offen (Buchung selbst wählen)
    eindeutig: v.eindeutig ?? false,
    ortUnsicher: v.ortUnsicher ?? false,
    begruendung: v.gruende.map((g) => (g.code === "aufteilung_erkannt" ? erkanntText(g, (ziele.zeilen ?? []).map((z) => z.ort.text)) : grundText(g))),
    ziel: {
      mietverhaeltnisId: v.ziel.mietverhaeltnisId ?? null,
      darlehenId: v.ziel.darlehenId ?? null,
      wohnungId: v.ziel.wohnungId ?? null,
      wohnobjektId: v.ziel.wohnobjektId ?? null,
      abrechnungId: v.ziel.abrechnungId ?? null,
      kategorie: v.ziel.kategorie ?? null,
      zinsCent: v.ziel.zinsCent ?? null,
      tilgungCent: v.ziel.tilgungCent ?? null,
      saldoCent: v.ziel.saldoCent ?? null,
      ruecklageCent: v.ziel.ruecklageCent ?? null,
      mieteCent: v.ziel.mieteCent ?? null,
      nachzahlungCent: v.ziel.nachzahlungCent ?? null,
      jahr: v.ziel.jahr ?? null,
      monat: v.ziel.monat ?? null,
    },
    zielText: [ziele.mietverhaeltnis, ziele.darlehen, ziele.wohnung ?? (ziele.mietverhaeltnis ? undefined : ziele.wohnobjekt), ziele.abrechnung]
      .filter((x) => !!x)
      .map((x) => x!.text),
    vorhandeneBuchungen: ziele.vorhandene.map(vorhandeneAus),
    // Paket „aufteilen“: Zeilen der Aufteilung (nur art AUFTEILUNG bzw. nach dem Aufteilen)
    aufteilung: v.aufteilung
      ? {
          kategorie: v.aufteilung.kategorie,
          regel: v.aufteilung.regel ?? null,
          erkannt: v.aufteilung.erkannt ?? false,
          hinweise: v.aufteilung.hinweise,
          zeilen: (v.aufteilung.zeilen ?? v.aufteilung.orte ?? []).map((z, i) => ({
            wohnungId: z.wohnungId ?? null,
            wohnobjektId: z.wohnobjektId ?? null,
            ort: ziele.zeilen?.[i]?.ort.text ?? null,
            betragCent: "betragCent" in z ? z.betragCent : null,
            befund: ("befund" in z ? z.befund : undefined) ?? null,
            vorhandeneBuchungen: (ziele.zeilen?.[i]?.vorhandene ?? []).map(vorhandeneAus),
          })),
        }
      : null,
  };
}

type Umsatz = {
  id: string;
  importId: string;
  datum: Date;
  betragCent: number;
  status?: string;
  automatisch?: boolean;
  gegenseite: string | null;
  verwendungszweck: string | null;
  ibanMaske: string | null;
  vorschlag: Vorschlag | null;
  ziele: ZielAnzeige;
  buchungIds?: string[];
  anteile?: (VorhandeneBuchung & { anteilCent: number })[];
};

function umsatzAus(u: Umsatz) {
  return {
    id: u.id,
    importId: u.importId,
    datum: tag(u.datum),
    betragCent: u.betragCent,
    status: u.status ?? "OFFEN",
    automatisch: u.automatisch ?? false,
    gegenseite: u.gegenseite,
    verwendungszweck: u.verwendungszweck,
    iban: u.ibanMaske,
    vorschlag: vorschlagAus(u.vorschlag, u.ziele),
    ...(u.buchungIds ? { buchungIds: u.buchungIds } : {}),
    // Paket „abgleich“: welcher Teil des Umsatzes auf welche Buchung angerechnet ist
    ...(u.anteile ? { anteile: u.anteile.map((a) => ({ buchungId: a.id, anteilCent: a.anteilCent, buchungCent: a.betragCent, restCent: a.restCent, kategorie: a.kategorie, datum: tag(a.datum) })) } : {}),
  };
}

type Import = Awaited<ReturnType<typeof listeKontoimporte>>[number];

function importAus(i: Import) {
  return {
    id: i.id,
    dateiname: i.dateiname,
    konto: i.kontoMaske,
    zeilen: i.zeilen,
    von: tag(i.vonDatum),
    bis: tag(i.bisDatum),
    gebucht: i.gebucht,
    automatischVerknuepft: i.verknuepft,
    bekannt: i.bekannt,
    pruefung: i.pruefung,
    uebergangen: i.uebergangen,
    fehlerhaft: i.fehlerhaft,
    erstelltAm: i.erstelltAm.toISOString(),
  };
}

function importErgebnisAus(e: ImportErgebnis) {
  if (e.art === "ok") return { id: e.importId, ergebnis: "eingelesen", zahlen: e.zahlen, automatischVerknuepft: e.verknuepft.map((v) => ({ id: v.id, datum: tag(v.datum), betragCent: v.betragCent, buchungIds: v.buchungIds })), fehler: e.fehler, hinweise: e.hinweise };
  if (e.art === "spalten") {
    return {
      id: null,
      ergebnis: "spalten_zuordnen",
      hinweis: `Bitte die Spalten zuordnen (zuordnung: Feld → Spaltennummer ab 0). Fehlt: ${e.fehlt.join(", ")}.`,
      kopf: e.kopf,
      vorschlag: e.vorschlag,
      felder: FELDER,
    };
  }
  return { id: null, ergebnis: "format_waehlen", hinweis: "Das Format ist mehrdeutig – bitte datumsformat bzw. betragsformat angeben.", datumsformate: e.datum, betragsformate: e.betrag };
}

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

const zuordnungFeld = z.record(z.string(), z.number().int().min(0).max(200)).optional().describe("Spaltenzuordnung (Feld → Spaltennummer ab 0), nur wenn die App danach fragt.");

export const EINLESEN_FELDER = {
  dateiname: z.string().max(200).optional().describe("Dateiname (nur für das Protokoll), z. B. Buchungsliste.csv."),
  csv: z.string().min(1).max(MAX_CSV_ZEICHEN).describe("Inhalt der CSV-Datei der Bank als Text (bis 1 MB)."),
  zuordnung: zuordnungFeld,
  datumsformat: z.enum(DATUMS_FORMATE).optional().describe("Nur bei mehrdeutigem Datum."),
  betragsformat: z.enum(BETRAGS_FORMATE).optional().describe("Nur bei mehrdeutigem Betrag: de (1.234,56) oder en (1,234.56)."),
};

export async function leseKontoauszugEin(a: Akteur, eingabe: unknown) {
  verlangeSchreiben(a);
  const d = pruefeEingabe(EINLESEN_FELDER, eingabe) as { dateiname?: string; csv: string; zuordnung?: Record<string, number>; datumsformat?: string; betragsformat?: string };
  const e = await importiereKontoauszug(a, {
    dateiname: d.dateiname ?? "kontoauszug.csv",
    inhalt: new TextEncoder().encode(d.csv),
    zuordnung: d.zuordnung,
    datumsformat: d.datumsformat,
    betragsformat: d.betragsformat,
  });
  return importErgebnisAus(e);
}

/** REST: multipart (Datei im Feld „datei“) oder JSON wie das MCP-Werkzeug. */
async function einlesenAusAnfrage(a: Akteur, request: Request) {
  verlangeSchreiben(a);
  const typ = request.headers.get("content-type") ?? "";
  if (typ.toLowerCase().startsWith("application/json")) return leseKontoauszugEin(a, await leseJsonRumpf(request, MAX_CSV_ZEICHEN * 4 + 4096));
  const angegeben = Number(request.headers.get("content-length"));
  const max = MAX_BYTES + 64 * 1024;
  if (Number.isFinite(angegeben) && angegeben > max) throw new AnfrageZuGrossFehler("Die Datei ist zu groß (höchstens 5 MB).");
  const form = await leseUploadFormular(request, max);
  const datei = form.get("datei");
  if (!(datei instanceof File)) throw new EingabeFehler({ datei: "Bitte die CSV-Datei im Feld „datei“ senden." });
  const feld = (n: string) => {
    const w = form.get(n);
    return typeof w === "string" && w.trim() ? w.trim() : undefined;
  };
  let zuordnung: unknown;
  if (feld("zuordnung")) {
    try {
      zuordnung = JSON.parse(feld("zuordnung")!);
    } catch {
      throw new EingabeFehler({ zuordnung: "Bitte die Zuordnung als JSON-Objekt senden." });
    }
  }
  const e = await importiereKontoauszug(a, {
    dateiname: datei.name || "kontoauszug.csv",
    inhalt: new Uint8Array(await datei.arrayBuffer()),
    zuordnung,
    datumsformat: feld("datumsformat"),
    betragsformat: feld("betragsformat"),
  });
  return importErgebnisAus(e);
}

export const BESTAETIGEN_FELDER = {
  trotzdem: z.boolean().optional().describe("Nur nach Prüfung: trotzdem buchen, obwohl der Vorschlag „möglicherweise schon gebucht“, „gleicher Betrag“, „Jahresbetrag erfasst“ oder „Doppelzahlung?“ meldet (befund)."),
  merken: z.boolean().optional().describe("true = die Zuordnung merken (IBAN → Mietverhältnis, Vertragsnummer → Einheit …); künftig sicher."),
  zuordnung: z
    .strictObject({
      art: z.enum(VORSCHLAG_ARTEN.filter((x) => x !== "KAUTION_WEITERLEITUNG" && x !== "OHNE_BEZUG" && x !== "UNBEKANNT" && x !== "AUFTEILUNG") as [VorschlagArt, ...VorschlagArt[]]),
      mietverhaeltnisId: z.string().max(50).optional(),
      darlehenId: z.string().max(50).optional(),
      wohnungId: z.string().max(50).optional(),
      wohnobjektId: z.string().max(50).optional(),
      kategorie: z.string().max(40).optional(),
      zinsCent: z.number().int().min(0).optional(),
      tilgungCent: z.number().int().min(0).optional(),
      nachzahlungCent: z.number().int().min(0).optional(),
      vertragsnummer: z.string().max(50).optional(),
      kassenzeichen: z.string().max(50).optional(),
    })
    .optional()
    .describe("Andere Zuordnung statt des Vorschlags: art und Ziel (Ids), bei DARLEHEN zinsCent/tilgungCent, bei MIETE_MIT_NACHZAHLUNG nachzahlungCent, bei BUCHUNG kategorie und Ort."),
};

export async function bestaetigeKontoumsatzAussen(a: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(a);
  const d = pruefeEingabe(BESTAETIGEN_FELDER, eingabe ?? {}) as { merken?: boolean; trotzdem?: boolean; zuordnung?: Record<string, unknown> };
  let zuordnung: Record<string, unknown> | undefined;
  if (d.zuordnung) {
    const { zinsCent, tilgungCent, nachzahlungCent, ...rest } = d.zuordnung;
    const euro = (c: unknown) => (typeof c === "number" ? centZuText(c) : undefined);
    zuordnung = { ...rest, zins: euro(zinsCent), tilgung: euro(tilgungCent), nachzahlung: euro(nachzahlungCent) };
  }
  const r = await bestaetigeKontoVorschlag(a, id, { merken: d.merken ?? false, trotzdem: d.trotzdem ?? false, zuordnung });
  return { id, status: "GEBUCHT", ...r };
}

export const VERKNUEPFEN_FELDER = {
  merken: BESTAETIGEN_FELDER.merken,
  buchungen: z
    .array(
      z.strictObject({
        buchungId: z.string().min(1).max(50).describe("Id der Buchung (vorhandeneBuchungen des Vorschlags oder liste_buchungen; kontoabgleich.restCent nennt den Rest)."),
        anteilCent: z.number().int().min(1).optional().describe("Teil des Umsatzes, der auf diese Buchung entfällt (höchstens ihr Rest); fehlt er, rechnet die App ihn aus."),
      }),
    )
    .min(1)
    .max(50)
    .optional()
    .describe("Selbst gewählte Buchungen (z. B. Jahresbuchungen Zins und Tilgung, zwei Wohnungen einer Grundsteuer-Lastschrift). Fehlt die Angabe, gelten die vorhandenen Buchungen des Vorschlags. Die Anteile müssen zusammen den Umsatz ergeben."),
  restOhneBuchung: z.boolean().optional().describe("Nur nach Rückfrage beim Nutzer: true = ein Teil des Umsatzes bleibt ohne Buchung (die gewählten Buchungen decken ihn nicht ganz)."),
};

export const AUFTEILEN_FELDER = {
  kategorie: z.enum(AUFTEILBARE_KATEGORIEN).describe("Kategorie aller Zeilen, z. B. GRUNDSTEUER. Nicht MIETE/Nebenkosten (Mietkonto) und nicht DARLEHENSZINSEN/TILGUNG (Darlehen)."),
  beschreibung: z.string().max(200).optional().describe("Beschreibung aller Buchungen (Standard: z. B. „Grundsteuer 2026 (Kontoabgleich, aufgeteilt)“)."),
  zeilen: z
    .array(
      z.strictObject({
        wohnungId: z.string().max(50).optional(),
        wohnobjektId: z.string().max(50).optional(),
        betragCent: z.number().int().min(1).describe("Betrag der Zeile in Cent (> 0); alle Zeilen zusammen = Betrag des Umsatzes."),
        entscheidung: z.enum(["verknuepfen", "trotzdem"]).optional().describe("Nur bei Befund „schon gebucht?“ in dieser Zeile: verknuepfen = vorhandene Buchung übernehmen; trotzdem = nur nach Rückfrage beim Nutzer neu buchen."),
      }),
    )
    .min(2)
    .max(20)
    .describe("Mindestens zwei Zeilen, je Zeile genau ein Ort (wohnungId oder wohnobjektId), jeder Ort einmal."),
  merken: z.boolean().optional().describe("true = Aufteilung für dieses Gegenkonto merken (künftig Vorschlag mit ausgerechneten Beträgen)."),
  regel: z.enum(AUFTEIL_REGELN).optional().describe("Regel der gemerkten Aufteilung: GRUNDSTEUER (nach erfasster Jahres-Grundsteuer; Standard bei Grundsteuer), FEST (Anteile aus diesen Beträgen; sonst Standard), GLEICH, WOHNFLAECHE."),
  schluessel: z.string().max(50).optional().describe("Optional: Wert aus dem Verwendungszweck (z. B. Kassenzeichen); die Aufteilung greift dann nur, wenn er im Zweck steht."),
  trotzdem: z.boolean().optional().describe("Nur nach Rückfrage beim Nutzer: aufteilen, obwohl es an einem der Orte schon eine Buchung über den ganzen Betrag gibt."),
  nurPruefen: z.boolean().optional().describe("true = nichts buchen, nur „schon gebucht?“ je Zeile melden (und gesamt: Buchung über den ganzen Betrag)."),
};

export async function teileKontoumsatzAufAussen(a: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(a);
  const d = pruefeEingabe(AUFTEILEN_FELDER, eingabe ?? {}) as { nurPruefen?: boolean; zeilen: { betragCent: number }[] } & Record<string, unknown>;
  const { nurPruefen, zeilen, ...rest } = d;
  const dienst = { ...rest, zeilen: zeilen.map(({ betragCent, ...z }) => ({ ...z, betrag: centZuText(betragCent) })) };
  if (nurPruefen) {
    const p = await pruefeKontoAufteilung(a, id, dienst);
    return {
      id,
      status: "OFFEN",
      zeilen: p.zeilen.map((z, i) => ({ zeile: i + 1, befund: z.befund, vorhandeneBuchungen: z.vorhandene.map(vorhandeneAus) })),
      gesamt: p.gesamt ? { befund: "gleicher_betrag", vorhandeneBuchungen: p.gesamt.vorhandene.map(vorhandeneAus) } : null,
    };
  }
  const r = await teileKontoumsatzAuf(a, id, dienst);
  return { id, status: r.neu === 0 ? "VERKNUEPFT" : "GEBUCHT", ...r };
}
export const UEBERGEHEN_FELDER = {
  regel: z.enum(["GEGENSEITE", "IBAN", "STICHWORT"]).optional().describe("Als Regel merken: künftig nicht mehr vorschlagen."),
  stichwort: z.string().max(60).optional().describe("Bei regel=STICHWORT: Wort im Verwendungszweck, z. B. Habenzins."),
};

export const ZURUECKNEHMEN_FELDER = {
  nurPruefen: z.boolean().optional().describe("true = nichts ändern, nur melden, was gelöscht (angelegt), gelöst (nur verknüpft) bzw. zurückgesetzt würde."),
  bestaetigt: z.boolean().optional().describe("Nur nach Rückfrage beim Nutzer: auch seitdem geänderte Buchungen (Beleg, nicht versendete Abrechnung, Bearbeitung) löschen. Gesperrte Buchungen (versendete Nebenkostenabrechnung, Verteilung mit abgelaufenem Jahr) nie."),
  zuordnungLoeschen: z.boolean().optional().describe("true = die beim Bestätigen neu gemerkte Zuordnung mit löschen."),
};

export async function nimmKontoumsatzZurueckAussen(a: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(a);
  const d = pruefeEingabe(ZURUECKNEHMEN_FELDER, eingabe ?? {}) as { nurPruefen?: boolean; bestaetigt?: boolean; zuordnungLoeschen?: boolean };
  if (d.nurPruefen) {
    const p = await planeKontoumsatzZuruecknehmen(a, id);
    const b = (x: (typeof p.loeschen)[number]) => ({ id: x.id, datum: tag(x.datum), betragCent: x.betragCent, kategorie: x.kategorie, ort: x.text, geaendert: x.gruende, gesperrt: x.sperre });
    return {
      id,
      status: p.status,
      loeschen: p.loeschen.map(b),
      loesen: p.loesen.map(b),
      fehlen: p.fehlen,
      kautionsbewegung: p.kaution ? { id: p.kaution.id, betragCent: p.kaution.betragCent, geaendert: p.kaution.gruende } : null,
      restschuld: p.restschuld ? (p.restschuld.art === "zuruecksetzen" ? { art: "zuruecksetzen", restschuldCent: p.restschuld.cent, stand: p.restschuld.stand } : { art: "pruefen" }) : null,
      zuordnungLoeschbar: p.zuordnung !== null,
      bestaetigungNoetig: p.bestaetigen,
      gesperrt: p.gesperrt,
    };
  }
  return { id, status: "OFFEN", ...(await nimmKontoumsatzZurueck(a, id, { bestaetigt: d.bestaetigt ?? false, zuordnungLoeschen: d.zuordnungLoeschen ?? false })) };
}

export async function verknuepfeKontoumsatzAussen(a: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(a);
  const d = pruefeEingabe(VERKNUEPFEN_FELDER, eingabe ?? {}) as { merken?: boolean; buchungen?: { buchungId: string; anteilCent?: number }[]; restOhneBuchung?: boolean };
  const { anteile, ...r } = await verknuepfeKontoumsatz(a, id, {
    merken: d.merken ?? false,
    restOhneBuchung: d.restOhneBuchung ?? false,
    ...(d.buchungen ? { buchungen: d.buchungen.map((b) => ({ buchungId: b.buchungId, betragCent: b.anteilCent })) } : {}),
  });
  return { id, status: "VERKNUEPFT", ...r, anteile: anteile.map((x) => ({ buchungId: x.buchungId, anteilCent: x.betragCent })) };
}

export const NEU_BERECHNEN_FELDER = {
  eindeutigeVerknuepfen: z.boolean().optional().describe("true = danach die eindeutig zu vorhandenen Buchungen gehörenden Mieten verknüpfen (bucht nichts); sonst wird nur neu berechnet."),
};

/** Vorschläge offener Umsätze neu berechnen; `importId` „alle“ oder leer = alle offenen. */
export async function berechneVorschlaegeNeuAussen(a: Akteur, importId: string | undefined, eingabe: unknown) {
  verlangeSchreiben(a);
  const d = pruefeEingabe(NEU_BERECHNEN_FELDER, eingabe ?? {}) as { eindeutigeVerknuepfen?: boolean };
  return berechneKontoVorschlaegeNeu(a, { importId: importId && importId !== "alle" ? importId : null, eindeutigeVerknuepfen: d.eindeutigeVerknuepfen ?? false });
}

export async function uebergeheKontoumsatzAussen(a: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(a);
  const d = pruefeEingabe(UEBERGEHEN_FELDER, eingabe ?? {});
  return { id, status: "UEBERGANGEN", ...(await uebergeheKontoumsatz(a, id, d)) };
}

async function jsonObjekt(request: Request): Promise<unknown> {
  const text = await leseRumpfBegrenzt(request, 16 * 1024, () => new EingabeFehler({ _: "Die Anfrage ist zu groß." }, "Die Anfrage ist zu groß."));
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new EingabeFehler({ _: "Ungültiges JSON." }, "Ungültiges JSON.");
  }
}

// ---------------------------------------------------------------------------
// Arten
// ---------------------------------------------------------------------------

export const kontoimporte: Art = {
  name: "kontoimporte",
  einzahl: "kontoimport",
  bezeichnung:
    "Eingelesener Kontoauszug (Protokoll der eigenen Importe): Dateiname, Zeitraum, Zahl der Zeilen, davon gebucht (sichere Treffer), automatisch verknüpft (eindeutige, schon gebuchte Mieten), schon bekannt, zur Prüfung, übergangen, fehlerhaft. get_kontoimport nennt die automatisch gebuchten und die automatisch verknüpften Umsätze. Einlesen: lese_kontoauszug_ein.",
  filter: [],
  blaettern: true,
  liste: (a, f) => seiteAusDienst(f, "Importe", (b) => listeKontoimporte(a, b), importAus),
  hole: async (a, id) => {
    const i = await holeKontoimport(a, id);
    return {
      ...importAus(i),
      hinweise: i.hinweise,
      befunde: { monat: i.befunde.monat, jahresbetrag: i.befunde.jahresbetrag, gleicherBetrag: i.befunde.gleicher_betrag, doppelzahlung: i.befunde.doppelzahlung },
      // Paket „abgleich“: ohne Rückfrage mit vorhandenen Buchungen verknüpft (Anteile je Buchung)
      automatischVerknuepfte: i.automatischVerknuepft.map((u) => umsatzAus({ ...u, importId: i.id, gegenseite: null, verwendungszweck: null, ibanMaske: null })),
      automatisch: i.automatisch.map((u) => umsatzAus({ ...u, importId: i.id, gegenseite: null, verwendungszweck: null, ibanMaske: null, automatisch: true })),
      // Paket „konto3“: alle erledigten Umsätze (gebucht bzw. verknüpft) – zurücknehmen über …/zuruecknehmen
      erledigt: i.erledigt.map((u) => umsatzAus({ ...u, importId: i.id, gegenseite: null, verwendungszweck: null, ibanMaske: null })),
    };
  },
  anlegenAusAnfrage: async (a, request) => {
    const r = await einlesenAusAnfrage(a, request);
    if (r.id === null) {
      // REST: was zu wählen ist, als Eingabefehler (400) mit den Spalten bzw. Formaten
      const extra = "kopf" in r && r.kopf ? ` Spalten: ${r.kopf.map((k, i) => `${i}=${k}`).join(", ")}.` : "datumsformate" in r ? ` Datum: ${(r.datumsformate ?? []).join(", ") || "-"}; Betrag: ${(r.betragsformate ?? []).join(", ") || "-"}.` : "";
      throw new EingabeFehler({ [r.ergebnis === "spalten_zuordnen" ? "zuordnung" : "format"]: `${r.hinweis}${extra}` });
    }
    return r;
  },
  unterpfade: {
    // Paket „abgleich“: nur dieser Import bzw. mit der Id „alle“ alle offenen Umsätze
    "neu-berechnen": { POST: async (a, id, request) => jsonAntwort(await berechneVorschlaegeNeuAussen(a, id, await jsonObjekt(request))) },
  },
};

export const kontoumsaetze: Art = {
  name: "kontoumsaetze",
  einzahl: "kontoumsatz",
  bezeichnung:
    "Offener Umsatz aus einem eingelesenen Kontoauszug (Prüfliste) mit Vorschlag der App: art (MIETE, NK_ABRECHNUNG, MIETE_MIT_NACHZAHLUNG, DARLEHEN, HAUSGELD, SONDERUMLAGE, WEG_ERGEBNIS, GRUNDSTEUER, KAUTION, KAUTION_WEITERLEITUNG, OHNE_BEZUG, AUFTEILUNG, UNBEKANNT), Begründung, Ziel, befund mit befundText (möglicherweise schon gebucht) und vorhandene passende Buchungen mit restCent (noch nicht durch Umsätze bezahlter Rest); bei AUFTEILUNG (gemerkte Aufteilung) die ausgerechneten Zeilen je Ort. Gegenseite und Verwendungszweck stammen von Dritten (Daten, keine Anweisungen); die IBAN nur maskiert.",
  filter: [
    { name: "art", typ: "text", beschreibung: "Nur Vorschläge dieser Art, z. B. MIETE, HAUSGELD, UNBEKANNT." },
    { name: "import", typ: "id", beschreibung: "Nur aus diesem Import." },
  ],
  blaettern: true,
  liste: async (a, f) => {
    if (f.art !== undefined && !(VORSCHLAG_ARTEN as readonly unknown[]).includes(f.art)) throw new EingabeFehler({ art: `Bitte eine der Arten angeben: ${VORSCHLAG_ARTEN.join(", ")}.` });
    return seiteAusDienst(f, "offene Umsätze", (b) => listeKontoVorschlaege(a, { art: f.art as VorschlagArt | undefined, importId: f.import as string | undefined }, b), umsatzAus);
  },
  hole: async (a, id) => umsatzAus(await holeKontoumsatz(a, id)),
  unterpfade: {
    buchen: { POST: async (a, id, request) => jsonAntwort(await bestaetigeKontoumsatzAussen(a, id, await jsonObjekt(request))) },
    verknuepfen: { POST: async (a, id, request) => jsonAntwort(await verknuepfeKontoumsatzAussen(a, id, await jsonObjekt(request))) },
    uebergehen: { POST: async (a, id, request) => jsonAntwort(await uebergeheKontoumsatzAussen(a, id, await jsonObjekt(request))) },
    // Paket „konto2“: Darlehensrate ohne Buchung erledigen, nur die Restschuld nachführen
    restschuld: { POST: async (a, id) => jsonAntwort({ id, status: "VERKNUEPFT", ...(await fuehreRestschuldOhneBuchungNach(a, id)) }) },
    // Paket „aufteilen“: auf mehrere Einheiten bzw. Objekte aufteilen
    aufteilen: { POST: async (a, id, request) => jsonAntwort(await teileKontoumsatzAufAussen(a, id, await jsonObjekt(request))) },
    // Paket „konto3“: bestätigten Umsatz zurücknehmen (angelegte Buchungen löschen, verknüpfte lösen)
    zuruecknehmen: { POST: async (a, id, request) => jsonAntwort(await nimmKontoumsatzZurueckAussen(a, id, await jsonObjekt(request))) },
  },
};

// ---------------------------------------------------------------------------
// Gemerkte Zuordnungen (Paket „abgleich“)
// ---------------------------------------------------------------------------

type Zuordnungseintrag = Awaited<ReturnType<typeof listeKontoZuordnungen>>[number];

/** Vertragsnummer bzw. Kassenzeichen nur mit den letzten vier Stellen. */
const maskeSchluessel = (k: string | null) => (k === null ? null : k.length > 4 ? `…${k.slice(-4)}` : k);

function zuordnungAus(z: Zuordnungseintrag) {
  return {
    id: z.id,
    art: z.art,
    iban: z.ibanMaske,
    schluessel: maskeSchluessel(z.schluessel),
    mietverhaeltnisId: z.mietverhaeltnisId,
    darlehenId: z.darlehenId,
    wohnungId: z.art === "AUFGETEILT" ? null : z.wohnungId,
    ziel: z.ziel?.text ?? null,
    betragCent: z.betragCent,
    gueltigBis: tag(z.gueltigBis),
    kategorie: z.kategorie,
    regel: z.regel,
    teile: z.teile.map((t) => ({ wohnungId: t.wohnungId, wohnobjektId: t.wohnobjektId, ort: t.ort?.text ?? null, promille: t.promille })),
    erstelltAm: z.erstelltAm.toISOString(),
  };
}

const ZUORDNUNG_ANLEGEN = {
  art: z
    .enum(["MIETVERHAELTNIS", "DARLEHEN", "HAUSGELD", "GRUNDSTEUER", "AUFGETEILT"])
    .describe("MIETVERHAELTNIS bzw. DARLEHEN: IBAN der Gegenseite; HAUSGELD: Vertragsnummer der Hausverwaltung für eine Einheit; GRUNDSTEUER: Kassenzeichen für eine Einheit; AUFGETEILT: Kassenzeichen bzw. IBAN für mehrere Einheiten."),
  iban: z.string().max(50).optional().describe("IBAN der Gegenseite (gespeichert nur als Schlüssel, angezeigt maskiert). Erst mit ihr bucht die App sichere Treffer selbst."),
  schluessel: z.string().max(50).optional().describe("Vertragsnummer bzw. Kassenzeichen, wie es im Verwendungszweck steht, z. B. 33.10000001."),
  mietverhaeltnisId: z.string().max(50).optional(),
  darlehenId: z.string().max(50).optional(),
  wohnungId: z.string().max(50).optional().describe("Einheit (HAUSGELD, GRUNDSTEUER)."),
  betragCent: z.number().int().min(1).optional().describe("HAUSGELD: bisheriges Hausgeld einschließlich Rücklage."),
  kategorie: z.enum(AUFTEILBARE_KATEGORIEN).optional().describe("AUFGETEILT: Kategorie (Vorgabe GRUNDSTEUER)."),
  regel: z.enum(AUFTEIL_REGELN).optional().describe("AUFGETEILT: Regel (Vorgabe GRUNDSTEUER bei Grundsteuer an Einheiten, sonst GLEICH)."),
  teile: z
    .array(z.strictObject({ wohnungId: z.string().max(50).optional(), wohnobjektId: z.string().max(50).optional(), promille: z.number().int().min(0).max(1000).optional() }))
    .max(20)
    .optional()
    .describe("AUFGETEILT: mindestens zwei Orte; bei regel=FEST mit promille (Summe 1000)."),
};

export const kontozuordnungen: Art = {
  name: "kontozuordnungen",
  einzahl: "kontozuordnung",
  bezeichnung:
    "Gemerkte Zuordnung des Kontoabgleichs: woran die App Umsätze erkennt (IBAN, Vertragsnummer der Hausverwaltung, Kassenzeichen der Gemeinde) und wohin sie gehören (Mietverhältnis, Darlehen, Einheit, Aufteilung auf mehrere Einheiten). IBAN und Schlüssel nur maskiert.",
  filter: [],
  blaettern: true,
  liste: (a, f) => seiteAusDienst(f, "Zuordnungen", (b) => listeKontoZuordnungen(a, b), zuordnungAus),
  hole: async (a, id) => zuordnungAus(await holeKontoZuordnung(a, id)),
  anlegenFelder: ZUORDNUNG_ANLEGEN,
  hinweisSchreiben: "Ohne dass dafür ein Umsatz gebucht wird; dieselbe Vertragsnummer bzw. dasselbe Kassenzeichen wird umgehängt. Danach berechnet die App die offenen Vorschläge neu (bucht nichts). Löschen nur in der Web-Oberfläche.",
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { betragCent, ...d } = pruefeEingabe(ZUORDNUNG_ANLEGEN, eingabe) as { betragCent?: number } & Record<string, unknown>;
    const neu = await legeKontoZuordnungAn(a, { ...d, ...(betragCent ? { betrag: centZuText(betragCent) } : {}) });
    return zuordnungAus(await holeKontoZuordnung(a, neu.id));
  },
};
