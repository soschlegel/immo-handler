// robots.txt auswerten (Paket „kauf2“, RFC 9309). Reine Funktionen.
//
// - Gruppen: aufeinanderfolgende `User-agent`-Zeilen, dann Regeln. Es gilt die Gruppe, deren Agent im eigenen Token
//   vorkommt (Groß-/Kleinschreibung egal; mehrere passende Gruppen werden zusammengelegt), sonst die Gruppe `*`, sonst
//   ist alles erlaubt.
// - Regeln `Allow`/`Disallow` mit `*` (beliebig) und `$` (Ende); es gewinnt die längste passende Regel, bei gleicher
//   Länge `Allow`. Ein leeres `Disallow` erlaubt alles.
// - Geprüft wird Pfad samt Abfrage (`/expose/123?x=1`).

export interface Regel {
  erlaubt: boolean;
  muster: string;
}

function gruppen(text: string): { agenten: string[]; regeln: Regel[] }[] {
  const ergebnis: { agenten: string[]; regeln: Regel[] }[] = [];
  let aktuell: { agenten: string[]; regeln: Regel[] } | null = null;
  let letzteWarAgent = false;
  for (const roheZeile of text.split(/\r?\n/)) {
    const zeile = roheZeile.replace(/#.*$/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(zeile);
    if (!m) continue;
    const feld = m[1].toLowerCase();
    const wert = m[2].trim();
    if (feld === "user-agent") {
      if (!aktuell || !letzteWarAgent) {
        aktuell = { agenten: [], regeln: [] };
        ergebnis.push(aktuell);
      }
      aktuell.agenten.push(wert.toLowerCase());
      letzteWarAgent = true;
    } else if ((feld === "allow" || feld === "disallow") && aktuell) {
      letzteWarAgent = false;
      if (feld === "disallow" && wert === "") continue;
      aktuell.regeln.push({ erlaubt: feld === "allow", muster: wert });
    } else {
      letzteWarAgent = false;
    }
  }
  return ergebnis;
}

function passt(muster: string, pfad: string): boolean {
  const ende = muster.endsWith("$");
  const kern = ende ? muster.slice(0, -1) : muster;
  const regex = kern
    .split("*")
    .map((t) => t.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${regex}${ende ? "$" : ""}`).test(pfad);
}

/** Regeln, die für den Agenten gelten. */
export function regelnFuer(text: string, token: string): Regel[] {
  const g = gruppen(text);
  const t = token.toLowerCase();
  const eigene = g.filter((x) => x.agenten.some((a) => a !== "*" && a.length > 0 && t.includes(a)));
  if (eigene.length > 0) return eigene.flatMap((x) => x.regeln);
  return g.filter((x) => x.agenten.includes("*")).flatMap((x) => x.regeln);
}

/** Darf der Agent diesen Pfad (mit Abfrage) abrufen? */
export function robotsErlaubt(text: string, token: string, pfad: string): boolean {
  let beste: Regel | null = null;
  for (const r of regelnFuer(text, token)) {
    if (!passt(r.muster, pfad)) continue;
    const laenge = r.muster.length;
    if (!beste || laenge > beste.muster.length || (laenge === beste.muster.length && r.erlaubt)) beste = r;
  }
  return beste ? beste.erlaubt : true;
}
