// Eingaben und Stammdaten eines Interessenten laden (Paket „interessenten“). Ohne Akteur: Rechte prüfen die Dienste vorher; die Werte
// (Bankverbindung, Geburtsdaten, Antworten zur Prüfung) gehen nur an Personen mit `darfPruefung`.

import { datumZuEingabe } from "@/lib/datum";
import { leseAngaben } from "@/lib/interessenten/angaben";
import type { InteressentPhase, InteressentStand } from "@/lib/interessenten/arten";
import { leseEinstellungen } from "@/lib/interessenten/link";
import { phaseErlaubt } from "@/lib/interessenten/regeln";
import type { StandDaten } from "@/lib/interessenten/vorschlaege";
import { db, type Tx } from "@/server/db";

const LINK = { id: true, phase: true, einstellungen: true, laeuftAbAm: true, widerrufenAm: true, angabenAm: true, angabenFassung: true, erstelltAm: true, pinHash: true, pinFehlversuche: true, pinGesperrtAm: true } as const;

/** Links eines Interessenten: je Phase der gültige und die Eingaben; frühere ohne Eingaben fallen weg. */
export async function ladeLinks(client: Tx | typeof db, interessentId: string, stand: InteressentStand) {
  const links = await client.interessentLink.findMany({ where: { interessentId }, select: { ...LINK, angaben: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] });
  const jetzt = Date.now();
  return links.map(({ pinHash, ...l }) => ({
    ...l,
    mitPin: pinHash !== null,
    einstellungen: leseEinstellungen(l.einstellungen),
    angaben: leseAngaben(l.phase, l.angaben),
    gueltig: l.widerrufenAm === null && l.laeuftAbAm.getTime() > jetzt && phaseErlaubt(l.phase, stand),
  }));
}
export type InteressentLinkAnsicht = Awaited<ReturnType<typeof ladeLinks>>[number];

/** Je Phase die jüngste Eingabe (älteste Phase zuerst eingegangen → zuerst). */
export function geltendeEingaben(links: InteressentLinkAnsicht[]) {
  const je = new Map<InteressentPhase, InteressentLinkAnsicht>();
  for (const l of links) if (l.angaben && l.angabenAm && (je.get(l.phase)?.angabenAm?.getTime() ?? 0) <= l.angabenAm.getTime()) je.set(l.phase, l);
  return [...je.values()].sort((a, b) => a.angabenAm!.getTime() - b.angabenAm!.getTime());
}

/** Hat die Person in der Selbstauskunft angegeben, dass eine öffentliche Stelle die Miete zahlt? */
export const amtAngegeben = (eingaben: InteressentLinkAnsicht[]) => eingaben.some((l) => l.angaben?.phase === "ANMIETUNG" && l.angaben.daten.oeffentlicheStelle === true);

/** Soll eine öffentliche Stelle die Miete zahlen? Von der Verwaltung gesetzt oder in der Selbstauskunft angegeben. */
export async function zahltAmt(client: Tx | typeof db, id: string, stand: InteressentStand): Promise<boolean> {
  const { amtZahlt } = await client.interessent.findUniqueOrThrow({ where: { id }, select: { amtZahlt: true } });
  return amtZahlt || amtAngegeben(geltendeEingaben(await ladeLinks(client, id, stand)));
}

const PERSON = { id: true, anrede: true, vorname: true, name: true, geburtsdatum: true, anschrift: true, telefon: true, email: true } as const;
const EIGENE = { erwachsene: true, kinder: true, iban: true, kontoinhaber: true, notfallName: true, notfallTelefon: true, notfallBeziehung: true } as const;

export async function ladeStammdaten(client: Tx | typeof db, id: string) {
  const x = await client.interessent.findUniqueOrThrow({ where: { id }, select: EIGENE });
  const personen = await client.interessentPerson.findMany({ where: { interessentId: id }, select: PERSON, orderBy: { reihenfolge: "asc" } });
  return { ...x, personen };
}

export function alsStand(s: Awaited<ReturnType<typeof ladeStammdaten>>): StandDaten {
  return {
    personen: s.personen.map((p) => ({ ...p, geburtsdatum: p.geburtsdatum ? datumZuEingabe(p.geburtsdatum) : null })),
    eigene: {
      erwachsene: s.erwachsene === null ? null : String(s.erwachsene),
      kinder: s.kinder === null ? null : String(s.kinder),
      iban: s.iban,
      kontoinhaber: s.kontoinhaber,
      notfallName: s.notfallName,
      notfallTelefon: s.notfallTelefon,
      notfallBeziehung: s.notfallBeziehung,
    },
  };
}

/** Kennzeichen des gezeigten Stands: Kam seitdem eine neue Eingabe oder Änderung dazu, wird nicht übernommen. */
export const kennzeichen = (version: number, eingaben: InteressentLinkAnsicht[]) => [version, ...eingaben.map((l) => `${l.id}.${l.angabenFassung}`)].join("|");
