// Adressen aus den Stammdaten zu einer ausgehenden E-Mail (Pakete „mailversand“, „pdfversand“): am Entwurf als Vorschlag, in der Vorschau als
// Name hinter der Adresse. Rechte an der E-Mail prüft der Dienst; Kontakte und Hausverwaltungen nur im Bereich der Person.

import { heute } from "@/lib/datum";
import { KONTAKT_ROLLE_BEZEICHNUNG, kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { absenderAnzeige } from "@/lib/mail/absender";
import { gleicheAdresse, istMailAdresse, type BekannteAdresse, type MailArt } from "@/lib/mail/regeln";
import { personName } from "@/lib/interessenten/regeln";
import type { Akteur } from "@/server/access/regeln";
import { hausverwaltungBedingung, kontaktBedingung, ladeSicht, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { DOKUMENT_ORT, mietverhaeltnisDesDokuments } from "./dokument-bezug";
import { ortDerMail, type MailBezug } from "./weg";

type Mail = MailBezug & {
  art: MailArt;
  anhaenge: { dokumentId: string | null }[];
  mietverhaeltnis: { mieter: { name: string; email: string | null }[] } | null;
  schaden: { kontaktId: string | null } | null;
  email: { von: string; vonAdresse: string } | null;
};

/**
 * Zum Dokument: die Mieter seines Mietverhältnisses, sonst die heutigen Mieter seiner Einheit; dazu Kontakte des Mietverhältnisses und des Objekts und
 * die Hausverwaltung. An einem Dokument des ganzen Objekts ohne Mieter: Das wären alle im Haus.
 */
async function amOrt(akteur: Akteur, m: Mail): Promise<BekannteAdresse[]> {
  const ort = await ortDerMail(m);
  if (!ort) return [];
  const s = await ladeSicht(akteur);
  const docs = await db.dokument.findMany({ where: { id: { in: m.anhaenge.flatMap((a) => (a.dokumentId ? [a.dokumentId] : [])) } }, select: DOKUMENT_ORT });
  const mvIds = docs.flatMap((d) => mietverhaeltnisDesDokuments(d) ?? []);
  const tag = heute();
  const mvs = ort.wohnungId
    ? await db.mietverhaeltnis.findMany({
        where: { wohnungId: ort.wohnungId, ...(mvIds.length > 0 ? { id: { in: mvIds } } : { beginn: { lte: tag }, OR: [{ ende: null }, { ende: { gte: tag } }] }) },
        select: { id: true, mieter: { select: { name: true, email: true }, orderBy: MIETER_REIHENFOLGE } },
        orderBy: [{ beginn: "desc" }, { id: "asc" }],
      })
    : [];
  const kontakte = await db.kontakt.findMany({
    where: undBereich({ email: { not: null }, OR: [{ mietverhaeltnisId: { in: mvs.map((x) => x.id) } }, { objekte: { some: { wohnobjektId: ort.wohnobjektId } } }] }, kontaktBedingung(s)),
    select: { name: true, firma: true, email: true, rolle: true },
    orderBy: [{ rolle: "asc" }, { name: "asc" }, { id: "asc" }],
  });
  const hv = await db.hausverwaltung.findMany({ where: undBereich({ email: { not: null }, wohnobjekte: { some: { id: ort.wohnobjektId } } }, hausverwaltungBedingung(s)), select: { name: true, email: true } });
  return [
    ...mvs.flatMap((x) => x.mieter.flatMap((p) => (p.email ? [{ adresse: p.email, name: `${p.name} (Mieter)` }] : []))),
    ...hv.map((h) => ({ adresse: h.email!, name: `${h.name} (Hausverwaltung)` })),
    ...kontakte.map((k) => ({ adresse: k.email!, name: `${kontaktAnzeigeName(k)} (${KONTAKT_ROLLE_BEZEICHNUNG[k.rolle]})` })),
  ];
}

/** Bekannte Adressen zum Bezug, jede einmal und nur, was als Adresse gilt. */
export async function bekannteAdressen(akteur: Akteur, m: Mail): Promise<BekannteAdresse[]> {
  const bekannt: BekannteAdresse[] = [];
  for (const x of m.mietverhaeltnis?.mieter ?? []) if (x.email) bekannt.push({ adresse: x.email, name: `${x.name} (Mieter)` });
  if (m.schaden?.kontaktId) {
    const k = await db.kontakt.findFirst({ where: undBereich({ id: m.schaden.kontaktId }, kontaktBedingung(await ladeSicht(akteur))), select: { name: true, firma: true, email: true } });
    if (k?.email) bekannt.push({ adresse: k.email, name: `${kontaktAnzeigeName(k)} (beauftragter Handwerker)` });
  }
  if (m.email?.vonAdresse) bekannt.push({ adresse: m.email.vonAdresse, name: `${absenderAnzeige(m.email.von)} (Absender der E-Mail)` });
  if (m.interessentId) {
    const personen = await db.interessentPerson.findMany({ where: { interessentId: m.interessentId, email: { not: null } }, select: { vorname: true, name: true, email: true }, orderBy: { reihenfolge: "asc" } });
    bekannt.push(...personen.map((p) => ({ adresse: p.email!, name: `${personName(p)} (Interessent)` })));
  }
  if (m.art === "DOKUMENT") bekannt.push(...(await amOrt(akteur, m)));
  if (m.art === "TEST") bekannt.push({ adresse: akteur.nutzer.email, name: "Sie" });
  return bekannt.map((b) => ({ ...b, adresse: b.adresse.trim() })).filter((b, i, alle) => istMailAdresse(b.adresse) && alle.findIndex((x) => gleicheAdresse(x.adresse, b.adresse)) === i);
}
