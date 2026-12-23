// Erkenner „gemeinsame Grundsteuer-Lastschrift“ (Paket „konto3“). Reine Funktion; Regeln in `../gemeinsam.ts`.
//
// Greift nur bei einem Ausgang ohne gemerkte Zuordnung für diesen Umsatz: Eine gemerkte Aufteilung, Hausgeld- oder
// Darlehens-Zuordnung hätte schon vorher gegriffen (Reihenfolge der Erkenner); das Gegenkonto gehört keinem Darlehen,
// keinem Mietverhältnis und keiner Hausverwaltung (dann ist es keine Grundsteuer); der Verwendungszweck nennt kein
// gemerktes Kassenzeichen und kein Aktenzeichen genau einer Einheit (dann gilt der Erkenner für die einzelne
// Grundsteuer). Dasselbe Konto der Gemeinde mit einem gemerkten Kassenzeichen für eine andere Einheit schließt nicht aus. Ergebnis ist ein
// Vorschlag „Aufteilung“ nach erfasster Jahres-Grundsteuer, nie sicher; die Begründung nennt die Einheiten beim
// Anzeigen („Betrag entspricht den Raten von WE 2 und WE 3“). Mehrdeutig (nur mit Anhaltspunkt): kein Vorschlag, der
// Vorschlag des nächsten Erkenners bekommt den Hinweis „mehrere Aufteilungen möglich“.

import { gebuchtImJahr, monatVon } from "../aufteilung";
import { findeGemeinsameRaten, hatAnhaltspunkt, type GsKandidat } from "../gemeinsam";
import { leseGrundsteuer, schluesselNormal } from "../muster";
import type { ErkennUmsatz, Grund, Kontext, Vorschlag } from "../typen";

export type GemeinsamTreffer = { vorschlag: Vorschlag } | { mehrdeutig: Grund } | null;

function gemerkteIban(u: ErkennUmsatz, ctx: Kontext): boolean {
  const h = u.ibanHash;
  if (!h) return false;
  return (
    ctx.hausgeld.some((x) => x.ibanHash === h) ||
    ctx.darlehen.some((d) => d.ibans.includes(h)) ||
    ctx.mietverhaeltnisse.some((m) => m.ibans.some((i) => i.hash === h))
  );
}

export function pruefeGemeinsameLastschrift(u: ErkennUmsatz, ctx: Kontext): GemeinsamTreffer {
  if (u.betragCent >= 0 || gemerkteIban(u, ctx)) return null;
  const g = leseGrundsteuer(u.zweck);
  const jahr = g.jahr ?? u.datum.getUTCFullYear();
  const zweck = schluesselNormal(u.zweck);
  const kz = g.kassenzeichen ? schluesselNormal(g.kassenzeichen) : null;
  // ein Kassenzeichen bzw. Aktenzeichen genau einer Einheit → einzelne Grundsteuer (anderer Erkenner)
  if (kz && ctx.grundsteuerZuordnungen.some((z) => z.kassenzeichen === kz)) return null;
  const imJahr = ctx.grundsteuern.filter((x) => x.jahr === jahr && x.betragCent > 0 && x.wohnobjektId);
  const perAkte = new Set(imJahr.filter((x) => x.aktenzeichen && x.aktenzeichen.length >= 4 && zweck.includes(x.aktenzeichen)).map((x) => x.wohnungId));
  if (perAkte.size === 1) return null;
  const monat = monatVon(u.datum);
  const kandidaten: GsKandidat[] = imJahr.map((x) => ({
    wohnungId: x.wohnungId,
    wohnobjektId: x.wohnobjektId!,
    eigentuemer: x.eigentuemer ?? null,
    jahresCent: x.betragCent,
    gebuchtCent: gebuchtImJahr(ctx.grundsteuerGebucht ?? [], x.wohnungId, jahr, monat),
  }));
  const anhalt = hatAnhaltspunkt(`${u.gegenseite} ${u.zweck}`, zweck, imJahr.map((x) => x.aktenzeichen));
  const r = findeGemeinsameRaten(u.betragCent, kandidaten, anhalt);
  if (r.art === "mehrdeutig") return anhalt ? { mehrdeutig: { code: "aufteilung_mehrdeutig", wert: String(r.anzahl) } } : null;
  if (r.art !== "eindeutig") return null;
  const betrag = -u.betragCent;
  return {
    vorschlag: {
      art: "AUFTEILUNG",
      sicher: false,
      ziel: { kategorie: "GRUNDSTEUER", jahr, ...(kz ? { kassenzeichen: kz } : {}) },
      gruende: [{ code: "aufteilung_erkannt", wert: r.weise, cent: betrag, jahr }],
      aufteilung: {
        kategorie: "GRUNDSTEUER",
        regel: "GRUNDSTEUER",
        erkannt: true,
        zeilen: r.zeilen.map((z) => ({ wohnungId: z.wohnungId, betragCent: z.cent })),
        hinweise: [],
      },
    },
  };
}
