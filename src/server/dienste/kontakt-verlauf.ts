// Was mit einem Kontakt läuft (Paket „kontakte“, Kontaktkarte): Schäden, Aufgaben, Buchungen und E-Mails, je Art gezählt und
// seitenweise. Der Kontakt sichtbar heißt nicht, dass es auch seine Vorgänge sind: Jede Art filtert mit ihrer eigenen
// Sichtbedingung. Buchungen haben keinen Bezug zum Kontakt; gezeigt werden die der Schäden, bei denen er der Handwerker ist
// (Buchung UND Schaden müssen sichtbar sein).

import type { Prisma } from "@/generated/prisma/client";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { emailBedingung, ladeSicht, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { seitenLage } from "./blatt";
import { verlangeKontakt } from "./kontakte";

export const VERLAUF_KURZ = 5;
export const VERLAUF_SEITE = 50;
export const VERLAUF_ARTEN = ["schaeden", "aufgaben", "buchungen", "emails"] as const;
export type VerlaufArt = (typeof VERLAUF_ARTEN)[number];

const ORT = {
  wohnobjekt: { select: { name: true } },
  wohnung: { select: { bezeichnung: true, wohnobjekt: { select: { name: true } } } },
} as const;

/** Je Art die neuesten Einträge (offene zuerst); mit `alle` diese Art als ganze Liste in Seiten. */
export async function holeKontaktVerlauf(akteur: Akteur, id: string, o: { alle?: VerlaufArt; seite?: number } = {}) {
  verlangeLesen(akteur);
  await verlangeKontakt(akteur, id, "lesen");
  const s = await ladeSicht(akteur);
  const amOrt = objektOderWohnungBedingung(s);
  const schadenWo = undBereich<Prisma.SchadenWhereInput>({ kontaktId: id }, amOrt);
  const aufgabeWo = undBereich<Prisma.AufgabeWhereInput>({ kontaktId: id }, amOrt);
  const buchungWo = undBereich<Prisma.BuchungWhereInput>({ schaden: schadenWo }, amOrt);
  const emailWo = undBereich<Prisma.EmailWhereInput>({ kontaktId: id }, emailBedingung(s));
  const [schaeden, schaedenOffen, aufgaben, aufgabenOffen, buchungen, emails] = await Promise.all([
    db.schaden.count({ where: schadenWo }),
    db.schaden.count({ where: { AND: [schadenWo, { abgeschlossenAm: null }] } }),
    db.aufgabe.count({ where: aufgabeWo }),
    db.aufgabe.count({ where: { AND: [aufgabeWo, { status: { not: "ERLEDIGT" } }] } }),
    db.buchung.count({ where: buchungWo }),
    db.email.count({ where: emailWo }),
  ]);
  const zahl = { schaeden, aufgaben, buchungen, emails };
  const seiten = o.alle ? Math.max(1, Math.ceil(zahl[o.alle] / VERLAUF_SEITE)) : 1;
  const lage = seitenLage({ seite: o.seite }, VERLAUF_SEITE, seiten);
  /** ohne `alle` je Art die ersten, mit `alle` nur diese Art */
  const teil = (art: VerlaufArt) => (o.alle ? { skip: o.alle === art ? lage.ab : 0, take: o.alle === art ? VERLAUF_SEITE : 0 } : { skip: 0, take: VERLAUF_KURZ });
  const [schadenListe, aufgabenListe, buchungsListe, emailListe] = await Promise.all([
    db.schaden.findMany({
      where: schadenWo,
      select: { id: true, titel: true, status: true, gemeldetAm: true, ...ORT },
      orderBy: [{ abgeschlossenAm: { sort: "desc", nulls: "first" } }, { gemeldetAm: "desc" }, { id: "asc" }],
      ...teil("schaeden"),
    }),
    db.aufgabe.findMany({
      where: aufgabeWo,
      select: { id: true, titel: true, status: true, faelligAm: true, wohnobjektId: true, wohnungId: true, ...ORT },
      orderBy: [{ erledigtAm: { sort: "desc", nulls: "first" } }, { faelligAm: { sort: "asc", nulls: "last" } }, { id: "asc" }],
      ...teil("aufgaben"),
    }),
    db.buchung.findMany({
      where: buchungWo,
      select: { id: true, art: true, kategorie: true, betragCent: true, datum: true, beschreibung: true, schaden: { select: { id: true, titel: true } } },
      orderBy: [{ datum: "desc" }, { id: "asc" }],
      ...teil("buchungen"),
    }),
    db.email.findMany({ where: emailWo, select: { id: true, betreff: true, von: true, datum: true }, orderBy: [{ datum: "desc" }, { id: "asc" }], ...teil("emails") }),
  ]);
  return {
    zahl,
    offen: { schaeden: schaedenOffen, aufgaben: aufgabenOffen },
    schaeden: schadenListe,
    aufgaben: aufgabenListe,
    buchungen: buchungsListe,
    emails: emailListe,
    seite: lage.seite,
    seiten,
  };
}
export type KontaktVerlauf = Awaited<ReturnType<typeof holeKontaktVerlauf>>;
