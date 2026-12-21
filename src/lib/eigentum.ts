// Eigentum an Objekten und Einheiten (Paket „eigentuemer“). Reine Funktionen; die Daten lädt
// `src/server/dienste/eigentum.ts`, die einzige Stelle, die wirksame Eigentümer aus der Datenbank bestimmt.
//
// Regeln:
// 1. Ein Anteil hängt an genau einem Ort: Wohnobjekt oder Einheit. Anteile in Prozent mit zwei Nachkommastellen,
//    gerechnet in Hundertstel-Prozent (Basispunkte: 33,33 % = 3333), größer 0 und höchstens 100 %.
// 2. Die Summe der Anteile eines Ortes ist genau 100,00 % (33,33 + 33,33 + 33,34 geht).
// 3. Hat eine Einheit eigene Anteile, ersetzen sie für diese Einheit die des Wohnobjekts vollständig; ohne eigene
//    gelten die des Wohnobjekts („geerbt“). Ohne Anteile hier wie dort gibt es keinen Eigentümer (Rückfall auf die
//    Angaben des Betreibers).
// 4. Anteilige Beträge in ganzen Cent ohne Rundungsverlust: jeder bekommt abgerundet Betrag × Anteil, die
//    Restcent gehen einzeln an die größten Nachkommareste (bei Gleichstand in der Reihenfolge der Anteile), die
//    Summe der Teile ist immer das Ganze.

export const GANZ = 10_000;

export interface Anteil {
  eigentuemerId: string;
  /** Hundertstel-Prozent: 5000 = 50,00 % */
  basispunkte: number;
}

export interface WirksameAnteile<A extends Anteil = Anteil> {
  anteile: A[];
  /** woher: eigene der Einheit, vom Wohnobjekt geerbt oder keine */
  herkunft: "einheit" | "objekt" | "keine";
}

/** Liest „33,33“, „50“, „12.5“ als Basispunkte; null bei ungültig, ≤ 0 oder > 100 bzw. mehr als zwei Nachkommastellen. */
export function leseProzent(eingabe: string | number): number | null {
  const text = String(eingabe).trim().replace(/\s|%/g, "").replace(",", ".");
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return bp > 0 && bp <= GANZ ? bp : null;
}

/** Basispunkte aus einem Datenbankwert (Decimal oder Text wie „33.33“). */
export function basispunkteAus(wert: { toString(): string } | number): number {
  const text = typeof wert === "number" ? wert.toFixed(2) : wert.toString();
  const [ganz, nach = ""] = text.split(".");
  return Number(ganz) * 100 + Number(nach.padEnd(2, "0").slice(0, 2));
}

/** Basispunkte als Text für die Datenbank: 3333 → „33.33“. */
export function prozentText(basispunkte: number): string {
  return `${Math.floor(basispunkte / 100)}.${String(basispunkte % 100).padStart(2, "0")}`;
}

/** Anzeige: 5000 → „50 %“, 3333 → „33,33 %“. */
export function formatiereAnteil(basispunkte: number): string {
  const rest = basispunkte % 100;
  const zahl = rest === 0 ? String(basispunkte / 100) : `${Math.floor(basispunkte / 100)},${String(rest).padStart(2, "0")}`;
  return `${zahl} %`;
}

export type SummenPruefung = { ok: true } | { ok: false; meldung: string };

/**
 * Regeln 1 und 2 für die Anteile eines Ortes: leer ist erlaubt (keine Eigentümer), sonst jeder Eigentümer einmal,
 * jeder Anteil in (0, 100] und die Summe genau 100 %.
 */
export function pruefeAnteile(anteile: readonly Anteil[]): SummenPruefung {
  if (anteile.length === 0) return { ok: true };
  const ids = new Set<string>();
  for (const a of anteile) {
    if (ids.has(a.eigentuemerId)) return { ok: false, meldung: "Jeder Eigentümer darf nur einmal vorkommen." };
    ids.add(a.eigentuemerId);
    if (!Number.isInteger(a.basispunkte) || a.basispunkte <= 0 || a.basispunkte > GANZ) {
      return { ok: false, meldung: "Jeder Anteil muss größer als 0 und höchstens 100 % sein." };
    }
  }
  const summe = anteile.reduce((s, a) => s + a.basispunkte, 0);
  if (summe !== GANZ) {
    return { ok: false, meldung: `Die Anteile ergeben zusammen ${formatiereAnteil(summe)}, nötig sind genau 100 %.` };
  }
  return { ok: true };
}

/** Regel 3: wirksame Anteile einer Einheit aus ihren eigenen und denen ihres Wohnobjekts. */
export function wirksameAnteile<A extends Anteil>(einheit: readonly A[], objekt: readonly A[]): WirksameAnteile<A> {
  if (einheit.length > 0) return { anteile: [...einheit], herkunft: "einheit" };
  if (objekt.length > 0) return { anteile: [...objekt], herkunft: "objekt" };
  return { anteile: [], herkunft: "keine" };
}

/** Anteil eines Eigentümers in Basispunkten (0, wenn er keinen hat). */
export function anteilVon(anteile: readonly Anteil[], eigentuemerId: string): number {
  return anteile.find((a) => a.eigentuemerId === eigentuemerId)?.basispunkte ?? 0;
}

/**
 * Regel 4: teilt einen Betrag (auch negativ) nach den Anteilen auf; Ergebnis in der Reihenfolge der Anteile, Summe
 * = Betrag. Anteile, die nicht 100 % ergeben, werden auf ihre Summe bezogen.
 */
export function teileCent(betragCent: number, anteile: readonly Anteil[]): number[] {
  if (anteile.length === 0) return [];
  const summe = anteile.reduce((s, a) => s + a.basispunkte, 0);
  if (summe <= 0) return anteile.map(() => 0);
  const vorzeichen = betragCent < 0 ? -1 : 1;
  const betrag = Math.abs(betragCent);
  const teile = anteile.map((a, i) => {
    const produkt = betrag * a.basispunkte;
    return { i, cent: Math.floor(produkt / summe), rest: produkt % summe };
  });
  let offen = betrag - teile.reduce((s, t) => s + t.cent, 0);
  const reihenfolge = [...teile].sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const t of reihenfolge) {
    if (offen <= 0) break;
    t.cent += 1;
    offen -= 1;
  }
  return teile.map((t) => vorzeichen * t.cent);
}

/** Regel 4: Teil eines Eigentümers an einem Betrag (0 ohne Anteil). */
export function centFuer(betragCent: number, anteile: readonly Anteil[], eigentuemerId: string): number {
  const i = anteile.findIndex((a) => a.eigentuemerId === eigentuemerId);
  return i < 0 ? 0 : teileCent(betragCent, anteile)[i];
}

/** Mehrere Eigentümer als Vermieter: „A“, „A und B“, „A, B und C“. */
export function vermieterBezeichnung(namen: readonly string[]): string {
  const liste = namen.map((n) => n.trim()).filter(Boolean);
  if (liste.length <= 1) return liste[0] ?? "";
  return `${liste.slice(0, -1).join(", ")} und ${liste.at(-1)}`;
}

/**
 * Stand der Anteile eines Ortes für die Prüfung auf gleichzeitige Änderung (statt einer Version am Ort):
 * sortierte Paare „Eigentümer:Basispunkte“; leer = keine Anteile.
 */
export function anteilsStand(anteile: readonly Anteil[]): string {
  return anteile
    .map((a) => `${a.eigentuemerId}:${a.basispunkte}`)
    .sort()
    .join(",");
}
