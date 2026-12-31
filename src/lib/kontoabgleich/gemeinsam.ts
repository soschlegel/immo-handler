// Gemeinsame Grundsteuer-Lastschrift von selbst erkennen (Paket „konto3“, Entscheidung des Eigentümers „Ja, als
// Vorschlag“). Reine Funktion, Geld in ganzen Cent; das Ergebnis ist nie ein sicherer Treffer, nur ein fertig
// ausgerechneter Aufteilungs-Vorschlag für die Prüfliste.
//
// Regeln:
// 1. Kandidaten: Einheiten mit erfasster Jahres-Grundsteuer des Jahres, an denen die Person ändern darf (der Kontext
//    enthält nur solche). Gesucht wird je Gruppe (Regel 2); eine Gruppe mit mehr als `MAX_KANDIDATEN` (12) Einheiten
//    wird nicht durchsucht (2^12 Teilmengen); bleibt dadurch keine Gruppe übrig, gibt es keinen Versuch („zu_viele“).
// 2. Gesucht wird eine Teilmenge aus mindestens zwei Einheiten desselben Wohnobjekts oder derselben Eigentümer (gleiche
//    Menge wirksamer Eigentümer, `wirksam.ts`), deren Raten zusammen den Betrag ergeben. Rate = ein Viertel der
//    Jahresbeträge, der offene Rest des Jahres oder (Jahreszahler) der ganze Jahresbetrag bei nichts gebucht – mit der
//    Toleranz aus `istOffeneRate` (ein Cent je Einheit beim Viertel).
// 3. Ohne Anhaltspunkt im Umsatz (`hatAnhaltspunkt`: Empfänger bzw. Verwendungszweck nennt Grundsteuer, Gemeinde,
//    Stadt, Steueramt, Kasse, Kassen- oder Buchungszeichen, oder das Aktenzeichen einer Kandidaten-Einheit) zählt nur ein
//    Betrag, der auf den Cent passt: offener Rest, Summe der auf Cent gerundeten Viertel je Einheit oder genau ein
//    Viertel der Summe.
// 4. Eindeutig: genau eine passende Teilmenge – und keine einzelne Einheit passt allein. Sonst „mehrdeutig“ (die
//    Prüfliste nennt „mehrere Aufteilungen möglich“, nur mit Anhaltspunkt; ohne Anhaltspunkt gar nichts).
//    Paket „abgleich“: Passt genau eine Teilmenge als Viertelrate und alles andere nur als offener Rest, gilt die Viertelrate.
//    Beispiel: A und B je 73,00 €, zwei von vier Raten zu 36,50 € bezahlt → die dritte ist auch genau der Rest von A oder von B
//    allein; vorgeschlagen wird weiter A und B zusammen.
// 5. Die Zeilen rechnet `teileNachGrundsteuer` (kumuliert, letzte Rate gleicht Rundungen aus).
//
// Beispiele (Objekt X: A 72,95 €, B 72,97 €; Objekt Y, anderer Eigentümer: C 100,00 €; nichts gebucht):
//   36,47 € mit „Grundsteuer“ → eindeutig {A, B}: A 18,23 + B 18,24 (Viertel, Toleranz).
//   36,47 € ohne Anhaltspunkt → nichts (nur 36,48 € = 18,24 + 18,24 passt auf den Cent).
//   145,92 € → eindeutig {A, B} als Jahresbetrag (Jahreszahler).
//   A und B je 50,00 €, C 50,00 € im selben Objekt → 25,00 € passt zu {A,B}, {A,C}, {B,C} → mehrdeutig.

import { istOffeneRate, teileNachGrundsteuer } from "./aufteilung";

export const MAX_KANDIDATEN = 12;

export interface GsKandidat {
  wohnungId: string;
  wohnobjektId: string;
  /** sortierte Ids der wirksamen Eigentümer (null = keine erfasst) */
  eigentuemer: string | null;
  jahresCent: number;
  /** im Jahr schon gebucht (`gebuchtImJahr`) */
  gebuchtCent: number;
}

export type GemeinsamErgebnis =
  | { art: "eindeutig"; weise: "rate" | "rest" | "jahr"; zeilen: { wohnungId: string; cent: number }[] }
  | { art: "mehrdeutig"; anzahl: number }
  | { art: "keiner" }
  | { art: "zu_viele" };

const ANHALT = /grundsteuer|grundbesitzabgabe|\bgemeinde|\bstadt(?:kasse|verwaltung)?\b|steueramt|steuerkasse|kassenz|buchungszeichen|\bkasse\b/i;

/** Regel 3: Anhaltspunkt im Umsatz (Text) oder Aktenzeichen einer Einheit im Verwendungszweck (Normalform). */
export function hatAnhaltspunkt(text: string, zweckNormal: string, aktenzeichen: readonly (string | null)[]): boolean {
  return ANHALT.test(text) || aktenzeichen.some((a) => !!a && a.length >= 4 && zweckNormal.includes(a));
}

const rund4 = (c: number) => Math.floor((c + 2) / 4);

/** Regel 2 und 3 für eine Teilmenge. */
export function passt(betrag: number, s: readonly GsKandidat[], anhalt: boolean): "rate" | "rest" | "jahr" | null {
  const e = s.map((k) => ({ jahresCent: k.jahresCent, gebuchtCent: k.gebuchtCent }));
  if (!istOffeneRate(betrag, e)) return null;
  const jahr = s.reduce((x, k) => x + k.jahresCent, 0);
  const gebucht = s.reduce((x, k) => x + k.gebuchtCent, 0);
  const rest = jahr - gebucht;
  const weise = betrag === jahr && gebucht === 0 ? "jahr" : Math.abs(4 * betrag - jahr) <= 4 * s.length ? "rate" : "rest";
  if (anhalt) return weise;
  const exakt = betrag === rest || betrag === s.reduce((x, k) => x + rund4(k.jahresCent), 0) || 4 * betrag === jahr;
  return exakt ? weise : null;
}

/** Sucht die eine passende Teilmenge (siehe Dateikopf). */
export function findeGemeinsameRaten(betragCent: number, kandidaten: readonly GsKandidat[], anhalt: boolean): GemeinsamErgebnis {
  const betrag = Math.abs(betragCent);
  if (betrag === 0 || kandidaten.length < 2) return { art: "keiner" };
  const gruppen = new Map<string, GsKandidat[]>();
  for (const k of kandidaten) {
    for (const g of [`o:${k.wohnobjektId}`, ...(k.eigentuemer ? [`e:${k.eigentuemer}`] : [])]) gruppen.set(g, [...(gruppen.get(g) ?? []), k]);
  }
  const treffer = new Map<string, { s: GsKandidat[]; weise: "rate" | "rest" | "jahr" }>();
  let durchsucht = 0;
  let zuGross = 0;
  for (const liste of gruppen.values()) {
    if (liste.length < 2) continue;
    if (liste.length > MAX_KANDIDATEN) {
      zuGross++;
      continue;
    }
    durchsucht++;
    for (let maske = 1; maske < 1 << liste.length; maske++) {
      const s = liste.filter((_, i) => maske & (1 << i));
      if (s.length < 2) continue;
      const w = passt(betrag, s, anhalt);
      if (w) treffer.set(s.map((k) => k.wohnungId).sort().join(","), { s, weise: w });
    }
  }
  if (durchsucht === 0 && zuGross > 0) return { art: "zu_viele" };
  const einzelne = kandidaten.map((k) => passt(betrag, [k], anhalt)).filter((w) => w !== null);
  const einzeln = einzelne.length;
  if (treffer.size === 0) return { art: "keiner" };
  const alsRate = [...treffer].filter(([, t]) => t.weise === "rate");
  if (alsRate.length === 1 && einzelne.every((w) => w === "rest") && [...treffer.values()].every((t) => t === alsRate[0][1] || t.weise === "rest")) {
    treffer.clear();
    treffer.set(alsRate[0][0], alsRate[0][1]);
  } else if (treffer.size > 1 || einzeln > 0) return { art: "mehrdeutig", anzahl: treffer.size + einzeln };
  const [t] = [...treffer.values()];
  // feste Reihenfolge wie die Kandidaten
  const s = kandidaten.filter((k) => t.s.includes(k));
  const r = teileNachGrundsteuer(
    betrag,
    s.map((k) => ({ id: k.wohnungId, jahresCent: k.jahresCent, gebuchtCent: k.gebuchtCent })),
  );
  if (!r.ok) return { art: "keiner" };
  return { art: "eindeutig", weise: t.weise, zeilen: r.zeilen.map((z) => ({ wohnungId: z.id, cent: z.cent })) };
}
