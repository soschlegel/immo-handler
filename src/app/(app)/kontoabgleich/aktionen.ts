"use server";

// Server Actions des Kontoabgleichs (Paket „konto“). Nur Umsetzung der Formulare; Rechte und Regeln prüfen die Dienste.

import type { AktionsErgebnis } from "@/components/formular/typen";
import type { EinleseAntwort } from "@/components/kontoabgleich/typen";
import { FELDER } from "@/lib/kontoabgleich/spalten";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { importiereKontoauszug } from "@/server/dienste/kontoabgleich";
import {
  bestaetigeKontoVorschlaege,
  bestaetigeKontoVorschlag,
  nimmKontoumsatzZurueck,
  uebergeheKontoumsatz,
  verknuepfeKontoumsatz,
} from "@/server/dienste/kontoabgleich-pruefliste";
import { fuehreRestschuldOhneBuchungNach } from "@/server/dienste/kontoabgleich-restschuld";
import { legeKontoRegelAn, legeKontoZuordnungAn, loescheKontoRegel, loescheKontoZuordnung } from "@/server/dienste/kontoabgleich-zuordnungen";

/** Datei einlesen (mit Spaltenzuordnung bzw. Format, falls die App danach gefragt hat). */
export async function einlesenAktion(daten: FormData): Promise<EinleseAntwort> {
  const datei = daten.get("datei");
  if (!(datei instanceof File) || datei.size === 0) return { status: "fehler", meldung: "Bitte eine CSV-Datei wählen." };
  const zuordnung: Record<string, string> = {};
  for (const feld of FELDER) {
    const w = text(daten, `spalte.${feld}`);
    if (w !== "") zuordnung[feld] = w;
  }
  const mitZuordnung = text(daten, "zuordnen") === "ja";
  const inhalt = new Uint8Array(await datei.arrayBuffer());
  const r = await fuehreAus((akteur) =>
    importiereKontoauszug(akteur, {
      dateiname: datei.name,
      inhalt,
      zuordnung: mitZuordnung ? zuordnung : undefined,
      datumsformat: text(daten, "datumsformat") || undefined,
      betragsformat: text(daten, "betragsformat") || undefined,
    }),
  );
  if (!r.ok) return r.ergebnis.status === "fehler" ? { status: "fehler", meldung: Object.values(r.ergebnis.feldFehler ?? {})[0] ?? r.ergebnis.meldung } : { status: "fehler", meldung: "Das hat nicht geklappt." };
  const e = r.wert;
  if (e.art === "ok") return { status: "ok", importId: e.importId };
  if (e.art === "spalten") return { status: "spalten", kopf: e.kopf, vorschlag: e.vorschlag as Record<string, number>, fehlt: e.fehlt, beispiel: e.beispiel };
  return { status: "format", datum: e.datum, betrag: e.betrag };
}

// Schalter senden ein verstecktes „nein“ vorweg und bei Haken zusätzlich „ja“.
const ja = (daten: FormData, name: string) => daten.getAll(name).includes("ja");

function ortAus(wert: string): { wohnungId?: string; wohnobjektId?: string } {
  const [art, id] = wert.split(":");
  if (art === "wohnung" && id) return { wohnungId: id };
  if (art === "wohnobjekt" && id) return { wohnobjektId: id };
  return {};
}

/** Vorschlag buchen (Haken „merken“). */
export async function bucheAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus((akteur) =>
      bestaetigeKontoVorschlag(akteur, text(daten, "id"), {
        merken: ja(daten, "merken"),
        trotzdem: ja(daten, "trotzdem"),
        // Paket „konto2“: Sonderumlage mit gewählter Kategorie (Instandhaltung oder Hausgeld)
        ...(text(daten, "kategorie") ? { zuordnung: { art: "SONDERUMLAGE", wohnungId: text(daten, "wohnungId") || null, kategorie: text(daten, "kategorie") } } : {}),
      }),
    ),
    (w) => (w.hinweise.length ? `Gebucht. ${w.hinweise.join(" ")}` : undefined),
  );
}

/** Andere Zuordnung wählen und buchen. */
export async function bucheAndersAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const zuordnung = {
    art: text(daten, "art"),
    ...ortAus(text(daten, "ort")),
    mietverhaeltnisId: text(daten, "mietverhaeltnisId") || null,
    darlehenId: text(daten, "darlehenId") || null,
    kategorie: text(daten, "kategorie") || null,
    zins: text(daten, "zins") || null,
    tilgung: text(daten, "tilgung") || null,
    nachzahlung: text(daten, "nachzahlung") || null,
  };
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => bestaetigeKontoVorschlag(akteur, text(daten, "id"), { zuordnung, merken: ja(daten, "merken"), trotzdem: ja(daten, "trotzdem") })),
    (w) => (w.hinweise.length ? `Gebucht. ${w.hinweise.join(" ")}` : undefined),
  );
}

/** Gleichartige Vorschläge gesammelt buchen (Ids durch Komma getrennt). */
export async function bucheGesammeltAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const ids = text(daten, "ids").split(",").filter(Boolean);
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => bestaetigeKontoVorschlaege(akteur, ids, ja(daten, "merken"))),
    (liste) => {
      const ok = liste.filter((x) => x.ok).length;
      const fehler = liste.filter((x) => !x.ok);
      return `${ok} gebucht${fehler.length ? `, ${fehler.length} nicht gebucht (${fehler[0].meldung})` : ""}.`;
    },
  );
}

/** Paket „konto2“: Darlehensrate ohne Buchung erledigen, nur die Restschuld nachführen. */
export async function restschuldAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((akteur) => fuehreRestschuldOhneBuchungNach(akteur, text(daten, "id"))), (w) => w.hinweise[0] ?? "Erledigt, nichts gebucht.");
}

export async function verknuepfeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((akteur) => verknuepfeKontoumsatz(akteur, text(daten, "id"), { merken: ja(daten, "merken") })), () => "Verknüpft.");
}

export async function uebergeheAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => uebergeheKontoumsatz(akteur, text(daten, "id"), { regel: text(daten, "regel") || null, stichwort: text(daten, "stichwort") || null })),
    (w) => (w.weitere > 0 ? `Nicht gebucht; ${w.weitere} weitere offene Umsätze fallen unter die Regel.` : "Nicht gebucht."),
  );
}

export async function zuruecknehmenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((akteur) => nimmKontoumsatzZurueck(akteur, text(daten, "id"))), (w) =>
    w.hinweise.length ? `Zurückgenommen. ${w.hinweise.join(" ")}` : "Zurückgenommen – der Umsatz liegt wieder in der Prüfliste.",
  );
}

export async function loescheZuordnungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheKontoZuordnung(akteur, text(daten, "id"))));
}

export async function loescheRegelAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheKontoRegel(akteur, text(daten, "id"))));
}

export async function hinterlegeZuordnungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const ziel = text(daten, "ziel");
  const [art, id] = ziel.split(":");
  return ergebnis(
    await fuehreAus((akteur) =>
      legeKontoZuordnungAn(akteur, {
        art: text(daten, "art"),
        iban: text(daten, "iban"),
        schluessel: text(daten, "schluessel"),
        mietverhaeltnisId: art === "mv" ? id : undefined,
        darlehenId: art === "darlehen" ? id : undefined,
        wohnungId: art === "wohnung" ? id : undefined,
        betrag: text(daten, "betrag"),
      }),
    ),
  );
}

export async function legeRegelAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeKontoRegelAn(akteur, { art: text(daten, "art"), wert: text(daten, "wert") })));
}
