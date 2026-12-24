// Zusammenspiel von Mietende und Mietanpassung (Pakete „mieterhoehung“ und „kuendigung“). Reine Funktionen auf Kalendertagen.
//
// Regeln:
// 1. Mietstufen nach dem Mietende bleiben gespeichert (das Ende kann wieder entfallen, z. B. eine Kündigung wird
//    zurückgenommen), wirken aber nicht: Das Mietkonto rechnet nur bis zum Ende, und „heutige Miete“ ist nach dem Ende die
//    zuletzt geltende (`stichtagBisEnde`).
// 2. Ein offenes Mieterhöhungsverlangen oder eine offene Indexerklärung zieht die App nie von selbst zurück. Steht ein
//    Mietende fest, gibt es einen Hinweis – mit dem Zusatz, ob die neue Miete überhaupt noch gelten würde.
//
// Beispiel: Ende 31.05.2027; Verlangen vom 02.03.2027, neue Miete ab 01.06.2027 → „… bevor die neue Miete … gelten würde“;
// Staffel ab 01.07.2027 → „wirkt nicht“.

import { formatiereDatum } from "@/lib/datum";
import { ERHOEHUNG_TEXT, type ErhoehungArt } from "./arten";

/** Regel 1: Stichtag für die geltende Miete, höchstens der letzte Tag des Mietverhältnisses. */
export function stichtagBisEnde(stichtag: Date, ende: Date | null): Date {
  return ende && ende.getTime() < stichtag.getTime() ? ende : stichtag;
}

/** Regel 1: Stufen, die während des Mietverhältnisses beginnen. */
export function stufenBisEnde<T extends { gueltigAb: Date }>(stufen: readonly T[], ende: Date | null): T[] {
  return stufen.filter((x) => !ende || x.gueltigAb.getTime() <= ende.getTime());
}

/** Regel 2: je offenem Schreiben ein Hinweis; ohne Mietende keiner. */
export function offeneErhoehungHinweise(ende: Date | null, offene: readonly { art: ErhoehungArt; datum: Date; wirksamAb: Date }[]): string[] {
  if (!ende) return [];
  return offene.map((m) => {
    const schreiben = `${ERHOEHUNG_TEXT[m.art]} vom ${formatiereDatum(m.datum)}: noch offen, das Mietverhältnis endet am ${formatiereDatum(ende)}`;
    return ende.getTime() < m.wirksamAb.getTime()
      ? `${schreiben} – bevor die neue Miete am ${formatiereDatum(m.wirksamAb)} gelten würde. Bitte prüfen, ob Sie es zurückziehen.`
      : `${schreiben}. Die neue Miete würde nur vom ${formatiereDatum(m.wirksamAb)} bis dahin gelten. Bitte prüfen, ob Sie es weiterverfolgen.`;
  });
}

/** Regel 1: Hinweis auf Stufen nach dem Mietende, sonst null. */
export function stufenNachEndeHinweis(stufen: readonly { gueltigAb: Date }[], ende: Date | null): string | null {
  const danach = ende ? stufen.filter((x) => x.gueltigAb.getTime() > ende.getTime()) : [];
  if (!ende || danach.length === 0) return null;
  const ab = danach.map((x) => formatiereDatum(x.gueltigAb)).join(", ");
  return `Eingetragene Mietstufen nach dem Mietende am ${formatiereDatum(ende)} wirken nicht (ab ${ab}). Sie bleiben gespeichert, falls das Ende wieder entfällt.`;
}
