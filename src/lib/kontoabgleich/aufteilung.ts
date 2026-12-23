// Aufteilung eines Umsatzes auf mehrere Einheiten bzw. Objekte (Paket „aufteilen“, Entscheidung des Eigentümers
// „Ja, mit gemerkter Aufteilung“). Reine Funktionen, Geld in ganzen Cent, Ergebnisse werden nie gespeichert.
//
// Regeln:
// 1. Grundsteuer nach erfasster Jahres-Grundsteuer (`teileNachGrundsteuer`): Für jede Einheit muss die Jahres-Grundsteuer
//    des Jahres erfasst sein, sonst gibt es keinen Vorschlag (Aufteilung von Hand). Gerechnet wird kumuliert: Nach
//    dieser Rate sind insgesamt P = (schon gebuchte Grundsteuer aller Einheiten im Jahr) + Rate bezahlt; jede Einheit
//    soll dann ihren Anteil Jahresbetrag × P / Jahressumme haben. Die Zeile ist dieser Anteil minus das bei ihr schon
//    Gebuchte, auf Cent nach der größten Nachkommastelle verteilt (bei Gleichstand die frühere Zeile). So ergeben
//    (a) die Zeilen genau die Rate und (b) über alle Raten des Jahres je Einheit genau den Jahresbetrag, sobald die
//    Raten zusammen die Jahressumme ergeben – die letzte Rate gleicht Rundungen aus.
//    Beispiel: A 72,95 €, B 72,97 € (Summe 145,92 €), Raten 36,47 / 36,47 / 36,47 / 36,51 €:
//      Rate 1 → A 18,23 + B 18,24; Rate 2 → A 18,24 + B 18,23; Rate 3 → A 18,23 + B 18,24; Rate 4 → A 18,25 + B 18,26
//      → A 72,95 €, B 72,97 €.
//    Hinweise: Übersteigt P die Jahressumme oder entspricht die Rate weder einem Viertel der Jahressumme (Toleranz
//    ein Cent je Einheit) noch dem offenen Rest des Jahres, wird trotzdem nach Verhältnis aufgeteilt, mit Hinweis
//    „raten_weichen_ab“. Wäre eine Zeile negativ (bei einer Einheit ist mehr gebucht als ihr Anteil), wird die Rate
//    nur nach dem Verhältnis der Jahresbeträge geteilt, Hinweis „gebucht_weicht_ab“.
//    Schon gebucht zählt jede Grundsteuer-Buchung der Einheit im Jahr (`gebuchtImJahr`), außer nicht verknüpften
//    Buchungen im Monat des Umsatzes: Sie sind womöglich genau diese Rate („schon gebucht?“ meldet sie zum
//    Verknüpfen). Beispiel: B hat am 02.05. von Hand 18,24 € gebucht, Abbuchung am 15.05. → B zählt ohne diese 18,24 €.
// 2. Offene Rate (`istOffeneRate`, Bedingung für das sofortige Buchen einer gemerkten Aufteilung): Die Rate ist
//    höchstens der offene Rest des Jahres (Jahressumme − schon gebucht) und entspricht entweder genau diesem Rest
//    oder einem Viertel der Jahressumme (Toleranz ein Cent je Einheit). Beispiel: Summe 145,92 €, Rate 36,47 € →
//    offen; vierte Rate 36,51 € bei 109,41 € gebucht → Rest 36,51 € → offen; 50,00 € → nicht offen.
// 3. Feste Anteile (`teileNachGewichten`, Promille), gleichmäßig (`teileGleich`) und nach Wohnfläche
//    (`teileNachWohnflaeche`): nach dem Verhältnis, größte Nachkommastelle zuerst (Gleichstand: frühere Zeile).
//    Beispiel gleichmäßig: 100,01 € auf drei → 33,34 / 33,34 / 33,33 €. Nach Wohnfläche braucht jede Einheit eine
//    Wohnfläche, sonst kein Vorschlag (Hinweis „wohnflaeche_fehlt“). Feste Anteile aus einer Aufteilung in Euro
//    (`promilleAus`) runden ebenso, die Summe ist immer 1000.
// 4. Zeilen prüfen (`pruefeZeilen`): mindestens zwei Zeilen, jeder Ort höchstens einmal, jeder Betrag > 0, Summe genau
//    der Betrag des Umsatzes. Rest = Umsatz − Summe der eingegebenen Beträge (`restCent`).

export const AUFTEIL_REGELN = ["GRUNDSTEUER", "FEST", "GLEICH", "WOHNFLAECHE"] as const;
export type AufteilRegel = (typeof AUFTEIL_REGELN)[number];

export const AUFTEIL_REGEL_TEXT: Record<AufteilRegel, string> = {
  GRUNDSTEUER: "nach erfasster Jahres-Grundsteuer",
  FEST: "feste Anteile",
  GLEICH: "gleichmäßig",
  WOHNFLAECHE: "nach Wohnfläche",
};

export type AufteilHinweis = "raten_weichen_ab" | "gebucht_weicht_ab" | "jahresbetrag_fehlt" | "wohnflaeche_fehlt" | "nur_einheiten";

export const AUFTEIL_HINWEIS_TEXT: Record<AufteilHinweis, string> = {
  raten_weichen_ab: "Die Raten passen nicht zur Summe der erfassten Jahres-Grundsteuer – Vorschlag nach dem Verhältnis der Jahresbeträge, bitte prüfen.",
  gebucht_weicht_ab: "Bei einer Einheit ist schon mehr Grundsteuer gebucht als ihr Anteil – Vorschlag nur nach dem Verhältnis der Jahresbeträge, bitte prüfen.",
  jahresbetrag_fehlt: "Für mindestens eine Einheit ist keine Grundsteuer des Jahres erfasst – bitte von Hand aufteilen oder die Grundsteuer erfassen.",
  wohnflaeche_fehlt: "Für mindestens eine Einheit fehlt die Wohnfläche – bitte von Hand aufteilen oder die Wohnfläche erfassen.",
  nur_einheiten: "Nach Grundsteuer bzw. Wohnfläche lässt sich nur auf Einheiten aufteilen, nicht auf ein Wohnobjekt.",
};

/** Verteilt `gesamt` (≥ 0) nach Gewichten (≥ 0); größte Nachkommastelle zuerst, bei Gleichstand die frühere Stelle. */
export function verteile(gesamt: number, gewichte: readonly number[]): number[] {
  const summe = gewichte.reduce((s, g) => s + BigInt(g), BigInt(0));
  if (gewichte.length === 0) return [];
  if (summe <= BigInt(0)) return gewichte.map(() => 0);
  return mitRest(gewichte.map((g) => BigInt(gesamt) * BigInt(g)), summe, gesamt);
}

/** Zähler je Stelle (in Einheiten von 1/nenner) → ganze Cent, Summe genau `gesamt`. */
function mitRest(zaehler: readonly bigint[], nenner: bigint, gesamt: number): number[] {
  const teile = zaehler.map((z, i) => ({ i, cent: Number(z / nenner), rest: z % nenner }));
  let offen = gesamt - teile.reduce((s, t) => s + t.cent, 0);
  const reihenfolge = [...teile].sort((a, b) => (b.rest > a.rest ? 1 : b.rest < a.rest ? -1 : a.i - b.i));
  for (const t of reihenfolge) {
    if (offen <= 0) break;
    t.cent += 1;
    offen -= 1;
  }
  return teile.map((t) => t.cent);
}

/** Grundsteuer-Buchungen einer Einheit je Monat „JJJJ-MM“ (Ausgaben − Erstattungen), getrennt nach verknüpft. */
export interface GebuchtEintrag {
  wohnungId: string;
  monat: string;
  cent: number;
  /** mit einem Kontoumsatz verknüpft */
  verknuepft: boolean;
}

/** Regel 1: im Jahr schon gebuchte Grundsteuer der Einheit (ohne nicht verknüpfte Buchungen im Monat des Umsatzes). */
export function gebuchtImJahr(liste: readonly GebuchtEintrag[], wohnungId: string, jahr: number, monatDesUmsatzes: string): number {
  return liste
    .filter((g) => g.wohnungId === wohnungId && g.monat.startsWith(`${jahr}-`) && !(g.monat === monatDesUmsatzes && !g.verknuepft))
    .reduce((s, g) => s + g.cent, 0);
}

/** „JJJJ-MM“ eines Datums (UTC). */
export const monatVon = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

export interface GrundsteuerEinheit {
  id: string;
  /** erfasste Jahres-Grundsteuer des Jahres (null = nicht erfasst) */
  jahresCent: number | null;
  /** im Jahr schon gebuchte Grundsteuer an der Einheit (Ausgaben − Erstattungen) */
  gebuchtCent: number;
}

export type GrundsteuerAufteilung =
  | { ok: true; zeilen: { id: string; cent: number }[]; hinweise: AufteilHinweis[]; offeneRate: boolean }
  | { ok: false; hinweis: "jahresbetrag_fehlt"; fehlend: string[] };

/** Regel 2: entspricht die Rate der noch offenen Rate des Jahres? */
export function istOffeneRate(rateCent: number, einheiten: readonly { jahresCent: number; gebuchtCent: number }[]): boolean {
  const jahr = einheiten.reduce((s, e) => s + e.jahresCent, 0);
  const rest = einheiten.reduce((s, e) => s + e.jahresCent - e.gebuchtCent, 0);
  if (rateCent <= 0 || rateCent > rest) return false;
  return rateCent === rest || Math.abs(4 * rateCent - jahr) <= 4 * einheiten.length;
}

/** Regel 1 (siehe Dateikopf). */
export function teileNachGrundsteuer(rateCent: number, einheiten: readonly GrundsteuerEinheit[]): GrundsteuerAufteilung {
  const fehlend = einheiten.filter((e) => e.jahresCent === null || e.jahresCent <= 0).map((e) => e.id);
  if (fehlend.length > 0 || einheiten.length === 0) return { ok: false, hinweis: "jahresbetrag_fehlt", fehlend };
  const liste = einheiten.map((e) => ({ id: e.id, jahresCent: e.jahresCent!, gebuchtCent: e.gebuchtCent }));
  const J = BigInt(liste.reduce((s, e) => s + e.jahresCent, 0));
  const P = BigInt(liste.reduce((s, e) => s + e.gebuchtCent, 0) + rateCent);
  const hinweise: AufteilHinweis[] = [];
  const offeneRate = istOffeneRate(rateCent, liste);
  if (!offeneRate || P > J) hinweise.push("raten_weichen_ab");
  // kumuliert: Anteil nach dieser Rate minus schon gebucht (in Einheiten von 1/J)
  const zaehler = liste.map((e) => BigInt(e.jahresCent) * P - BigInt(e.gebuchtCent) * J);
  let cent: number[];
  if (zaehler.some((z) => z < BigInt(0))) {
    hinweise.push("gebucht_weicht_ab");
    cent = verteile(
      rateCent,
      liste.map((e) => e.jahresCent),
    );
  } else {
    cent = mitRest(zaehler, J, rateCent);
  }
  return { ok: true, zeilen: liste.map((e, i) => ({ id: e.id, cent: cent[i] })), hinweise: [...new Set(hinweise)], offeneRate };
}

/** Regel 3: feste Anteile (z. B. Promille). */
export function teileNachGewichten(betragCent: number, gewichte: readonly number[]): number[] {
  return verteile(betragCent, gewichte);
}

/** Regel 3: gleichmäßig auf `anzahl` Zeilen. */
export function teileGleich(betragCent: number, anzahl: number): number[] {
  return verteile(
    betragCent,
    Array.from({ length: anzahl }, () => 1),
  );
}

/** Regel 3: nach Wohnfläche (in Hundertstel m²); null, wenn eine Fläche fehlt. */
export function teileNachWohnflaeche(betragCent: number, flaechen: readonly (number | null)[]): number[] | null {
  if (flaechen.length === 0 || flaechen.some((f) => f === null || f <= 0)) return null;
  return verteile(betragCent, flaechen as number[]);
}

/** Regel 3: feste Anteile in Promille aus Beträgen (Summe 1000). */
export function promilleAus(betraege: readonly number[]): number[] {
  return verteile(1000, betraege);
}

/** Regel 4: Rest = Umsatz − Summe der Zeilen (Zeilen ohne gültigen Betrag zählen nicht). */
export function restCent(umsatzCent: number, zeilen: readonly (number | null)[]): number {
  return Math.abs(umsatzCent) - zeilen.reduce<number>((s, c) => s + (c ?? 0), 0);
}

export type ZeilenFehler = "zu_wenige" | "ort_doppelt" | "ort_fehlt" | "betrag_fehlt" | "summe";

/** Regel 4: Zeilen prüfen; liefert den ersten Fehler oder null. */
export function pruefeZeilen(umsatzCent: number, zeilen: readonly { ort: string | null; cent: number | null }[]): ZeilenFehler | null {
  if (zeilen.length < 2) return "zu_wenige";
  if (zeilen.some((z) => !z.ort)) return "ort_fehlt";
  if (new Set(zeilen.map((z) => z.ort)).size !== zeilen.length) return "ort_doppelt";
  if (zeilen.some((z) => z.cent === null || z.cent <= 0)) return "betrag_fehlt";
  if (restCent(umsatzCent, zeilen.map((z) => z.cent)) !== 0) return "summe";
  return null;
}

export const ZEILEN_FEHLER_TEXT: Record<ZeilenFehler, string> = {
  zu_wenige: "Bitte mindestens zwei Zeilen angeben.",
  ort_fehlt: "Bitte in jeder Zeile den Ort wählen.",
  ort_doppelt: "Jeder Ort darf nur einmal vorkommen.",
  betrag_fehlt: "Bitte in jeder Zeile einen Betrag über 0 € angeben.",
  summe: "Die Zeilen müssen zusammen genau den Betrag des Umsatzes ergeben.",
};

/** Kategorien, die sich aufteilen lassen: nicht Miete/Nebenkosten (Mietkonto) und nicht Zins/Tilgung (Darlehen). */
export const AUFTEILBARE_KATEGORIEN = ["GRUNDSTEUER", "HAUSGELD", "INSTANDHALTUNG", "VERSICHERUNG", "VERWALTUNG", "FAHRTKOSTEN", "SONSTIGE"] as const;
export type AufteilbareKategorie = (typeof AUFTEILBARE_KATEGORIEN)[number];
export const istAufteilbar = (k: unknown): k is AufteilbareKategorie => (AUFTEILBARE_KATEGORIEN as readonly unknown[]).includes(k);
