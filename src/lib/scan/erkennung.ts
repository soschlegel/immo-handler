// Blattecken auf einem Foto finden (Paket „scan“): reine Funktion auf einem kleinen Helligkeitsbild (längste Kante
// ERKENNUNG_KANTE). Ohne Fremdpaket, ohne KI. Grundsatz: lieber „nicht sicher“ als falsche Ecken – der Anwender setzt
// sie dann selbst.
//
// 1. Glätten (Rauschen, feine Maserung) und Schließen mit SCHLIESSEN Punkten: Schrift verschwindet, das Blatt wird eine
//    ruhige helle Fläche.
// 2. Mehrere Schwellen: Otsu über alles, dazu Otsu nur im hellen und nur im dunklen Teil und die Mitte dazwischen. Ein
//    Schatten über einer Ecke braucht eine niedrigere, ein mittelheller Tisch eine höhere Schwelle als das ganze Bild.
// 3. Je Schwelle: Öffnen (trennt Maserung und Stege ab), die größten zusammenhängenden hellen Flächen ab 8 % des
//    Bilds, deren konvexe Hülle. Die Hülle wird zum Viereck, indem immer die Kante wegfällt, die beim Verlängern ihrer
//    Nachbarn am wenigsten Fläche hinzufügt. So entstehen auch geknickte, verdeckte oder verschattete Ecken als
//    Schnittpunkt der Blattkanten wieder.
// 4. Nachmessen: Entlang jeder Seite wird an MESSPUNKTE Stellen quer zur Kante der stärkste Übergang von hell (innen) nach
//    dunkel (außen) gesucht und durch die Mehrheit eine Gerade gelegt; die Ecken sind die Schnittpunkte. „Belegt“ ist der
//    Anteil der Stellen, die auf der Geraden liegen und deutlich genug sind (KANTE_MIN Helligkeitsstufen).
// 5. Prüfen (alles muss stimmen, sonst „nicht sicher“):
//    - jede Seite zu mindestens BELEGT_MIN belegt, im Mittel BELEGT_MITTEL. Am Bildrand gibt es keinen Übergang: Ein
//      abgeschnittenes Blatt fällt hier durch, ebenso ein Blatt auf gleich hellem Grund.
//    - Fläche mindestens 20 % des Bilds (kleiner ist selten das gemeinte Blatt und wäre nach dem Zuschneiden unscharf),
//      bei schmalen Streifen ab 1 : 2,5 (Kassenbon) 10 %
//    - konvex, Innenwinkel 45° bis 135° (steiler fotografiert niemand ein Blatt, das er lesen will)
//    - Seitenverhältnis höchstens 1 : 9 (Kassenbon), alle Ecken im Bild
//    - helle Fläche füllt das Viereck (FUELLUNG_MIN) und läuft kaum darüber hinaus (UEBERLAUF_MAX): sonst ist es kein
//      Blatt, sondern zwei überlappende oder ein Gegenstand
//    - hinter keiner Seite geht das Blatt weiter: Weder laufen beide Nachbarkanten dort weiter (WEITER_MAX), noch folgt
//      in der Verlängerung ein Streifen so hell wie das Blatt. Sonst hat ein dunkler Balken quer über das Blatt
//      (Briefkopf, Foto) einen Teil abgetrennt.
//    - keine zweite helle Fläche mit mehr als ZWEITES_MAX seiner Größe: Welches Blatt gemeint ist, weiß nur der Anwender
//    - Sicherheit (Belegtheit × Füllung) mindestens SICHER_MIN; darunter liegen vor allem stark gewölbte Blätter
// 6. Unter mehreren Treffern gewinnt der mit der höchsten Sicherheit; ab GENUG wird nicht weiter gesucht.
//
// Die Schwellen sind an den erzeugten Testbildern eingestellt (erkennung.test.ts), nicht an echten Fotos.

import { abstand, flaeche, istKonvex, schnitt, winkel, type Punkt, type Viereck } from "./geometrie";
import { flecken, glaette, huelle, oeffne, otsu, schliesse, type Graubild } from "./helligkeit";

export const ERKENNUNG_KANTE = 500;

const SCHLIESSEN = 4;
const MESSPUNKTE = 48;
const KANTE_MIN = 9;
const BELEGT_MIN = 0.55;
const BELEGT_MITTEL = 0.72;
const FLAECHE_MIN = 0.2;
const FLAECHE_MIN_SCHMAL = 0.1;
const SCHMAL = 2.5;
const WINKEL_MIN = 45;
const SEITEN_MAX = 9;
const FUELLUNG_MIN = 0.93;
const UEBERLAUF_MAX = 0.02;
const WEITER_MAX = 0.75;
const ZWEITES_MAX = 0.4;
const SICHER_MIN = 0.72;
const GENUG = 0.95;

export interface Erkennung {
  /** Ecken relativ zum Bild (0–1), im Uhrzeigersinn ab oben links; null = nichts Sicheres gefunden */
  ecken: Viereck | null;
  /** 0–1; ohne Ecken 0 */
  sicherheit: number;
}

const NICHTS: Erkennung = { ecken: null, sicherheit: 0 };

/** Hülle → Viereck: immer die Kante weglassen, deren Wegfall am wenigsten Fläche hinzufügt. */
function zuViereck(h: readonly Punkt[]): Viereck | null {
  const p = [...h];
  while (p.length > 4) {
    let beste = Infinity;
    let stelle = -1;
    let spitze: Punkt | null = null;
    for (let i = 0; i < p.length; i++) {
      const a = p[(i + p.length - 1) % p.length];
      const b = p[i];
      const c = p[(i + 1) % p.length];
      const d = p[(i + 2) % p.length];
      const s = schnitt(a, b, c, d);
      // Der Schnittpunkt muss hinter b und c liegen, sonst laufen die Nachbarn auseinander.
      if (!s || (s.x - b.x) * (b.x - a.x) + (s.y - b.y) * (b.y - a.y) < 0 || (s.x - c.x) * (c.x - d.x) + (s.y - c.y) * (c.y - d.y) < 0) continue;
      const mehr = Math.abs(flaeche([b, s, c]));
      if (mehr < beste) {
        beste = mehr;
        stelle = i;
        spitze = s;
      }
    }
    if (!spitze) return null;
    const naechste = (stelle + 1) % p.length;
    p[stelle] = spitze;
    p.splice(naechste, 1);
  }
  return p.length === 4 ? [p[0], p[1], p[2], p[3]] : null;
}

/** Beginnt mit der Ecke oben links (kleinste Summe aus x und y). */
function ordne(v: Viereck): Viereck {
  const i = v.reduce((b, p, k) => (p.x + p.y < v[b].x + v[b].y ? k : b), 0);
  return [v[i], v[(i + 1) % 4], v[(i + 2) % 4], v[(i + 3) % 4]];
}

/** Helligkeit an einer Stelle (bilinear, Bildpunktmitte bei + 0,5); null außerhalb des Bilds. */
function wertAn(b: Graubild, x: number, y: number): number | null {
  const px = x - 0.5;
  const py = y - 0.5;
  if (px < 0 || py < 0 || px > b.breite - 1 || py > b.hoehe - 1) return null;
  const x0 = Math.min(b.breite - 2, px | 0);
  const y0 = Math.min(b.hoehe - 2, py | 0);
  const fx = px - x0;
  const fy = py - y0;
  const o = y0 * b.breite + x0;
  const w = b.werte;
  return (w[o] * (1 - fx) + w[o + 1] * fx) * (1 - fy) + (w[o + b.breite] * (1 - fx) + w[o + b.breite + 1] * fx) * fy;
}

interface Kante {
  a: Punkt;
  b: Punkt;
  /** Anteil der Messstellen, die auf der Geraden liegen und deutlich genug sind */
  belegt: number;
}

/** Stärkster Übergang innen hell → außen dunkel quer zur Kante, höchstens `weite` Punkte entfernt. */
function uebergang(b: Graubild, p: Punkt, nx: number, ny: number, weite: number): { p: Punkt; staerke: number } | null {
  let staerke = 0;
  let ort = 0;
  for (let s = -weite; s <= weite; s += 0.5) {
    const innen = wertAn(b, p.x + nx * (s - 1.5), p.y + ny * (s - 1.5));
    const aussen = wertAn(b, p.x + nx * (s + 1.5), p.y + ny * (s + 1.5));
    if (innen === null || aussen === null) continue;
    if (innen - aussen > staerke) {
      staerke = innen - aussen;
      ort = s;
    }
  }
  return staerke >= KANTE_MIN ? { p: { x: p.x + nx * ort, y: p.y + ny * ort }, staerke } : null;
}

/** Misst eine Seite nach (Richtung a → b, außen liegt links davon, weil das Viereck im Uhrzeigersinn läuft). */
function missKante(b: Graubild, a: Punkt, c: Punkt, weite: number, toleranz: number): Kante {
  const l = abstand(a, c);
  if (l < 4) return { a, b: c, belegt: 0 };
  const rx = (c.x - a.x) / l;
  const ry = (c.y - a.y) / l;
  const treffer: Punkt[] = [];
  for (let i = 0; i < MESSPUNKTE; i++) {
    const t = 0.04 + (0.92 * i) / (MESSPUNKTE - 1);
    const u = uebergang(b, { x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t }, ry, -rx, weite);
    if (u) treffer.push(u.p);
  }
  if (treffer.length < MESSPUNKTE * 0.3) return { a, b: c, belegt: treffer.length / MESSPUNKTE };
  // Gerade durch die Mehrheit: alle Paare mit genügend Abstand probieren
  let beste = 0;
  let paar: [Punkt, Punkt] = [a, c];
  const nahe = (x: Punkt, p: Punkt, q: Punkt, grenze: number) => Math.abs((x.x - p.x) * (q.y - p.y) - (x.y - p.y) * (q.x - p.x)) <= grenze;
  for (let i = 0; i < treffer.length; i++) {
    for (let k = i + 4; k < treffer.length; k++) {
      const d = abstand(treffer[i], treffer[k]);
      if (d < l * 0.2) continue;
      let n = 0;
      for (const x of treffer) if (nahe(x, treffer[i], treffer[k], toleranz * d)) n++;
      if (n > beste) {
        beste = n;
        paar = [treffer[i], treffer[k]];
      }
    }
  }
  const mit = treffer.filter((x) => nahe(x, paar[0], paar[1], toleranz * abstand(paar[0], paar[1])));
  if (mit.length < 4) return { a, b: c, belegt: 0 };
  // Ausgleichsgerade (Hauptachse) durch die Mehrheit
  const mx = mit.reduce((s, p) => s + p.x, 0) / mit.length;
  const my = mit.reduce((s, p) => s + p.y, 0) / mit.length;
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const p of mit) {
    xx += (p.x - mx) ** 2;
    xy += (p.x - mx) * (p.y - my);
    yy += (p.y - my) ** 2;
  }
  const w = Math.atan2(2 * xy, xx - yy) / 2;
  let dx = Math.cos(w);
  let dy = Math.sin(w);
  if (dx * rx + dy * ry < 0) {
    dx = -dx;
    dy = -dy;
  }
  return { a: { x: mx, y: my }, b: { x: mx + dx * l, y: my + dy * l }, belegt: mit.length / MESSPUNKTE };
}

/** Setzt die Ecken neu auf die gemessenen Kanten; null, wenn sich zwei Nachbarn nicht schneiden. */
function nachmessen(b: Graubild, v: Viereck, weite: number, toleranz: number): { ecken: Viereck; belegt: number[] } | null {
  const k = v.map((p, i) => missKante(b, p, v[(i + 1) % 4], weite, toleranz));
  const e = k.map((x, i) => schnitt(k[(i + 3) % 4].a, k[(i + 3) % 4].b, x.a, x.b));
  if (e.some((p) => p === null)) return null;
  return { ecken: [e[0]!, e[1]!, e[2]!, e[3]!], belegt: k.map((x) => x.belegt) };
}

/** Punkt hinter der Ecke `ecke`, in Verlängerung der Kante von `von` her. */
function dahinter(von: Punkt, ecke: Punkt, weg: number): Punkt {
  const l = abstand(von, ecke);
  return { x: ecke.x + ((ecke.x - von.x) / l) * weg, y: ecke.y + ((ecke.y - von.y) / l) * weg };
}

/** Anteil der Stellen kurz hinter der Ecke, an denen die Kante weiterläuft: [innen heller, außen heller]. */
function laeuftWeiter(b: Graubild, von: Punkt, ecke: Punkt, aussen: 1 | -1, diagonale: number): [number, number] {
  const l = abstand(von, ecke);
  const nx = (aussen * (ecke.y - von.y)) / l;
  const ny = (-aussen * (ecke.x - von.x)) / l;
  const treffer: [number, number] = [0, 0];
  for (let i = 0; i < 12; i++) {
    const p = dahinter(von, ecke, diagonale * (0.018 + 0.003 * i));
    if (uebergang(b, p, nx, ny, 1.5)) treffer[0] += 1 / 12;
    if (uebergang(b, p, -nx, -ny, 1.5)) treffer[1] += 1 / 12;
  }
  return treffer;
}

/** Folgt hinter der Seite p–q (Nachbarecken `vp`, `vq`) in der Verlängerung des Blatts wieder ein heller Streifen? */
function hellerStreifen(b: Graubild, vp: Punkt, p: Punkt, q: Punkt, vq: Punkt, grenze: number, diagonale: number): boolean {
  let folge = 0;
  for (let weg = 0.02; weg <= 0.25; weg += 0.006) {
    const a = dahinter(vp, p, diagonale * weg);
    const c = dahinter(vq, q, diagonale * weg);
    let hell = 0;
    let n = 0;
    for (let i = 0; i < 24; i++) {
      const t = 0.04 + (0.92 * i) / 23;
      const w = wertAn(b, a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t);
      if (w === null) continue;
      n++;
      if (w > grenze) hell++;
    }
    folge = n >= 18 && hell >= n * 0.85 ? folge + 1 : 0;
    if (folge >= 2) return true;
  }
  return false;
}

function pruefe(b: Graubild, ruhig: Graubild, start: Viereck, schwelle: number, anzahl: number, marken: Int32Array, marke: number): Erkennung {
  const { breite, hoehe } = b;
  const diagonale = Math.hypot(breite, hoehe);
  const grob = nachmessen(b, start, diagonale * 0.025, diagonale * 0.004);
  if (!grob || !istKonvex(grob.ecken)) return NICHTS;
  const fein = nachmessen(b, grob.ecken, diagonale * 0.01, diagonale * 0.003);
  if (!fein || !istKonvex(fein.ecken)) return NICHTS;
  const { ecken, belegt } = fein;
  const mittel = belegt.reduce((s, x) => s + x, 0) / 4;
  if (Math.min(...belegt) < BELEGT_MIN || mittel < BELEGT_MITTEL) return NICHTS;
  if (ecken.some((p) => p.x < 0 || p.y < 0 || p.x > breite || p.y > hoehe)) return NICHTS;
  const f = flaeche(ecken);
  if (winkel(ecken).some((w) => w < WINKEL_MIN || w > 180 - WINKEL_MIN)) return NICHTS;
  const kb = abstand(ecken[0], ecken[1]) + abstand(ecken[3], ecken[2]);
  const kh = abstand(ecken[0], ecken[3]) + abstand(ecken[1], ecken[2]);
  const verhaeltnis = Math.max(kb, kh) / Math.min(kb, kh);
  if (verhaeltnis > SEITEN_MAX || f < (verhaeltnis >= SCHMAL ? FLAECHE_MIN_SCHMAL : FLAECHE_MIN) * breite * hoehe) return NICHTS;

  // Helle Fläche gegen Viereck; Zeile für Zeile die Grenzen des Vierecks
  let drin = 0;
  for (let y = 0; y < hoehe; y++) {
    let von = Infinity;
    let bis = -Infinity;
    for (let i = 0; i < 4; i++) {
      const p = ecken[i];
      const q = ecken[(i + 1) % 4];
      const m = y + 0.5;
      if ((p.y <= m) === (q.y <= m)) continue;
      const x = p.x + ((m - p.y) / (q.y - p.y)) * (q.x - p.x);
      von = Math.min(von, x);
      bis = Math.max(bis, x);
    }
    for (let x = Math.max(0, Math.round(von)); x < Math.min(breite, Math.round(bis)); x++) if (marken[y * breite + x] === marke) drin++;
  }
  const fuellung = drin / f;
  const ueberlauf = (anzahl - drin) / f;
  if (fuellung < FUELLUNG_MIN || ueberlauf > UEBERLAUF_MAX) return NICHTS;

  const sicherheit = Math.min(1, ((Math.min(...belegt) + mittel) / 2) * Math.min(1, fuellung));
  if (sicherheit < SICHER_MIN) return NICHTS;
  for (let i = 0; i < 4; i++) {
    const [vp, p, q, vq] = [ecken[(i + 3) % 4], ecken[i], ecken[(i + 1) % 4], ecken[(i + 2) % 4]];
    // In Blickrichtung auf die Seite liegt außen einmal links und einmal rechts. Beide Kanten müssen gleichsinnig
    // weiterlaufen (Maserung längs der Kante tut das selten).
    const links = laeuftWeiter(b, vp, p, 1, diagonale);
    const rechts = laeuftWeiter(b, vq, q, -1, diagonale);
    if (Math.min(links[0], rechts[0]) >= WEITER_MAX || Math.min(links[1], rechts[1]) >= WEITER_MAX) return NICHTS;
    if (hellerStreifen(ruhig, vp, p, q, vq, schwelle, diagonale)) return NICHTS;
  }
  const o = ordne(ecken);
  const rel = (p: Punkt): Punkt => ({ x: p.x / breite, y: p.y / hoehe });
  return { ecken: [rel(o[0]), rel(o[1]), rel(o[2]), rel(o[3])], sicherheit };
}

export function erkenneBlatt(bild: Graubild): Erkennung {
  const { breite, hoehe } = bild;
  if (breite < 40 || hoehe < 40) return NICHTS;
  const glatt = glaette(bild);
  const ruhig = oeffne(schliesse(glatt, SCHLIESSEN), 2);
  const mitte = otsu(ruhig);
  if (mitte === null) return NICHTS;
  const oben = otsu(ruhig, mitte + 1, 255);
  const unten = otsu(ruhig, 0, mitte);
  const schwellen = new Set([mitte, oben, unten, oben === null ? null : (mitte + oben) >> 1, unten === null ? null : (mitte + unten) >> 1].filter((x): x is number => x !== null));
  let beste = NICHTS;
  for (const t of schwellen) {
    const { flecken: gross, marken } = flecken(ruhig, t, breite * hoehe * 0.04);
    for (const f of gross.slice(0, 3)) {
      if (f.anzahl < breite * hoehe * 0.08) continue;
      if (gross.some((g) => g !== f && g.anzahl > f.anzahl * ZWEITES_MAX)) continue;
      const v = zuViereck(huelle(f.rand));
      if (!v || !istKonvex(v)) continue;
      const e = pruefe(glatt, ruhig, v, t, f.anzahl, marken, f.marke);
      if (e.sicherheit > beste.sicherheit) beste = e;
    }
    if (beste.sicherheit >= GENUG) break;
  }
  return beste;
}
