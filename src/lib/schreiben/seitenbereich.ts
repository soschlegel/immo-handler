// Seitenbereich einer Anlage lesen (Paket „schreiben2“), z. B. „1–8“, weil manche Messdienste die Seiten doppelt liefern. Reine
// Funktion.
//
// Regeln:
// 1. Leer = alle Seiten. Sonst Zahlen und Bereiche, getrennt durch Komma oder Semikolon; „-“, „–“ und „bis“ gelten gleich.
// 2. Seiten zählen ab 1, in der angegebenen Reihenfolge; doppelte Angaben zählen einmal.
// 3. Eine Seite außerhalb des Dokuments oder ein umgekehrter Bereich („8–1“) ist ein Fehler, nichts wird still weggelassen.
//
// Beispiel: „1–3, 5“ bei 8 Seiten → 1, 2, 3, 5; „1–9“ bei 8 Seiten → Fehler.

export type Seitenbereich = { ok: true; seiten: number[] } | { ok: false; meldung: string };

export const MELDUNG_SEITENBEREICH = "Bitte Seiten wie 1–8 oder 1–3, 5 angeben.";

export function leseSeitenbereich(text: string | null | undefined, gesamt: number): Seitenbereich {
  const t = (text ?? "").trim();
  if (!t) return { ok: true, seiten: Array.from({ length: gesamt }, (_, i) => i + 1) };
  const seiten = new Set<number>();
  for (const teil of t.split(/[,;]/).map((x) => x.trim())) {
    const m = /^(\d{1,4})(?:\s*(?:-|\u2013|\u2212|bis)\s*(\d{1,4}))?$/.exec(teil);
    if (!m) return { ok: false, meldung: MELDUNG_SEITENBEREICH };
    const von = Number(m[1]);
    const bis = m[2] ? Number(m[2]) : von;
    if (von < 1 || bis < von) return { ok: false, meldung: MELDUNG_SEITENBEREICH };
    if (bis > gesamt) return { ok: false, meldung: `Das Dokument hat nur ${gesamt} ${gesamt === 1 ? "Seite" : "Seiten"}.` };
    for (let n = von; n <= bis; n++) seiten.add(n);
  }
  return { ok: true, seiten: [...seiten] };
}
