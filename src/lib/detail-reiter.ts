// Gemeinsamer Kern der Reiter auf Detailseiten (Wohnobjekt: `objekt-reiter.ts`, Mietverhältnis: `mietverhaeltnis-reiter.ts`):
// `?reiter=` in der Adresse, Abschnitte mit Anker, Weiterleitung früherer Anker und Formular-Adressen (`?formular=…`), Adressen für
// Links. Je Seite gibt es nur eine Tabelle. Reine Funktionen.

export interface ReiterTabelle<R extends string, A extends string> {
  /** Seite ohne Id, z. B. „/wohnobjekte“ */
  pfad: string;
  /** Reiter in Reihenfolge; der erste ist die Übersicht (steht nicht in der Adresse). Ids nie umbenennen (AGENTS.md). */
  reiter: readonly R[];
  /** Abschnitte mit Anker (`#zaehler`) und ihr Reiter */
  abschnitte: Readonly<Record<A, R>>;
  /** frühere Anker, die nicht mit dem Namen eines Abschnitts beginnen */
  fruehereAnker?: Readonly<Record<string, A>>;
  /** Formulare im Detailfeld (`?formular=buchung:<id>`) und der Abschnitt mit ihrem Knopf; die übrigen stehen auf der Übersicht */
  formulare: Readonly<Record<string, A>>;
}

export interface DetailReiterWahl<R extends string, A extends string> {
  reiter: R;
  /** Sprung nach der Weiterleitung */
  abschnitt: A | null;
  umleiten: boolean;
}

export interface WahlAngaben<R extends string> {
  formular?: string | string[];
  /** alles steht auf der Übersicht (Kaufkandidat) */
  gefaltet?: boolean;
  /** nur diese Reiter sind für die Person da; andere führen zur Übersicht */
  nur?: readonly R[];
}

const erster = (wert: string | string[] | undefined) => (Array.isArray(wert) ? wert[0] : wert);
const aus = <T>(tabelle: Readonly<Record<string, T>>, name: string): T | null => (Object.hasOwn(tabelle, name) ? tabelle[name] : null);

export function detailReiter<R extends string, A extends string>(t: ReiterTabelle<R, A>) {
  const uebersicht = t.reiter[0];
  const namen = Object.keys(t.abschnitte) as A[];

  /** Abschnitt zu einem Anker (mit oder ohne „#“), auch zu einem früheren („mietkonto-titel“, „vertraege-<id>“); null: keiner oder Übersicht. */
  function abschnittZuAnker(anker: string): A | null {
    const a = anker.replace(/^#/, "");
    for (const name of [a, a.split("-")[0]]) {
      const treffer = namen.find((x) => x === name) ?? aus<A>(t.fruehereAnker ?? {}, name);
      if (treffer) return treffer;
    }
    return null;
  }

  /** Abschnitt zu einem Formular der Adresse („zaehlerstand-neu.<id>“, „buchung:<id>“). */
  function abschnittZuFormular(name: string): A | null {
    return aus<A>(t.formulare, name.replace(/[:.].*$/, "").replace(/-neu$/, ""));
  }

  /** Welcher Reiter offen ist; `umleiten`: Die Adresse meint einen anderen Reiter oder einen Abschnitt. */
  function waehle(roh: string | string[] | undefined, o: WahlAngaben<R> = {}): DetailReiterWahl<R, A> {
    const wert = erster(roh);
    const formular = erster(o.formular);
    const bleibt = { reiter: uebersicht, abschnitt: null, umleiten: false };
    const da = (r: R) => !o.nur || o.nur.includes(r);
    if (!wert && formular && !o.gefaltet) {
      const abschnitt = abschnittZuFormular(formular);
      return abschnitt && da(t.abschnitte[abschnitt]) ? { reiter: t.abschnitte[abschnitt], abschnitt, umleiten: true } : bleibt;
    }
    const reiter = t.reiter.find((r) => r === wert);
    if (!reiter || reiter === uebersicht) return bleibt;
    if (o.gefaltet) return { reiter: uebersicht, abschnitt: namen.find((a) => t.abschnitte[a] === reiter) ?? null, umleiten: true };
    if (!da(reiter)) return { reiter: uebersicht, abschnitt: null, umleiten: true };
    return { reiter, abschnitt: null, umleiten: false };
  }

  /** Adresse eines Reiters. */
  const reiterHref = (id: string, reiter: R): string => (reiter === uebersicht ? `${t.pfad}/${id}` : `${t.pfad}/${id}?reiter=${reiter}`);
  /** Adresse eines Reiters mit Sprung zum Abschnitt. */
  const abschnittHref = (id: string, abschnitt: A): string => `${reiterHref(id, t.abschnitte[abschnitt])}#${abschnitt}`;

  /** Ziel einer Weiterleitung; die übrigen Suchparameter (z. B. `formular`) bleiben. */
  function umleitung(id: string, suche: Record<string, string | string[] | undefined>, wahl: DetailReiterWahl<R, A>): string {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(suche)) if (typeof v === "string" && k !== "reiter") p.set(k, v);
    if (wahl.reiter !== uebersicht) p.set("reiter", wahl.reiter);
    return `${t.pfad}/${id}${p.size > 0 ? `?${p.toString()}` : ""}${wahl.abschnitt ? `#${wahl.abschnitt}` : ""}`;
  }

  return { abschnittZuAnker, abschnittZuFormular, waehle, reiterHref, abschnittHref, umleitung };
}
