// Erkenner für Zahlungen an bzw. von der Hausverwaltung (Paket „konto“): Hausgeld, Sonderumlage und
// Abrechnungsergebnis. Reine Funktionen, Geld in Cent.
//
// Regeln:
// - Die Einheit ergibt sich aus der Vertragsnummer vor dem Bindestrich, die der Anwender einmal je Einheit bestätigt.
// - Hausgeld (nur Ausgänge): Hausgeld- und Rücklagenbetrag aus dem Verwendungszweck; ihre Summe muss den Betrag
//   ergeben (ohne Rücklagenangabe muss der Hausgeldbetrag allein stimmen). Sicher, wenn Vertragsnummer und IBAN
//   gemeinsam bestätigt sind, die Summe stimmt und der Betrag dem zuletzt bestätigten Hausgeld entspricht (ein neuer
//   Wirtschaftsplan wird einmal bestätigt). Beispiel: „33.10000001-10.26 Hausgeld 686,56 Ruecklage 203,44“, Ausgang
//   890,00 € → Hausgeld 890,00 € an der Einheit, Rücklagenanteil 203,44 € (vorläufige Zuführung).
// - Sonderumlage: immer Vorschlag (Vorgabe Instandhaltung an der Einheit, wählbar Hausgeld); die steuerliche
//   Einordnung hängt vom Zweck ab (Erhaltung, Modernisierung, Rücklage).
// - Abrechnungsergebnis (Jahresabrechnung): immer Vorschlag; Eingang = Erstattung, Ausgang = Nachzahlung Hausgeld an
//   der Einheit, mit Verweis auf die Hausgeld-Abrechnung des Jahres.

import { istHausgeld, istSonderumlage, leseHausgeld, leseVertragsnummer, leseWegErgebnis, schluesselNormal } from "../muster";
import type { ErkennUmsatz, Grund, Kontext, Vorschlag } from "../typen";

function zuordnung(u: ErkennUmsatz, ctx: Kontext) {
  const roh = leseVertragsnummer(u.zweck);
  const nummer = roh ? schluesselNormal(roh) : null;
  const z = nummer ? ctx.hausgeld.find((h) => h.vertragsnummer === nummer) : undefined;
  const hvBekannt = !!u.ibanHash && ctx.hausgeld.some((h) => h.ibanHash === u.ibanHash);
  return { roh, nummer, z, hvBekannt, ibanPasst: !!z && !!u.ibanHash && z.ibanHash === u.ibanHash };
}

function vertragGrund(roh: string | null, bekannt: boolean): Grund {
  return roh ? { code: bekannt ? "vertrag_bekannt" : "vertrag_unbekannt", wert: roh } : { code: "angaben_fehlen" };
}

export function erkenneSonderumlage(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  if (!istSonderumlage(u.zweck)) return null;
  const a = zuordnung(u, ctx);
  return {
    art: "SONDERUMLAGE",
    sicher: false,
    ziel: { wohnungId: a.z?.wohnungId, vertragsnummer: a.nummer ?? undefined, kategorie: "INSTANDHALTUNG" },
    gruende: [vertragGrund(a.roh, !!a.z), { code: "sonderumlage" }, { code: "sonderumlage_steuer" }],
  };
}

export function erkenneWegErgebnis(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  const e = leseWegErgebnis(u.zweck);
  if (!e.treffer) return null;
  const a = zuordnung(u, ctx);
  if (!a.roh && !a.hvBekannt) return null;
  return {
    art: "WEG_ERGEBNIS",
    sicher: false,
    ziel: { wohnungId: a.z?.wohnungId, vertragsnummer: a.nummer ?? undefined, jahr: e.jahr ?? undefined },
    gruende: [vertragGrund(a.roh, !!a.z), { code: "weg_ergebnis", cent: u.betragCent, jahr: e.jahr ?? undefined }],
  };
}

export function erkenneHausgeld(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  if (u.betragCent >= 0 || !istHausgeld(u.zweck)) return null;
  const h = leseHausgeld(u.zweck);
  const a = zuordnung(u, ctx);
  const betrag = -u.betragCent;
  const gruende: Grund[] = [vertragGrund(a.roh, !!a.z)];
  const summe = h.hausgeldCent === null ? null : h.hausgeldCent + (h.ruecklageCent ?? 0);
  const summeOk = summe === betrag;
  if (h.hausgeldCent === null) gruende.push({ code: "angaben_fehlen" });
  else gruende.push(summeOk ? { code: "summe_passt", cent: betrag } : { code: "summe_stimmt_nicht", cent: summe ?? 0, cent2: betrag });
  if (a.z) gruende.push({ code: a.ibanPasst ? "iban_bekannt" : "iban_unbekannt" });
  const betragBekannt = !!a.z && a.z.betragCent === betrag;
  if (a.z && summeOk && a.z.betragCent !== null && !betragBekannt) gruende.push({ code: "hausgeld_neu", cent: betrag, cent2: a.z.betragCent });
  return {
    art: "HAUSGELD",
    sicher: !!a.z && a.ibanPasst && summeOk && betragBekannt,
    ziel: {
      wohnungId: a.z?.wohnungId,
      vertragsnummer: a.nummer ?? undefined,
      monat: h.monat ?? undefined,
      hausgeldCent: summeOk ? (h.hausgeldCent ?? undefined) : undefined,
      ruecklageCent: summeOk ? (h.ruecklageCent ?? undefined) : undefined,
    },
    gruende,
  };
}
