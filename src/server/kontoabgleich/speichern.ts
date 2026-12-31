// Was vom Vorschlag eines erledigten Umsatzes bleibt (Paket „konto“): Art und Ziel-Ids mit Zahlen, keine Begründung,
// keine Werte aus dem Verwendungszweck (Vertragsnummer, Kassenzeichen). Für offene Umsätze nach 90 Tagen dasselbe
// plus der Code „inhalt_geloescht“.

import type { Aufteilung, Vorschlag, Ziel } from "@/lib/kontoabgleich/typen";

const ZAHLEN: (keyof Ziel)[] = ["zinsCent", "tilgungCent", "saldoCent", "ruecklageCent", "hausgeldCent", "jahr", "monat", "mieteCent", "nachzahlungCent", "kategorie"];
const IDS: (keyof Ziel)[] = ["mietverhaeltnisId", "darlehenId", "wohnungId", "wohnobjektId", "abrechnungId", "kautionsbewegungId", "gemerktZuordnungId"];
/** Paket „konto3“: was das Zurücknehmen braucht (gesetzte Restschuld, beim Bestätigen neu gemerkte Zuordnung) */
const ZURUECK: (keyof Ziel)[] = ["restschuld", "gemerktNeu"];

export function gekuerzterVorschlag(v: Vorschlag): Vorschlag {
  const ziel: Ziel = {};
  for (const k of [...IDS, ...ZAHLEN, ...ZURUECK]) if (v.ziel[k] !== undefined) (ziel as Record<string, unknown>)[k] = v.ziel[k];
  return { art: v.art, sicher: v.sicher, ziel, gruende: [], ...(v.befund ? { befund: v.befund } : {}), ...(v.eindeutig ? { eindeutig: true } : {}), ...(v.aufteilung ? { aufteilung: gekuerzteAufteilung(v.aufteilung) } : {}) };
}

/** Paket „aufteilen“: Orte, Beträge und Buchungen je Zeile; ohne Befunde, Kandidaten und Hinweise. */
function gekuerzteAufteilung(a: Aufteilung): Aufteilung {
  return {
    kategorie: a.kategorie,
    ...(a.zuordnungId ? { zuordnungId: a.zuordnungId } : {}),
    ...(a.regel ? { regel: a.regel } : {}),
    zeilen: a.zeilen
      ? a.zeilen.map((z) => ({
          ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }),
          betragCent: z.betragCent,
          ...(z.verknuepft ? { verknuepft: true } : {}),
          ...(z.buchungIds ? { buchungIds: z.buchungIds } : {}),
        }))
      : null,
    ...(a.orte ? { orte: a.orte } : {}),
    hinweise: [],
  };
}

/** Offener Vorschlag nach Ablauf der Frist: gekürzt, Begründung „Angaben gelöscht“. */
export function vorschlagOhneInhalt(v: Vorschlag): Vorschlag {
  return { ...gekuerzterVorschlag(v), sicher: false, gruende: [{ code: "inhalt_geloescht" }], vorhandene: v.vorhandene, ...(v.ortUnsicher ? { ortUnsicher: true } : {}) };
}
