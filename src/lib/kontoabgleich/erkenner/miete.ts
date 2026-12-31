// Erkenner für Zahlungen der Mieter (Paket „konto“): Mietzahlung, Zahlung zur Nebenkostenabrechnung und kombinierte
// Zahlung (Miete plus Nachzahlung). Reine Funktionen, Geld in Cent.
//
// Regeln:
// - Mietzahlung (nur Eingänge): Die IBAN ist einem Mietverhältnis zugeordnet (gemerkt; „gültig bis“ zählt mit 45 Tagen
//   Nachlauf für die letzte Miete). Sicher ist der Treffer, wenn der Betrag der Warmmiete entspricht: dem offenen
//   Betrag des ältesten offenen Monats, dem Soll des Monats der Zahlung oder dem Soll des Folgemonats (Zahlung am
//   letzten Werktag des Vormonats). Weicht der Betrag ab → Vorschlag mit Begründung. Mehrere Mietverhältnisse mit
//   dieser IBAN: sicher nur, wenn der Betrag genau zu einem passt.
//   Paket „abgleich“ – Mieterwechsel: Kommen mehrere Mietverhältnisse in Frage, zählen zuerst die, die in dem Monat laufen,
//   für den die Zahlung gilt (Monat der Zahlung, in den letzten fünf Tagen der Folgemonat). Beispiel: A bis 31.03., B ab
//   01.04. an derselben Einheit, gleiche Miete, Zahlung am 03.03. → A (vorher „mehrdeutig“, weil B im Folgemonat läuft).
//   Beispiel: Warmmiete 590,00 €, bekannte IBAN, Eingang 590,00 € am 30.11. → sicher (Soll Dezember).
// - Unbekannte IBAN: Vorschlag nur, wenn genau ein laufendes Mietverhältnis über den Namen (Mietername im Namen der
//   Gegenseite) oder – ohne Namenstreffer – genau eines über die Warmmiete passt. Nie sicher.
// - Nebenkostenabrechnung: Stichwort und Jahr im Verwendungszweck; Eingang = Nachzahlung, Ausgang = Erstattung. Sicher
//   nur bei bekannter IBAN (auch nach dem Auszug) und Betrag genau gleich dem offenen Ergebnis der versendeten
//   Abrechnung dieses Jahres. Beispiel: Ergebnis −153,19 € (Guthaben), Ausgang 153,19 € an die bekannte IBAN → sicher.
// - Kombinierte Zahlung (Verwendungszweck nennt Miete und Nebenkostenabrechnung, oder der Betrag ist Warmmiete plus
//   eine offene Nachzahlung): immer Vorschlag mit Aufteilung, nie automatisch.
//   Beispiel: Warmmiete 590,00 €, Eingang 637,26 € „Miete+Nebenkosten … +Nebenkostenabrechnung2023“ → Miete 590,00 €,
//   Nachzahlung 47,26 €.

import { plusTage } from "@/lib/datum";
import { monatSchluessel, monatsSoll } from "@/lib/mietkonto/stufen";
import { leseNkAbrechnung, nenntMiete } from "../muster";
import type { ErkennUmsatz, Grund, Kontext, KontextMietverhaeltnis, Vorschlag } from "../typen";
import { nameNormal } from "../umsatz";
import { grenzMonat } from "../vorhanden";

const NACHLAUF_TAGE = 45;

/** Warmmiete eines Monats (Soll laut Stufen, eine Monats-Anpassung geht vor); null, wenn das Verhältnis nicht läuft. */
export function warmmiete(mv: KontextMietverhaeltnis, jahr: number, monat0: number): number | null {
  const a = mv.anpassungen.find((x) => x.monat.getUTCFullYear() === jahr && x.monat.getUTCMonth() === monat0);
  if (a) return a.kaltmieteCent + a.nebenkostenVorauszahlungCent;
  const soll = monatsSoll(mv, mv.stufen, jahr, monat0);
  return soll ? soll.kaltmieteCent + soll.nebenkostenCent : null;
}

/** Passende Beträge zum Datum (siehe Dateikopf). */
export function passendeBetraege(mv: KontextMietverhaeltnis, datum: Date): number[] {
  const j = datum.getUTCFullYear();
  const m = datum.getUTCMonth();
  const werte = [mv.aeltesteOffeneCent, warmmiete(mv, j, m), warmmiete(mv, m === 11 ? j + 1 : j, (m + 1) % 12)];
  return [...new Set(werte.filter((w): w is number => w !== null && w > 0))];
}

function laeuftUm(mv: KontextMietverhaeltnis, datum: Date): boolean {
  const j = datum.getUTCFullYear();
  const m = datum.getUTCMonth();
  return warmmiete(mv, j, m) !== null || warmmiete(mv, m === 11 ? j + 1 : j, (m + 1) % 12) !== null;
}

/** Monat, für den eine Zahlung gilt: der Monat der Zahlung, in den letzten fünf Tagen der Folgemonat, wenn das Mietverhältnis dann noch läuft. */
export function zielMonatFuer(mv: KontextMietverhaeltnis, datum: Date): string {
  const eigener = zahlungsMonat(datum);
  const grenze = grenzMonat(datum);
  if (grenze === eigener) return eigener;
  return warmmiete(mv, Number(grenze.slice(0, 4)), Number(grenze.slice(5, 7)) - 1) !== null ? grenze : eigener;
}

/** Mehrere Kandidaten: zuerst die, die im Monat der Zahlung (siehe Dateikopf) laufen. */
function imZahlungsMonat(liste: KontextMietverhaeltnis[], datum: Date): KontextMietverhaeltnis[] {
  if (liste.length < 2) return liste;
  const g = grenzMonat(datum);
  const laufend = liste.filter((mv) => warmmiete(mv, Number(g.slice(0, 4)), Number(g.slice(5, 7)) - 1) !== null);
  return laufend.length > 0 ? laufend : liste;
}

function ibanGilt(mv: KontextMietverhaeltnis, hash: string | null, datum: Date, mitNachlauf: boolean): boolean {
  if (!hash) return false;
  return mv.ibans.some((i) => i.hash === hash && (!mitNachlauf || !i.gueltigBis || datum.getTime() <= plusTage(i.gueltigBis, NACHLAUF_TAGE).getTime()));
}

function nameTrifft(mv: KontextMietverhaeltnis, gegenseite: string): boolean {
  const g = nameNormal(gegenseite);
  if (g.length < 3) return false;
  return mv.mieterNamen.some((n) => n.length >= 3 && (g.includes(n) || n.includes(g)));
}

/** Kandidaten ohne bekannte IBAN: Name, sonst Warmmiete (je genau einer). */
function kandidatOhneIban(u: ErkennUmsatz, ctx: Kontext, nurAktiv: boolean): { mv: KontextMietverhaeltnis; grund: Grund } | null {
  const basis = ctx.mietverhaeltnisse.filter((mv) => !nurAktiv || laeuftUm(mv, u.datum));
  const perName = imZahlungsMonat(basis.filter((mv) => nameTrifft(mv, u.gegenseite)), u.datum);
  if (perName.length === 1) return { mv: perName[0], grund: { code: "name_passt" } };
  if (perName.length > 1) return null;
  if (!nurAktiv) return null;
  const perBetrag = imZahlungsMonat(basis.filter((mv) => passendeBetraege(mv, u.datum).includes(u.betragCent)), u.datum);
  if (perBetrag.length === 1) return { mv: perBetrag[0], grund: { code: "warmmiete_passt", cent: u.betragCent } };
  return null;
}

function kombi(u: ErkennUmsatz, mv: KontextMietverhaeltnis, bekannt: boolean, imZweck: boolean): Vorschlag | null {
  const warm = passendeBetraege(mv, u.datum).filter((w) => w < u.betragCent);
  for (const miete of warm) {
    const rest = u.betragCent - miete;
    const abr = mv.offeneAbrechnungen.find((a) => a.offenCent === rest);
    if (abr || imZweck) {
      const gruende: Grund[] = [{ code: bekannt ? "iban_bekannt" : "iban_unbekannt" }];
      gruende.push(imZweck ? { code: "nachzahlung_im_zweck" } : { code: "nachzahlung_offen", cent: rest, jahr: abr?.jahr });
      return {
        art: "MIETE_MIT_NACHZAHLUNG",
        sicher: false,
        ziel: { mietverhaeltnisId: mv.id, wohnungId: mv.wohnungId, mieteCent: miete, nachzahlungCent: rest, abrechnungId: abr?.id, jahr: abr?.jahr },
        gruende,
      };
    }
  }
  return null;
}

export function erkenneMiete(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  if (u.betragCent <= 0) return null;
  const nk = leseNkAbrechnung(u.zweck);
  const bekannte = ctx.mietverhaeltnisse.filter((mv) => ibanGilt(mv, u.ibanHash, u.datum, true) && laeuftUm(mv, u.datum));
  if (bekannte.length > 0) {
    const passend = imZahlungsMonat(bekannte.filter((mv) => passendeBetraege(mv, u.datum).includes(u.betragCent)), u.datum);
    if (passend.length === 1 && !(nk.treffer && nenntMiete(u.zweck))) {
      const mv = passend[0];
      return { art: "MIETE", sicher: true, ziel: { mietverhaeltnisId: mv.id, wohnungId: mv.wohnungId }, gruende: [{ code: "iban_bekannt" }, { code: "betrag_passt", cent: u.betragCent }] };
    }
    if (passend.length > 1) {
      const mv = passend[0];
      return { art: "MIETE", sicher: false, ziel: { mietverhaeltnisId: mv.id, wohnungId: mv.wohnungId }, gruende: [{ code: "iban_bekannt" }, { code: "mehrere_kandidaten" }] };
    }
    for (const mv of bekannte) {
      const k = kombi(u, mv, true, nk.treffer);
      if (k) return k;
    }
    const mv = bekannte[0];
    return {
      art: "MIETE",
      sicher: false,
      ziel: { mietverhaeltnisId: mv.id, wohnungId: mv.wohnungId },
      gruende: [{ code: "iban_bekannt" }, { code: "betrag_weicht_ab", cent: u.betragCent, cent2: passendeBetraege(mv, u.datum)[0] }],
    };
  }
  // IBAN einem früheren Mietverhältnis zugeordnet (abgelaufen)?
  const abgelaufen = ctx.mietverhaeltnisse.find((mv) => ibanGilt(mv, u.ibanHash, u.datum, false));
  const k = kandidatOhneIban(u, ctx, true);
  if (!k) {
    if (abgelaufen && nenntMiete(u.zweck)) {
      return { art: "MIETE", sicher: false, ziel: {}, gruende: [{ code: "iban_abgelaufen" }, { code: "kein_treffer" }] };
    }
    return null;
  }
  const komb = kombi(u, k.mv, false, nk.treffer && nenntMiete(u.zweck));
  if (komb) return { ...komb, gruende: [...komb.gruende, k.grund] };
  return {
    art: "MIETE",
    sicher: false,
    ziel: { mietverhaeltnisId: k.mv.id, wohnungId: k.mv.wohnungId },
    gruende: [{ code: abgelaufen ? "iban_abgelaufen" : "iban_unbekannt" }, k.grund],
  };
}

export function erkenneNkAbrechnung(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  const nk = leseNkAbrechnung(u.zweck);
  if (!nk.treffer || nenntMiete(u.zweck)) return null;
  const bekannte = ctx.mietverhaeltnisse.filter((mv) => ibanGilt(mv, u.ibanHash, u.datum, false));
  const kandidat = bekannte.length > 0 ? null : kandidatOhneIban(u, ctx, false);
  const liste = bekannte.length > 0 ? bekannte : kandidat ? [kandidat.mv] : [];
  for (const mv of liste) {
    const abr = mv.offeneAbrechnungen.find((a) => (nk.jahr === null || a.jahr === nk.jahr) && a.offenCent === u.betragCent);
    if (abr) {
      const sicher = bekannte.length === 1 && nk.jahr !== null;
      return {
        art: "NK_ABRECHNUNG",
        sicher,
        ziel: { mietverhaeltnisId: mv.id, wohnungId: mv.wohnungId, abrechnungId: abr.id, jahr: abr.jahr },
        gruende: [{ code: bekannte.length > 0 ? "iban_bekannt" : "iban_unbekannt" }, { code: "abrechnung_passt", cent: abr.offenCent, jahr: abr.jahr }, ...(kandidat ? [kandidat.grund] : [])],
      };
    }
  }
  const mv = liste[0];
  return {
    art: "NK_ABRECHNUNG",
    sicher: false,
    ziel: mv ? { mietverhaeltnisId: mv.id, wohnungId: mv.wohnungId, jahr: nk.jahr ?? undefined } : { jahr: nk.jahr ?? undefined },
    gruende: [{ code: bekannte.length > 0 ? "iban_bekannt" : "iban_unbekannt" }, { code: "abrechnung_fehlt", jahr: nk.jahr ?? undefined }, ...(kandidat ? [kandidat.grund] : [])],
  };
}

/** Monat der Zahlung als „JJJJ-MM“ (für Texte). */
export function zahlungsMonat(d: Date): string {
  return monatSchluessel(d.getUTCFullYear(), d.getUTCMonth());
}
