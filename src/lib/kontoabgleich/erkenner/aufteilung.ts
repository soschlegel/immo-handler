// Erkenner für gemerkte Aufteilungen (Paket „aufteilen“). Reine Funktion, Geld in Cent.
//
// Regeln:
// - Treffer: Das Gegenkonto (IBAN-Hash) gehört zu einer gemerkten Aufteilung, deren Schlüssel (falls gemerkt) im
//   Verwendungszweck steht, und die Kategorie passt zur Richtung. Eine Aufteilung mit Schlüssel geht einer ohne vor.
//   Eine Aufteilung ohne Schlüssel greift nicht, wenn der Zweck ein Kassenzeichen, eine Vertragsnummer, ein
//   Aktenzeichen oder eine Darlehensnummer nennt, die einer einzelnen Einheit bzw. einem Darlehen gehört (dann gilt
//   der Erkenner dafür). Mehrere gleichwertige Treffer → kein Treffer.
// - Paket „abgleich“: Eine ohne Umsatz hinterlegte Aufteilung hat nur einen Schlüssel (z. B. das Kassenzeichen) und kein
//   Gegenkonto; sie greift bei jedem Umsatz mit diesem Schlüssel, geht einer mit Gegenkonto nach und ist nie sicher.
// - Beträge nach der Regel der Aufteilung (`../aufteilung.ts`): nach erfasster Jahres-Grundsteuer des Jahres (Jahr aus
//   dem Verwendungszweck, sonst des Umsatzes; Rest = Jahresbetrag − schon gebucht, `gebuchtImJahr`), feste Anteile, gleichmäßig oder
//   nach Wohnfläche. Fehlt eine Grundlage, enthält der Vorschlag nur die Orte (Aufteilung von Hand).
// - Sicher nur bei der Regel „nach erfasster Jahres-Grundsteuer“ mit Kategorie Grundsteuer, für alle Einheiten
//   erfasstem Jahresbetrag, ohne Hinweis und wenn der Umsatz der offenen Rate entspricht (`istOffeneRate`).
//   „Schon gebucht?“ je Zeile prüft der Dienst danach (`mitAufteilBefund`). Beispiel: A 72,95 €, B 72,97 €, nichts
//   gebucht, Abbuchung 36,47 € → sicher, A 18,23 € + B 18,24 €.

import { kategoriePasstZuArt } from "@/lib/finanzen";
import { gebuchtImJahr, monatVon, teileGleich, teileNachGewichten, teileNachGrundsteuer, teileNachWohnflaeche, type AufteilHinweis } from "../aufteilung";
import { leseGrundsteuer, schluesselNormal } from "../muster";
import type { AufteilZeile, ErkennUmsatz, Grund, Kontext, KontextAufteilung, Vorschlag } from "../typen";

function nenntEinzelnenSchluessel(zweck: string, ctx: Kontext): boolean {
  const lang = (x: string | null | undefined): x is string => !!x && x.length >= 4;
  const schluessel = [
    ...ctx.grundsteuerZuordnungen.map((z) => z.kassenzeichen),
    ...ctx.hausgeld.map((h) => h.vertragsnummer),
    ...ctx.grundsteuern.map((g) => g.aktenzeichen),
    ...ctx.darlehen.flatMap((d) => [d.nummer, ...d.nummernGemerkt]),
  ].filter(lang);
  return schluessel.some((k) => zweck.includes(k));
}

function zeilenFuer(a: KontextAufteilung, betrag: number, jahr: number, monat: string, ctx: Kontext): { zeilen: AufteilZeile[] | null; hinweise: AufteilHinweis[]; offeneRate: boolean } {
  const ort = (t: KontextAufteilung["teile"][number]) => (t.wohnungId ? { wohnungId: t.wohnungId } : { wohnobjektId: t.wohnobjektId! });
  const mit = (cent: number[]) => a.teile.map((t, i) => ({ ...ort(t), betragCent: cent[i] }));
  switch (a.regel) {
    case "GRUNDSTEUER": {
      if (a.teile.some((t) => !t.wohnungId)) return { zeilen: null, hinweise: ["nur_einheiten"], offeneRate: false };
      const r = teileNachGrundsteuer(
        betrag,
        a.teile.map((t) => ({
          id: t.wohnungId!,
          jahresCent: ctx.grundsteuern.find((g) => g.wohnungId === t.wohnungId && g.jahr === jahr)?.betragCent ?? null,
          gebuchtCent: gebuchtImJahr(ctx.grundsteuerGebucht ?? [], t.wohnungId!, jahr, monat),
        })),
      );
      if (!r.ok) return { zeilen: null, hinweise: [r.hinweis], offeneRate: false };
      return { zeilen: mit(r.zeilen.map((z) => z.cent)), hinweise: r.hinweise, offeneRate: r.offeneRate };
    }
    case "FEST":
      return { zeilen: mit(teileNachGewichten(betrag, a.teile.map((t) => t.promille ?? 0))), hinweise: [], offeneRate: false };
    case "GLEICH":
      return { zeilen: mit(teileGleich(betrag, a.teile.length)), hinweise: [], offeneRate: false };
    case "WOHNFLAECHE": {
      if (a.teile.some((t) => !t.wohnungId)) return { zeilen: null, hinweise: ["nur_einheiten"], offeneRate: false };
      const cent = teileNachWohnflaeche(betrag, a.teile.map((t) => t.flaecheHundertstel));
      return cent ? { zeilen: mit(cent), hinweise: [], offeneRate: false } : { zeilen: null, hinweise: ["wohnflaeche_fehlt"], offeneRate: false };
    }
  }
}

export function erkenneAufteilung(u: ErkennUmsatz, ctx: Kontext): Vorschlag | null {
  if (!ctx.aufteilungen?.length || u.betragCent === 0) return null;
  const zweck = schluesselNormal(u.zweck);
  const richtung = u.betragCent > 0 ? "EINNAHME" : "AUSGABE";
  const passend = ctx.aufteilungen.filter((a) => (a.ibanHash ? a.ibanHash === u.ibanHash : !!a.schluessel) && (!a.schluessel || zweck.includes(a.schluessel)) && kategoriePasstZuArt(a.kategorie, richtung));
  const mitIban = passend.filter((a) => a.schluessel && a.ibanHash);
  const mitSchluessel = mitIban.length > 0 ? mitIban : passend.filter((a) => a.schluessel);
  const kandidaten = mitSchluessel.length > 0 ? mitSchluessel : passend;
  if (kandidaten.length !== 1) return null;
  const a = kandidaten[0];
  if (!a.schluessel && nenntEinzelnenSchluessel(zweck, ctx)) return null;
  const betrag = Math.abs(u.betragCent);
  const jahr = (a.kategorie === "GRUNDSTEUER" ? leseGrundsteuer(u.zweck).jahr : null) ?? u.datum.getUTCFullYear();
  const r = zeilenFuer(a, betrag, jahr, monatVon(u.datum), ctx);
  const sicher = a.ibanHash !== null && a.regel === "GRUNDSTEUER" && a.kategorie === "GRUNDSTEUER" && richtung === "AUSGABE" && r.zeilen !== null && r.offeneRate && r.hinweise.length === 0 && r.zeilen.every((z) => z.betragCent > 0);
  const gruende: Grund[] = [{ code: "aufteilung_gemerkt", wert: a.regel }, { code: a.ibanHash ? "iban_bekannt" : "iban_unbekannt" }];
  if (sicher) gruende.push({ code: "aufteilung_offene_rate", cent: betrag, jahr });
  for (const h of r.hinweise) gruende.push({ code: "aufteilung_hinweis", wert: h });
  if (!r.zeilen) gruende.push({ code: "aufteilung_von_hand" });
  return {
    art: "AUFTEILUNG",
    sicher,
    ziel: { kategorie: a.kategorie, jahr },
    gruende,
    aufteilung: {
      kategorie: a.kategorie,
      zuordnungId: a.id,
      regel: a.regel,
      zeilen: r.zeilen,
      orte: a.teile.map((t) => (t.wohnungId ? { wohnungId: t.wohnungId } : { wohnobjektId: t.wohnobjektId! })),
      hinweise: r.hinweise,
    },
  };
}
