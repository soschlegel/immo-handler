// Art „hauskosten“ für REST und MCP (Paket „nebenkosten“): Kosten eines Hauses ohne WEG je Jahr mit Posten (Kostenart,
// Betrag des ganzen Hauses, Schlüssel). Lesen liefert dazu die Verteilung je Posten auf die Einheiten und ihre
// Zeiträume (Leerstand als eigene Zeile) und den Stand der Abrechnungen. Anlegen und ändern ab EDITOR; Löschen und
// „Abrechnungen erzeugen“ nur in der Web-Oberfläche (ein Mensch entscheidet, wann Abrechnungen entstehen).

import { z } from "zod";
import { KOSTENARTEN } from "@/lib/nebenkosten/kostenarten";
import { UMLAGESCHLUESSEL } from "@/lib/nebenkosten/schluessel";
import { ZAEHLER_ARTEN } from "@/lib/zaehler";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { aendereHauskosten, holeHauskostenStand, legeHauskostenAn, listeHauskosten } from "@/server/dienste/hauskosten";
import type { Art, Filter } from "./arten";
import { ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { datum, kopf, mitAussenNamen, tag, text, verlangeBaseVersion } from "./gemeinsam";
import { seiteAusDienst } from "./seiten";

const MELDUNG_CENT = "Bitte einen Betrag in Cent als ganze Zahl angeben, z. B. 85000 für 850,00 €.";

const posten = z.strictObject({
  id: text().describe("Id eines vorhandenen Postens (bleibt erhalten); ohne Id = neuer Posten."),
  kostenart: z.number({ error: "Bitte eine Kostenart 1–17 angeben." }).int().min(1).max(KOSTENARTEN.length).describe("Nummer nach § 2 BetrKV (1 Grundsteuer … 17 sonstige)."),
  bezeichnung: z.string({ error: "Bitte eine Bezeichnung angeben." }),
  betragCent: z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).describe("Betrag des ganzen Hauses im Zeitraum."),
  umlageschluessel: z
    .enum(UMLAGESCHLUESSEL, { error: `Bitte einen Schlüssel angeben: ${UMLAGESCHLUESSEL.join(", ")}.` })
    .describe("WOHNFLAECHE, PERSONEN, EINHEITEN, VERBRAUCH (mit zaehlerArt), MITEIGENTUM oder DIREKT (mit einzelbetraegeCent). Heizung/Warmwasser (4–6) nur DIREKT."),
  zaehlerArt: z.enum(ZAEHLER_ARTEN).nullable().optional(),
  einzelbetraegeCent: z.record(z.string(), z.number().int()).nullable().optional().describe("Nur DIREKT: Cent je Einheit (Id der Einheit → Cent); Summe = betragCent."),
  einheitIds: z.array(z.string()).max(500).optional().describe("Beteiligte Einheiten; leer = alle Wohnungen und Häuser (Stellplätze nur, wenn gewählt)."),
  buchungId: text().describe("Herkunft: Ausgabe-Buchung am Wohnobjekt oder einer seiner Einheiten."),
  steuerermaessigung: z.enum(["HAUSHALTSNAHE_DIENSTLEISTUNG", "HANDWERKERLEISTUNG"]).nullable().optional(),
  lohnanteilCent: z.number({ error: MELDUNG_CENT }).int().min(0).nullable().optional(),
  ausnahmeBegruendung: z
    .string()
    .nullable()
    .optional()
    .describe("Pflicht (10 bis 300 Zeichen), wenn der Posten eine schon abgerechnete Einheit ausnimmt (nicht in einheitIds oder unter 100 Cent bei DIREKT), z. B. „Aufzug nur für OG und DG“. Fehlt die Angabe bei einem vorhandenen Posten, bleibt die gespeicherte."),
});

const FELDER: Felder = {
  jahr: z.number({ error: "Bitte ein Jahr als ganze Zahl angeben." }).int().optional(),
  zeitraumVon: datum().describe("Leer = 1. Januar des Jahres."),
  zeitraumBis: datum().describe("Leer = 31. Dezember des Jahres."),
  notiz: text(),
  posten: z.array(posten, { error: "Bitte eine Liste von Posten angeben." }).max(200, "Höchstens 200 Posten.").optional()
    .describe("Ersetzt die Liste: Posten mit id werden aktualisiert, ohne id neu angelegt, fehlende entfernt."),
};
const ANLEGEN_FELDER: Felder = { wohnobjektId: z.string({ error: "Bitte die Id des Wohnobjekts angeben." }), ...FELDER };

function zuDienst(d: Record<string, unknown>): Record<string, unknown> {
  const aus: Record<string, unknown> = { ...d };
  if (Array.isArray(d.posten)) {
    aus.posten = (d.posten as Record<string, unknown>[]).map(({ betragCent, einzelbetraegeCent, lohnanteilCent, ...p }) => ({
      ...p,
      betrag: betragCent,
      einzelbetraege: einzelbetraegeCent ?? null,
      lohnanteil: lohnanteilCent ?? null,
    }));
  }
  return aus;
}

const AUSSEN: Record<string, string> = { betrag: "betragCent", einzelbetraege: "einzelbetraegeCent", lohnanteil: "lohnanteilCent", baseVersion: "base_version" };
const feldNachAussen = (feld: string) => {
  const teile = feld.split(".");
  return teile.map((t) => AUSSEN[t] ?? t).join(".");
};

type Stand = Awaited<ReturnType<typeof holeHauskostenStand>>;

export function hauskostenAus(s: Stand) {
  const { h } = s;
  return {
    ...kopf(h),
    wohnobjekt: h.wohnobjekt,
    jahr: h.jahr,
    zeitraumVon: tag(h.zeitraumVon),
    zeitraumBis: tag(h.zeitraumBis),
    notiz: h.notiz,
    posten: h.posten.map((p) => {
      const v = s.verteilung[p.id];
      return {
        id: p.id,
        kostenart: p.kostenart,
        bezeichnung: p.bezeichnung,
        betragCent: p.betragCent,
        umlageschluessel: p.umlageschluessel,
        zaehlerArt: p.zaehlerArt,
        einzelbetraegeCent: p.einzelbetraege ?? null,
        einheitIds: p.einheitIds,
        buchungId: p.buchungId,
        steuerermaessigung: p.steuerermaessigung,
        lohnanteilCent: p.lohnanteilCent,
        // Paket „nacharbeit3“: warum eine schon abgerechnete Einheit nichts trägt
        ausnahmeBegruendung: p.ausnahmeBegruendung,
        // Paket „sperre3“: steckt in einer versendeten bzw. erledigten Abrechnung (nur lesen)
        fest: Boolean(s.sperre?.posten[p.id]),
        verteilung: v?.ok
          ? v.zeilen.map((z) => ({ wohnungId: z.einheitId, art: z.periode.art, mietverhaeltnisId: z.periode.mietverhaeltnisId, von: tag(z.periode.von), bis: tag(z.periode.bis), betragCent: z.betragCent }))
          : null,
        fehler: v && !v.ok ? v.fehler : null,
      };
    }),
    abrechnungen: s.abrechnungen.map((a) => ({
      mietverhaeltnisId: a.mietverhaeltnisId,
      einheit: a.einheit,
      mieter: a.mieter,
      abrechnungId: a.abrechnung?.id ?? null,
      status: a.abrechnung?.status ?? null,
      weichtAb: a.abweichend > 0,
    })),
    hinweise: [...(s.sperre ? [s.sperre.meldung] : []), ...(s.nachtrag ? [s.nachtrag] : []), ...s.hinweise],
  };
}

type ListeRoh = Awaited<ReturnType<typeof listeHauskosten>>[number];
function listeAus(h: ListeRoh) {
  return { ...kopf(h), wohnobjekt: h.wohnobjekt, jahr: h.jahr, zeitraumVon: tag(h.zeitraumVon), zeitraumBis: tag(h.zeitraumBis), anzahlPosten: h._count.posten };
}

function filterAus(f: Filter) {
  const jahr = typeof f.jahr === "string" ? Number(f.jahr) : undefined;
  if (jahr !== undefined && !/^\d{4}$/.test(String(f.jahr))) throw new EingabeFehler({ jahr: "Bitte ein Jahr wie 2025 angeben." }, "Bitte ein Jahr wie 2025 angeben.");
  return { wohnobjektId: f.wohnobjekt as string | undefined, jahr };
}

export const hauskosten: Art = {
  name: "hauskosten",
  einzahl: "hauskosten",
  bezeichnung: "Hauskosten (Kosten eines Hauses ohne WEG je Jahr, verteilt auf die Einheiten)",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Hauskosten dieses Wohnobjekts (Id)." },
    { name: "jahr", typ: "text", beschreibung: "Nur dieses Jahr, z. B. 2025." },
  ],
  anlegenFelder: ANLEGEN_FELDER,
  aendernFelder: FELDER,
  blaettern: true,
  hinweisSchreiben:
    "Die Nebenkostenabrechnungen der Mieter entstehen daraus erst, wenn ein Mensch in der Web-Oberfläche „Abrechnungen erzeugen“ wählt. Heiz- und Warmwasserkosten nur mit Schlüssel DIREKT (Beträge laut Messdienst je Einheit). Posten mit fest = true stecken in einer versendeten Abrechnung: sie bleiben unverändert in der Liste (sonst Fehler 422); neue Posten lassen sich ergänzen und gelten nur für noch nicht versendete Abrechnungen. Eine Einheit, für die im Jahr schon eine Abrechnung versendet oder erledigt ist, lässt sich bei neuen und geänderten Posten nur mit ausnahmeBegruendung am Posten ausnehmen (über einheitIds oder mit 0 bei DIREKT), sonst 422 mit Grund und Weg: Ihr Anteil bleibt beim Vermieter. Die Begründung nie erfinden, sondern beim Nutzer erfragen.",
  liste: (a, f) => seiteAusDienst(f, "Hauskosten", (b) => listeHauskosten(a, filterAus(f), b), listeAus),
  hole: async (a, id) => hauskostenAus(await holeHauskostenStand(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnobjektId, ...daten } = pruefeEingabe(ANLEGEN_FELDER, eingabe);
    const neu = await mitAussenNamen(() => legeHauskostenAn(a, wohnobjektId as string, zuDienst(daten)), feldNachAussen);
    return hauskostenAus(await holeHauskostenStand(a, neu.id));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(FELDER, eingabe);
    const alles = ergaenze(FELDER, hauskostenAus(await holeHauskostenStand(a, id)), daten);
    const posten = Array.isArray(alles.posten)
      ? (alles.posten as Record<string, unknown>[]).map((p) => {
          const { verteilung: _v, fehler: _f, fest: _fest, ...rest } = p;
          void _v;
          void _f;
          void _fest;
          return rest;
        })
      : alles.posten;
    await mitAussenNamen(() => aendereHauskosten(a, id, baseVersion, zuDienst({ ...alles, posten })), feldNachAussen);
    return hauskostenAus(await holeHauskostenStand(a, id));
  },
};
