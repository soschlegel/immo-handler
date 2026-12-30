// Vorschlag für den Vorgang einer E-Mail oder eines Dokuments (Paket „vorgang“), Gegenstück zum Ortsvorschlag (`schlageOrteVor`). Reine
// Funktion: Sie nennt nur, zugeordnet wird erst mit „Speichern“ im Dialog. Vorgeschlagen wird nur aus den Vorgängen, die der Ort anbietet.
// Reihenfolge:
//   1. was zum selben Gespräch gehört (andere Mail des Fadens, beantwortete Mail aus der App, E-Mail eines Anhangs) – auch erledigte
//   2. der Text nennt eine Schadennummer oder den ganzen Titel eines offenen Vorgangs
//   3. am Ort gibt es genau einen offenen Schaden

import { vorgangSchluessel, type Vorgang, type VorgangAngabe } from "./vorgang";

/** Vorgang mit dem, woran ein Text ihn erkennt */
export interface VorgangKandidat extends VorgangAngabe {
  /** z. B. die Schadennummer der Versicherung */
  kennungen: readonly string[];
}

export interface VorgangsVorschlag {
  wert: string;
  grund: string;
}

export const MAX_VORGANG_VORSCHLAEGE = 3;
/** Kürzere Titel („Bad“, „Heizung“) stehen zu oft zufällig im Betreff. */
export const MIN_TITEL = 10;
export const MIN_KENNUNG = 5;

const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Ganze Wörter: „RS 12“ steht nicht in „RS 123“. */
const nennt = (text: string, gesucht: string) => ` ${text} `.includes(` ${gesucht} `);

export function schlageVorgangVor(
  kandidaten: readonly VorgangKandidat[],
  o: { gespraech?: readonly { vorgang: Vorgang; grund: string }[]; text?: string | null; bisher?: Vorgang | null },
): VorgangsVorschlag[] {
  const liste: VorgangsVorschlag[] = [];
  const nimm = (v: Vorgang, grund: string) => {
    const wert = vorgangSchluessel(v);
    if (!liste.some((x) => x.wert === wert) && kandidaten.some((k) => vorgangSchluessel(k) === wert)) liste.push({ wert, grund });
  };
  for (const g of o.gespraech ?? []) nimm(g.vorgang, g.grund);
  const text = normal(o.text ?? "");
  const offene = kandidaten.filter((k) => k.offen);
  if (text) {
    for (const k of kandidaten) {
      if (k.kennungen.some((x) => normal(x).replaceAll(" ", "").length >= MIN_KENNUNG && nennt(text, normal(x)))) nimm(k, "Der Text nennt die Schadennummer");
    }
    for (const k of offene) if (normal(k.titel).length >= MIN_TITEL && nennt(text, normal(k.titel))) nimm(k, "Der Text nennt den Titel");
  }
  const schaeden = offene.filter((k) => k.art === "schaden");
  if (schaeden.length === 1) nimm(schaeden[0], "Einziger offener Schaden an diesem Ort");
  // Was schon zugeordnet ist, ist kein Vorschlag mehr.
  return liste.filter((x) => !o.bisher || x.wert !== vorgangSchluessel(o.bisher)).slice(0, MAX_VORGANG_VORSCHLAEGE);
}
