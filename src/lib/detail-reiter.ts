// Gemeinsamer Kern der Reiter auf Detailseiten (Wohnobjekt: `objekt-reiter.ts`, Einheit: `einheit-reiter.ts`, Mietverhältnis:
// `mietverhaeltnis-reiter.ts`): `?reiter=` in der Adresse, Abschnitte mit Anker, Weiterleitung früherer Reiter, Anker und Formular-Adressen
// (`?formular=…`), Adressen für Links. Namen und Reihenfolge kommen aus `reiter.ts`. Je Seite gibt es nur eine Tabelle. Reine Funktionen.

import { formularSeite, mitFormular } from "./formular/adresse";

export interface ReiterTabelle<R extends string, A extends string> {
  /** Seite ohne Id, z. B. „/wohnobjekte“ */
  pfad: string;
  /** Reiter in Reihenfolge; der erste ist die Übersicht (steht nicht in der Adresse). Ids nie umbenennen (AGENTS.md). */
  reiter: readonly R[];
  /** Abschnitte mit Anker (`#zaehler`) und ihr Reiter */
  abschnitte: Readonly<Record<A, R>>;
  /** frühere Anker, die nicht mit dem Namen eines Abschnitts beginnen */
  fruehereAnker?: Readonly<Record<string, A>>;
  /** Anker einzelner Einträge („aufgabe-<id>“) und ihr Abschnitt; der Sprung geht weiter zum Eintrag */
  eintragsAnker?: Readonly<Record<string, A>>;
  /** frühere Reiter (`FRUEHERE_REITER` in `reiter.ts`) */
  fruehereReiter?: Readonly<Record<string, { reiter: R; abschnitt?: A }>>;
  /** Abschnitte, die früher in diesem Reiter standen (`UMGEZOGEN` in `reiter.ts`) */
  umgezogen?: Readonly<Partial<Record<R, readonly A[]>>>;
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
      const treffer = namen.find((x) => x === name) ?? aus<A>(t.fruehereAnker ?? {}, name) ?? aus<A>(t.eintragsAnker ?? {}, name);
      if (treffer) return treffer;
    }
    return null;
  }

  /** Abschnitt zu einem Formular der Adresse („zaehlerstand-neu.<id>“, „buchung:<id>“). */
  function abschnittZuFormular(name: string): A | null {
    return aus<A>(t.formulare, name.replace(/[:.].*$/, "").replace(/-neu$/, ""));
  }

  /** Adresse, zu der ein Anker im offenen Reiter gehört; null: Er steht hier richtig oder ist unbekannt. */
  function ankerHref(id: string, anker: string, offen: R): string | null {
    const abschnitt = abschnittZuAnker(anker);
    if (!abschnitt || t.abschnitte[abschnitt] === offen) return null;
    const a = anker.replace(/^#/, "");
    return Object.hasOwn(t.eintragsAnker ?? {}, a.split("-")[0]) ? `${reiterHref(id, t.abschnitte[abschnitt])}#${a}` : abschnittHref(id, abschnitt);
  }

  /** Welcher Reiter offen ist; `umleiten`: Die Adresse meint einen anderen Reiter oder einen Abschnitt. */
  function waehle(roh: string | string[] | undefined, o: WahlAngaben<R> = {}): DetailReiterWahl<R, A> {
    const wert = erster(roh);
    const formular = erster(o.formular);
    const bleibt = { reiter: uebersicht, abschnitt: null, umleiten: false };
    const da = (r: R) => !o.nur || o.nur.includes(r);
    const zumFormular = formular && !o.gefaltet ? abschnittZuFormular(formular) : null;
    const formularWahl = zumFormular && da(t.abschnitte[zumFormular]) ? { reiter: t.abschnitte[zumFormular], abschnitt: zumFormular, umleiten: true } : null;
    if (!wert && formular && !o.gefaltet) return formularWahl ?? bleibt;
    const frueher = wert ? aus(t.fruehereReiter ?? {}, wert) : null;
    if (frueher) return formularWahl ?? { reiter: frueher.reiter, abschnitt: frueher.abschnitt ?? null, umleiten: true };
    const reiter = t.reiter.find((r) => r === wert);
    if (!reiter || reiter === uebersicht) return bleibt;
    if (formularWahl && t.umgezogen?.[reiter]?.includes(formularWahl.abschnitt)) return formularWahl;
    if (o.gefaltet) return { reiter: uebersicht, abschnitt: namen.find((a) => t.abschnitte[a] === reiter) ?? null, umleiten: true };
    if (!da(reiter)) return { reiter: uebersicht, abschnitt: null, umleiten: true };
    return { reiter, abschnitt: null, umleiten: false };
  }

  /** Adresse eines Reiters. */
  const reiterHref = (id: string, reiter: R): string => (reiter === uebersicht ? `${t.pfad}/${id}` : `${t.pfad}/${id}?reiter=${reiter}`);
  /** Adresse eines Reiters mit Sprung zum Abschnitt. */
  const abschnittHref = (id: string, abschnitt: A): string => `${reiterHref(id, t.abschnitte[abschnitt])}#${abschnitt}`;

  /** Adresse eines Reiters mit offenem Formular (Name über `formularName`). */
  const formularHref = (id: string, reiter: R, name: string): string => `${t.pfad}/${id}${mitFormular(reiter === uebersicht ? "" : `reiter=${reiter}`, name)}`;

  /** Formularseite „Bearbeiten“ im Seitenkopf; nach dem Speichern geht es zurück in den offenen Reiter. */
  const bearbeitenHref = (id: string, offen: R): string => formularSeite(`${t.pfad}/${id}/bearbeiten`, {}, offen === uebersicht ? undefined : reiterHref(id, offen));

  /** Ziel einer Weiterleitung; die übrigen Suchparameter (z. B. `formular`) bleiben. */
  function umleitung(id: string, suche: Record<string, string | string[] | undefined>, wahl: DetailReiterWahl<R, A>): string {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(suche)) if (typeof v === "string" && k !== "reiter") p.set(k, v);
    if (wahl.reiter !== uebersicht) p.set("reiter", wahl.reiter);
    return `${t.pfad}/${id}${p.size > 0 ? `?${p.toString()}` : ""}${wahl.abschnitt ? `#${wahl.abschnitt}` : ""}`;
  }

  return { abschnittZuAnker, abschnittZuFormular, ankerHref, waehle, reiterHref, abschnittHref, formularHref, bearbeitenHref, umleitung };
}
