"use server";

// Server Actions des Kontoabgleichs (Paket „konto“). Nur Umsetzung der Formulare; Rechte und Regeln prüfen die Dienste.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { buchungsTreffer, type AufteilAntwort, type AufteilEingabe, type AuswahlFilterEingabe, type EinleseAntwort, type KurzAntwort, type SuchAntwort, type ZuruecknehmAnsicht } from "@/components/kontoabgleich/typen";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { FELDER } from "@/lib/kontoabgleich/spalten";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { importiereKontoauszug } from "@/server/dienste/kontoabgleich";
import {
  bestaetigeKontoVorschlaege,
  bestaetigeKontoVorschlag,
  uebergeheKontoumsatz,
  verknuepfeKontoumsatz,
} from "@/server/dienste/kontoabgleich-pruefliste";
import { berechneKontoVorschlaegeNeu } from "@/server/dienste/kontoabgleich-neu-berechnen";
import { waehlbareBuchungen } from "@/server/dienste/kontoabgleich-verknuepfen";
import { fuehreRestschuldOhneBuchungNach } from "@/server/dienste/kontoabgleich-restschuld";
import { nimmKontoumsatzZurueck, planeKontoumsatzZuruecknehmen } from "@/server/dienste/kontoabgleich-zuruecknehmen";
import { aendereKontoAufteilung, pruefeKontoAufteilung, teileKontoumsatzAuf } from "@/server/dienste/kontoabgleich-aufteilen";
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
  if (e.art === "ok") return { status: "ok", importId: e.importId, pruefung: e.zahlen.pruefung };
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
      // Paket „kaution2“: Hinweise der einzelnen Umsätze (je Text einmal, der zuletzt gerechnete Stand steht hinten)
      const hinweise = [...new Set(liste.flatMap((x) => x.hinweise ?? []))];
      return `${ok} gebucht${fehler.length ? `, ${fehler.length} nicht gebucht (${fehler[0].meldung})` : ""}.${hinweise.length ? ` ${hinweise.at(-1)}` : ""}`;
    },
  );
}

/** Paket „konto2“: Darlehensrate ohne Buchung erledigen, nur die Restschuld nachführen. */
export async function restschuldAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((akteur) => fuehreRestschuldOhneBuchungNach(akteur, text(daten, "id"))), (w) => w.hinweise[0] ?? "Erledigt, nichts gebucht.");
}

/** Mit den Buchungen des Vorschlags verknüpfen, genau mit den angezeigten Anteilen (`anteile` als „id=cent“, durch Komma getrennt). */
export async function verknuepfeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const buchungen = text(daten, "anteile")
    .split(",")
    .filter(Boolean)
    .map((x) => ({ buchungId: x.split("=")[0], betragCent: Number(x.split("=")[1]) }));
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => verknuepfeKontoumsatz(akteur, text(daten, "id"), { merken: ja(daten, "merken"), ...(buchungen.length ? { buchungen } : {}) })),
    (w) => ["Verknüpft.", ...w.hinweise].join(" "),
  );
}

const meldungAus = (e: AktionsErgebnis) => (e.status === "fehler" ? (Object.values(e.feldFehler ?? {})[0] ?? e.meldung) : "Das hat nicht geklappt.");

/** Paket „abgleich“: von Hand gewählte Buchungen mit ihren Anteilen verknüpfen (Seite „Mit Buchungen verknüpfen“). */
export async function verknuepfeGewaehlteAktion(id: string, e: { buchungen: { buchungId: string; betragCent: number }[]; merken: boolean; restOhneBuchung: boolean }): Promise<KurzAntwort> {
  const r = await fuehreAus((akteur) => verknuepfeKontoumsatz(akteur, id, e));
  return r.ok ? { status: "ok", hinweis: ["Verknüpft.", ...r.wert.hinweise].join(" ") } : { status: "fehler", meldung: meldungAus(r.ergebnis) };
}

/** Paket „abgleich“: Buchungen mit offenem Rest suchen (nur lesen). */
export async function sucheBuchungenAktion(id: string, f: AuswahlFilterEingabe): Promise<SuchAntwort> {
  const r = await fuehreAus((akteur) => waehlbareBuchungen(akteur, id, { ort: f.ort || undefined, kategorie: f.kategorie || undefined, jahr: f.jahr ? Number(f.jahr) : undefined, suche: f.suche || undefined }));
  return r.ok ? { status: "ok", gesamt: r.wert.gesamt, eintraege: r.wert.eintraege.map(buchungsTreffer) } : { status: "fehler", meldung: meldungAus(r.ergebnis) };
}

/** Paket „abgleich“: Vorschläge offener Umsätze neu berechnen (bucht und verknüpft nichts). */
export async function neuBerechnenAktion(importId: string | null): Promise<KurzAntwort> {
  const r = await fuehreAus((akteur) => berechneKontoVorschlaegeNeu(akteur, { importId }));
  if (!r.ok) return { status: "fehler", meldung: meldungAus(r.ergebnis) };
  const { geprueft, geaendert } = r.wert;
  return { status: "ok", hinweis: `${geprueft} ${geprueft === 1 ? "Vorschlag" : "Vorschläge"} neu berechnet, ${geaendert === 0 ? "nichts" : geaendert} geändert. Gebucht wurde nichts.` };
}

/** Paket „abgleich“: eindeutig schon gebuchte Mieten der Prüfliste in einem Schritt verknüpfen. */
export async function verknuepfeEindeutigeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => berechneKontoVorschlaegeNeu(akteur, { importId: text(daten, "importId") || null, eindeutigeVerknuepfen: true })),
    (w) => `${w.verknuepft.length} ${w.verknuepft.length === 1 ? "Umsatz" : "Umsätze"} mit vorhandenen Buchungen verknüpft.`,
  );
}

export async function uebergeheAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => uebergeheKontoumsatz(akteur, text(daten, "id"), { regel: text(daten, "regel") || null, stichwort: text(daten, "stichwort") || null })),
    (w) => (w.weitere > 0 ? `Nicht gebucht; ${w.weitere} weitere offene Umsätze fallen unter die Regel.` : "Nicht gebucht."),
  );
}

/** Paket „konto3“: was Zurücknehmen löschen, lösen bzw. zurücksetzen würde (für die Rückfrage; schreibt nichts). */
export async function planeZuruecknehmenAktion(id: string): Promise<ZuruecknehmAnsicht> {
  const r = await fuehreAus((akteur) => planeKontoumsatzZuruecknehmen(akteur, id));
  if (!r.ok) return { status: "fehler", meldung: r.ergebnis.status === "fehler" ? r.ergebnis.meldung : "Das hat nicht geklappt." };
  const p = r.wert;
  const zeile = (b: (typeof p.loeschen)[number]) => ({ text: `${formatiereDatum(b.datum)} ${b.text} ${euroText(b.betragCent)}`, href: b.href, gruende: b.gruende, sperre: b.sperre });
  return {
    status: "ok",
    loeschen: p.loeschen.map(zeile),
    loesen: p.loesen.map(zeile),
    fehlen: p.fehlen,
    kaution: p.kaution ? { text: `Kautionsbewegung ${euroText(p.kaution.betragCent)}`, gruende: p.kaution.gruende } : null,
    restschuld:
      p.restschuld?.art === "zuruecksetzen"
        ? `Die Restschuld des Darlehens wird auf den Stand davor zurückgesetzt (${p.restschuld.cent === null ? "nicht erfasst" : euroText(p.restschuld.cent)}${p.restschuld.stand ? `, Stand ${formatiereDatum(new Date(`${p.restschuld.stand}T00:00:00Z`))}` : ""}).`
        : p.restschuld?.art === "pruefen"
          ? "Die Restschuld des Darlehens lässt sich nicht sicher zurücksetzen – bitte danach am Darlehen prüfen."
          : null,
    zuordnung: p.zuordnung !== null,
    bestaetigen: p.bestaetigen,
    gesperrt: p.gesperrt,
  };
}

/** Paket „konto3“: bestätigten Umsatz zurücknehmen (Haken „bestaetigt“, „zuordnungLoeschen“). */
export async function zuruecknehmenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus((akteur) => nimmKontoumsatzZurueck(akteur, text(daten, "id"), { bestaetigt: ja(daten, "bestaetigt"), zuordnungLoeschen: ja(daten, "zuordnungLoeschen") })),
    (w) =>
      [
        `Zurückgenommen: ${w.geloescht} ${w.geloescht === 1 ? "Buchung" : "Buchungen"} gelöscht${w.geloest ? `, ${w.geloest} verknüpfte wieder frei` : ""}${w.zuordnungGeloescht ? ", gemerkte Zuordnung gelöscht" : ""} – der Umsatz liegt wieder in der Prüfliste.`,
        ...w.hinweise,
      ].join(" "),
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

/** Paket „abgleich“: Kassenzeichen für mehrere Einheiten ohne Umsatz hinterlegen (Orte „ort.0“, „ort.1“ …). */
export async function hinterlegeAufteilungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const teile: { wohnungId?: string; wohnobjektId?: string }[] = [];
  for (let i = 0; daten.has(`ort.${i}`); i++) if (text(daten, `ort.${i}`)) teile.push(ortAus(text(daten, `ort.${i}`)));
  return ergebnis(
    await fuehreAus((akteur) =>
      legeKontoZuordnungAn(akteur, {
        art: "AUFGETEILT",
        schluessel: text(daten, "schluessel"),
        iban: text(daten, "iban"),
        kategorie: text(daten, "kategorie") || null,
        regel: text(daten, "regel") || null,
        teile,
      }),
    ),
  );
}

export async function legeRegelAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeKontoRegelAn(akteur, { art: text(daten, "art"), wert: text(daten, "wert") })));
}

/**
 * Paket „aufteilen“: erst „schon gebucht?“ je Zeile prüfen; hat eine Zeile einen Befund ohne Entscheidung, gehen die
 * Befunde zurück an den Dialog, sonst wird aufgeteilt.
 */
export async function aufteilenAktion(id: string, e: AufteilEingabe): Promise<AufteilAntwort> {
  const eingabe = {
    kategorie: e.kategorie,
    beschreibung: e.beschreibung,
    merken: e.merken,
    regel: e.regel,
    schluessel: e.schluessel,
    trotzdem: e.trotzdem,
    zeilen: e.zeilen.map((z) => ({ ...ortAus(z.ort), betrag: z.betrag, entscheidung: z.entscheidung })),
  };
  const fehler = (r: { ok: false; ergebnis: AktionsErgebnis }): AufteilAntwort =>
    r.ergebnis.status === "fehler" ? { status: "fehler", meldung: r.ergebnis.meldung, feldFehler: r.ergebnis.feldFehler ?? {} } : { status: "fehler", meldung: "Das hat nicht geklappt.", feldFehler: {} };
  const p = await fuehreAus((akteur) => pruefeKontoAufteilung(akteur, id, eingabe));
  if (!p.ok) return fehler(p);
  const zeige = (b: { datum: Date; text: string; betragCent: number; restCent: number; href: string }) => ({
    text: `${formatiereDatum(b.datum)} ${b.text} ${euroText(b.betragCent)}${b.restCent !== b.betragCent ? ` (noch ${euroText(b.restCent)} offen)` : ""}`,
    href: b.href,
  });
  if (p.wert.zeilen.some((z, i) => z.befund && !e.zeilen[i]?.entscheidung) || (p.wert.gesamt && !e.trotzdem)) {
    return {
      status: "befunde",
      zeilen: p.wert.zeilen.map((z) =>
        z.befund ? { befund: z.befund, vorhandene: z.vorhandene.map(zeige) } : null,
      ),
      gesamt: p.wert.gesamt ? p.wert.gesamt.vorhandene.map(zeige) : null,
    };
  }
  const r = await fuehreAus((akteur) => teileKontoumsatzAuf(akteur, id, eingabe));
  if (!r.ok) return fehler(r);
  const w = r.wert;
  return {
    status: "ok",
    hinweis: `Aufgeteilt: ${w.neu} ${w.neu === 1 ? "Buchung" : "Buchungen"} angelegt${w.verknuepft ? `, ${w.verknuepft} mit vorhandener Buchung verknüpft` : ""}${w.ungedecktCent ? `; ${euroText(w.ungedecktCent)} durch keine Buchung gedeckt` : ""}${w.gemerkt ? "; Aufteilung gemerkt" : ""}.`,
  };
}

/** Paket „aufteilen“: gemerkte Aufteilung bearbeiten (feste Anteile als Felder „promille.0“, „promille.1“ …). */
export async function aendereAufteilungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const promille: string[] = [];
  for (let i = 0; daten.has(`promille.${i}`); i++) promille.push(text(daten, `promille.${i}`));
  return ergebnis(
    await fuehreAus((akteur) =>
      aendereKontoAufteilung(akteur, text(daten, "id"), {
        kategorie: text(daten, "kategorie"),
        regel: text(daten, "regel"),
        schluessel: text(daten, "schluessel"),
        promille: text(daten, "regel") === "FEST" ? promille : null,
      }),
    ),
  );
}
