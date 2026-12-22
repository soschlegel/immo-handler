// Erkenner für Darlehensrate, Grundsteuer, Kaution und Bankzinsen (Paket „konto“). Reine Funktionen, Geld in Cent.
//
// Regeln:
// - Darlehensrate (nur Ausgänge): Darlehensnummer, Tilgung und Zins aus dem Verwendungszweck (Muster in
//   `../muster.ts`). Das Darlehen über die Nummer (erfasst oder gemerkt; eine erfasste Nummer wie „DL-4471-0815“ zählt
//   auch, wenn sie ohne Leer- und Satzzeichen im Zweck steht), sonst über eine gemerkte IBAN. Sicher, wenn
//   die IBAN diesem Darlehen bestätigt zugeordnet ist, die Nummer (falls am Darlehen erfasst) passt und
//   Tilgung + Zins genau den Betrag ergeben. Beispiel: Tilgung 116,48 € + Zins 270,17 € = 386,65 € → sicher.
//   Stimmt die Summe nicht oder fehlt eine Angabe → Vorschlag.
// - Grundsteuer (nur Ausgänge): Stichwort und Kassenzeichen; die Einheit über ein gemerktes Kassenzeichen oder das
//   Aktenzeichen der erfassten Grundsteuer. Passend ist der Betrag, wenn er dem Jahresbetrag oder einer
//   Vierteljahresrate (Jahresbetrag / 4, auf den Cent gerundet) der erfassten Grundsteuer des Jahres entspricht.
//   Sicher nur mit gemerkter Zuordnung von Kassenzeichen und IBAN. Beispiel: Jahresbetrag 169,44 €, Rate 42,36 €.
// - Kaution: nur ein Hinweis-Vorschlag ohne Buchung („bitte am Mietverhältnis eintragen“).
// - Zinsen, Steuern und Entgelte der Bank (ohne IBAN der Gegenseite): Vorschlag „ohne Bezug zur Vermietung“.

import { istBankzins, istDarlehensrate, istKaution, leseDarlehen, leseGrundsteuer, schluesselNormal } from "../muster";
import type { ErkennUmsatz, Grund, Kontext, Vorschlag } from "../typen";
import { nameNormal } from "../umsatz";

export function erkenneDarlehen(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  if (u.betragCent >= 0 || !istDarlehensrate(u.zweck)) return null;
  const a = leseDarlehen(u.zweck);
  // Nummer aus dem Muster; sonst eine erfasste Darlehensnummer (z. B. „DL-4471-0815“), die im Zweck vorkommt
  const zweckSchluessel = schluesselNormal(u.zweck);
  const genannt = a.nummer ? null : ctx.darlehen.find((d) => d.nummer && d.nummer.length >= 6 && zweckSchluessel.includes(d.nummer));
  const nummer = a.nummer ? schluesselNormal(a.nummer) : (genannt?.nummer ?? null);
  const perNummer = nummer ? ctx.darlehen.filter((d) => d.nummer === nummer || d.nummernGemerkt.includes(nummer)) : [];
  const perIban = u.ibanHash ? ctx.darlehen.filter((d) => d.ibans.includes(u.ibanHash!)) : [];
  const d = perNummer.length === 1 ? perNummer[0] : perNummer.length === 0 && perIban.length === 1 ? perIban[0] : null;
  const gruende: Grund[] = [];
  gruende.push(d ? { code: "darlehen_nummer", wert: a.nummer ?? undefined } : { code: "darlehen_unbekannt", wert: a.nummer ?? undefined });
  // (Nummer aus den Stammdaten erkannt: kein Wert aus dem Zweck nötig)
  const betrag = -u.betragCent;
  const vollstaendig = a.tilgungCent !== null && a.zinsCent !== null;
  const summeOk = vollstaendig && a.tilgungCent! + a.zinsCent! === betrag;
  if (!vollstaendig) gruende.push({ code: "angaben_fehlen" });
  else gruende.push(summeOk ? { code: "summe_passt", cent: betrag } : { code: "summe_stimmt_nicht", cent: a.tilgungCent! + a.zinsCent!, cent2: betrag });
  const ibanPasst = !!d && !!u.ibanHash && d.ibans.includes(u.ibanHash);
  if (d) gruende.push({ code: ibanPasst ? "iban_bekannt" : "iban_unbekannt" });
  const nummerPasst = !!d && (d.nummer === null || d.nummer === nummer);
  return {
    art: "DARLEHEN",
    sicher: !!d && ibanPasst && nummerPasst && summeOk,
    ziel: {
      darlehenId: d?.id,
      zinsCent: summeOk ? a.zinsCent! : undefined,
      tilgungCent: summeOk ? a.tilgungCent! : undefined,
      saldoCent: a.saldoCent ?? undefined,
      vertragsnummer: nummer ?? undefined,
    },
    gruende,
  };
}

/** Passt der Betrag zur Grundsteuer des Jahres (Jahresbetrag oder Vierteljahresrate)? */
export function grundsteuerPasst(betragCent: number, jahresCent: number): boolean {
  return betragCent === jahresCent || Math.abs(betragCent * 4 - jahresCent) < 4;
}

export function erkenneGrundsteuer(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  if (u.betragCent >= 0) return null;
  const g = leseGrundsteuer(u.zweck);
  if (!g.treffer) return null;
  const kz = g.kassenzeichen ? schluesselNormal(g.kassenzeichen) : null;
  const jahr = g.jahr ?? u.datum.getUTCFullYear();
  const gemerkt = kz ? ctx.grundsteuerZuordnungen.filter((z) => z.kassenzeichen === kz) : [];
  const perAkte = kz ? [...new Set(ctx.grundsteuern.filter((x) => x.aktenzeichen === kz).map((x) => x.wohnungId))] : [];
  const wohnungId = gemerkt.length === 1 ? gemerkt[0].wohnungId : gemerkt.length === 0 && perAkte.length === 1 ? perAkte[0] : undefined;
  const gruende: Grund[] = [{ code: wohnungId ? "grundsteuer_kassenzeichen" : "grundsteuer_unbekannt", wert: g.kassenzeichen ?? undefined }];
  const gs = wohnungId ? ctx.grundsteuern.find((x) => x.wohnungId === wohnungId && x.jahr === jahr) : undefined;
  const betrag = -u.betragCent;
  const passt = !!gs && grundsteuerPasst(betrag, gs.betragCent);
  if (wohnungId && !gs) gruende.push({ code: "grundsteuer_fehlt", jahr });
  if (gs) gruende.push(passt ? { code: "betrag_passt", cent: betrag } : { code: "betrag_weicht_ab", cent: betrag, cent2: gs.betragCent });
  const ibanPasst = gemerkt.length === 1 && !!u.ibanHash && gemerkt[0].ibanHash === u.ibanHash;
  if (wohnungId) gruende.push({ code: ibanPasst ? "iban_bekannt" : "iban_unbekannt" });
  return {
    art: "GRUNDSTEUER",
    sicher: !!wohnungId && ibanPasst && passt,
    ziel: { wohnungId, kassenzeichen: kz ?? undefined, jahr },
    gruende,
  };
}

export function erkenneKaution(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  if (!istKaution(u.zweck)) return null;
  const perIban = u.ibanHash ? ctx.mietverhaeltnisse.filter((mv) => mv.ibans.some((i) => i.hash === u.ibanHash)) : [];
  const g = nameNormal(u.gegenseite);
  const perName = g.length >= 3 ? ctx.mietverhaeltnisse.filter((mv) => mv.mieterNamen.some((n) => n.length >= 3 && (g.includes(n) || n.includes(g)))) : [];
  const mv = perIban.length === 1 ? perIban[0] : perIban.length === 0 && perName.length === 1 ? perName[0] : undefined;
  return {
    art: "KAUTION",
    sicher: false,
    ziel: mv ? { mietverhaeltnisId: mv.id, wohnungId: mv.wohnungId } : {},
    gruende: [{ code: "kaution", cent: u.betragCent }, ...(mv ? [{ code: perIban.length === 1 ? "iban_bekannt" : "name_passt" } as Grund] : [])],
  };
}

export function erkenneBankzins(u: ErkennUmsatz): Vorschlag | null {
  if (!istBankzins(u.zweck, !u.iban)) return null;
  return { art: "OHNE_BEZUG", sicher: false, ziel: {}, gruende: [{ code: "bankzins" }] };
}
