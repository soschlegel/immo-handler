// Ausgehende E-Mails lesen (Paket „mailversand“): eine einzelne samt bekannten Adressen für die Vorschau, die Liste „Gesendet“, Listen am Bezug
// und die Versandvermerke an Dokumenten. Rechte wie am Bezug; nur in der Web-Oberfläche, nicht über REST oder MCP.

import type { Prisma } from "@/generated/prisma/client";
import { formatiereZeitpunkt } from "@/lib/datum";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { absenderAnzeige } from "@/lib/mail/absender";
import { mailZustand, type BekannteAdresse } from "@/lib/mail/regeln";
import type { MailVermerk } from "@/lib/mail/vermerk";
import { NichtGefundenFehler, ZugriffsFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeWeb } from "@/server/access/pruefen";
import { darfSchreiben, darfVerwalten, type Akteur } from "@/server/access/regeln";
import { istEingeschraenkt, kontaktBedingung, ladeSicht, undBereich, type OrtRecht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeVorgaenge } from "@/server/dokumente/eintrag";
import { ladeWegwahl, objektDerMail } from "@/server/mail/weg";
import { MAIL_UNBEKANNT, sichtbareMails, verlangeMail } from "@/server/mail/recht";

export const PRO_SEITE = 25;
/** „JJJJ-MM-TT“ in deutscher Ortszeit */
const ORTSTAG = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });

const PERSON = { select: { name: true, email: true } } as const;
const BEZUG = {
  mietverhaeltnis: { select: { id: true, wohnung: { select: { bezeichnung: true } }, mieter: { select: { name: true, email: true }, orderBy: { erstelltAm: "asc" } } } },
  schaden: { select: { id: true, titel: true, kontaktId: true } },
  email: { select: { id: true, betreff: true, von: true, vonAdresse: true, datum: true } },
} as const satisfies Prisma.AusgehendeMailInclude;

const LISTE = { id: true, art: true, status: true, an: true, betreff: true, versuchAm: true, gesendetAm: true, erstelltAm: true, ...BEZUG, erstelltVon: PERSON, gesendetVon: PERSON, _count: { select: { anhaenge: true } } } as const satisfies Prisma.AusgehendeMailSelect;
type Zeile = Prisma.AusgehendeMailGetPayload<{ select: typeof LISTE }>;

const personName = (p: { name: string | null; email: string } | null) => p && (p.name ?? p.email);

function bezugVon(m: Pick<Zeile, "mietverhaeltnis" | "schaden" | "email">): { text: string; href: string } | null {
  if (m.mietverhaeltnis) return { text: `${m.mietverhaeltnis.wohnung.bezeichnung} · ${m.mietverhaeltnis.mieter.map((x) => x.name).join(", ") || "Mietverhältnis"}`, href: `/mietverhaeltnisse/${m.mietverhaeltnis.id}` };
  if (m.schaden) return { text: m.schaden.titel, href: `/schaeden/${m.schaden.id}` };
  return m.email && { text: m.email.betreff || "(ohne Betreff)", href: `/postfach/${m.email.id}` };
}

const zeile = (m: Zeile) => ({
  id: m.id,
  art: m.art,
  zustand: mailZustand(m),
  an: m.an,
  betreff: m.betreff,
  am: m.gesendetAm ?? m.versuchAm ?? m.erstelltAm,
  bezug: bezugVon(m),
  person: personName(m.gesendetVon ?? m.erstelltVon),
  anhaenge: m._count.anhaenge,
});
export type MailZeile = ReturnType<typeof zeile>;

/** Ausgehende E-Mails, neueste zuerst: Entwürfe oder alles, was schon einen Versuch hinter sich hat; wahlweise nur zu einem Bezug. */
export async function listeMails(akteur: Akteur, f: { entwuerfe?: boolean; mietverhaeltnisId?: string; schadenId?: string; emailId?: string; seite?: number; proSeite?: number } = {}) {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  const { mietverhaeltnisId, schadenId, emailId } = f;
  const where = await sichtbareMails(akteur, { status: f.entwuerfe ? "ENTWURF" : { not: "ENTWURF" }, mietverhaeltnisId, schadenId, emailId });
  const proSeite = f.proSeite ?? PRO_SEITE;
  const gesamt = await db.ausgehendeMail.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const seite = Math.min(Math.max(Math.floor(f.seite ?? 1), 1), seiten);
  const zeilen = await db.ausgehendeMail.findMany({ where, select: LISTE, orderBy: [f.entwuerfe ? { geaendertAm: "desc" } : { versuchAm: "desc" }, { id: "asc" }], skip: (seite - 1) * proSeite, take: proSeite });
  return { eintraege: zeilen.map(zeile), gesamt, seite, seiten };
}

/** Eine ausgehende E-Mail mit Anhängen, den aus den Stammdaten bekannten Adressen und früheren Sendungen derselben Dokumente. */
export async function holeMail(akteur: Akteur, id: string) {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  await verlangeMail(akteur, id, "lesen");
  const m = await db.ausgehendeMail.findUnique({
    where: { id },
    include: { ...BEZUG, erstelltVon: PERSON, gesendetVon: PERSON, anhaenge: { orderBy: { reihenfolge: "asc" }, select: { id: true, name: true, groesse: true, mimeTyp: true, dokumentId: true, schadenFotoId: true } } },
  });
  if (!m) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  const bekannt: BekannteAdresse[] = [];
  for (const x of m.mietverhaeltnis?.mieter ?? []) if (x.email) bekannt.push({ adresse: x.email, name: `${x.name} (Mieter)` });
  if (m.schaden?.kontaktId) {
    const k = await db.kontakt.findFirst({ where: undBereich({ id: m.schaden.kontaktId }, kontaktBedingung(await ladeSicht(akteur))), select: { name: true, firma: true, email: true } });
    if (k?.email) bekannt.push({ adresse: k.email, name: `${kontaktAnzeigeName(k)} (beauftragter Handwerker)` });
  }
  if (m.email?.vonAdresse) bekannt.push({ adresse: m.email.vonAdresse, name: `${absenderAnzeige(m.email.von)} (Absender der E-Mail)` });
  if (m.art === "TEST") bekannt.push({ adresse: akteur.nutzer.email, name: "Sie" });
  const dokumente = m.anhaenge.flatMap((a) => (a.dokumentId ? [a.dokumentId] : []));
  const frueher = m.status === "ENTWURF" && m.art === "SCHREIBEN" ? [...(await versandVermerke(akteur, dokumente)).values()].flat().filter((v) => v.zustand !== "FEHLGESCHLAGEN") : [];
  const darf = (recht: OrtRecht) =>
    verlangeMail(akteur, id, recht).then(
      () => true,
      (fehler: unknown) => {
        if (fehler instanceof ZugriffsFehler) return false;
        throw fehler;
      },
    );
  /** für Knöpfe; die Dienste prüfen selbst */
  const rechte = { schreiben: darfSchreiben(akteur) && (await darf("aendern")), loeschen: istEingeschraenkt(akteur) ? darfSchreiben(akteur) && (await darf("zusatz")) : darfVerwalten(akteur) };
  // Nur am Entwurf und nur für die lesende Person: wählbare Wege und der gewählte, wenn sie ihn nutzen kann.
  const wahl = m.status === "ENTWURF" && rechte.schreiben && m.art !== "TEST" ? await ladeWegwahl(akteur, await objektDerMail(m)) : null;
  return { ...m, wahl, gewaehlt: wahl?.wege.find((w) => w.id === m.versandwegId) ?? null, rechte, zustand: mailZustand(m), bezug: bezugVon(m), person: personName(m.gesendetVon ?? m.erstelltVon), bekannt, frueher: [...new Map(frueher.map((v) => [v.mailId, v])).values()] };
}
export type MailAnsicht = Awaited<ReturnType<typeof holeMail>>;

/** Text der beantworteten E-Mail für das Zitat auf Wunsch (nur am Entwurf einer Antwort). */
export async function holeZitatQuelle(akteur: Akteur, id: string): Promise<{ von: string; datum: string; text: string } | null> {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  await verlangeMail(akteur, id, "lesen");
  const e = (await db.ausgehendeMail.findUnique({ where: { id }, select: { email: { select: { von: true, datum: true, text: true } } } }))?.email;
  return e?.text.trim() ? { von: absenderAnzeige(e.von), datum: formatiereZeitpunkt(e.datum), text: e.text.slice(0, 10_000) } : null;
}

/** Versandvermerke je Dokument, neueste zuerst; gesammelt in einer Abfrage. Nur aus E-Mails, die die Person sehen darf. */
export async function versandVermerke(akteur: Akteur, dokumentIds: readonly string[]): Promise<Map<string, MailVermerk[]>> {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  const ergebnis = new Map<string, MailVermerk[]>();
  if (dokumentIds.length === 0) return ergebnis;
  const ids = [...new Set(dokumentIds)];
  const mails = await db.ausgehendeMail.findMany({
    where: await sichtbareMails(akteur, { status: { not: "ENTWURF" }, anhaenge: { some: { dokumentId: { in: ids } } } }),
    select: { id: true, status: true, an: true, abgelehnt: true, weg: true, wegBezeichnung: true, absender: true, versuchAm: true, gesendetAm: true, gesendetVon: PERSON, anhaenge: { where: { dokumentId: { in: ids } }, select: { dokumentId: true } } },
    orderBy: [{ versuchAm: "desc" }, { id: "asc" }],
  });
  for (const m of mails) {
    const v: MailVermerk = { mailId: m.id, zustand: mailZustand(m), am: formatiereZeitpunkt((m.gesendetAm ?? m.versuchAm)!), tag: ORTSTAG.format((m.gesendetAm ?? m.versuchAm)!), an: m.an.filter((a) => !m.abgelehnt.includes(a)), weg: m.weg, bezeichnung: m.wegBezeichnung, absender: m.absender, von: personName(m.gesendetVon) };
    for (const a of m.anhaenge) ergebnis.set(a.dokumentId!, [...(ergebnis.get(a.dokumentId!) ?? []), v]);
  }
  return ergebnis;
}

/** Welche dieser Dokumente ein erzeugtes Schreiben an die Mieter sind, das sich per E-Mail senden lässt (Knopf; der Dienst prüft erneut). */
export async function mailbareSchreiben(akteur: Akteur, dokumentIds: readonly string[]): Promise<Set<string>> {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  if (dokumentIds.length === 0) return new Set();
  const [vorgaenge, docs] = await Promise.all([
    ladeVorgaenge(db, dokumentIds),
    db.dokument.findMany({
      where: { id: { in: [...dokumentIds] }, geschuetzt: false, mimeTyp: "application/pdf", OR: [{ mietverhaeltnisId: { not: null } }, { abrechnung: { mietverhaeltnisId: { not: null } } }] },
      select: { id: true, uebergabeprotokolle: { select: { id: true }, take: 1 } },
    }),
  ]);
  return new Set(docs.filter((d) => vorgaenge.has(d.id) || d.uebergabeprotokolle.length > 0).map((d) => d.id));
}

/**
 * Kann die Person zu diesem Bezug senden? Für Knöpfe: `schreibbar` = Bearbeiter in der Web-Oberfläche; ohne nutzbaren Versandweg nennt
 * `grund`, was fehlt, und `einrichten` die Seite dafür (nur, wer ihn selbst anlegen darf).
 */
export async function holeMailBereit(akteur: Akteur, bezug: { mietverhaeltnisId?: string | null; schadenId?: string | null; emailId?: string | null }) {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  if (!darfSchreiben(akteur)) return { schreibbar: false, grund: null, einrichten: null };
  const { grund, einrichten } = await ladeWegwahl(akteur, await objektDerMail({ mietverhaeltnisId: null, schadenId: null, emailId: null, ...bezug }));
  return { schreibbar: true, grund, einrichten };
}
export type MailBereit = Awaited<ReturnType<typeof holeMailBereit>>;

/** Vermerke und Sende-Knöpfe für die Dokumente einer Seite; ihre Schreiben gehören alle zu einem Mietverhältnis. */
export async function holeMailStand(akteur: Akteur, dokumentIds: readonly (string | null | undefined)[]) {
  const ids = [...new Set(dokumentIds.filter((x): x is string => Boolean(x)))];
  const [vermerke, mailbar] = await Promise.all([versandVermerke(akteur, ids), darfSchreiben(akteur) ? mailbareSchreiben(akteur, ids) : new Set<string>()]);
  const erstes = [...mailbar][0];
  const d = erstes ? await db.dokument.findUnique({ where: { id: erstes }, select: { mietverhaeltnisId: true, abrechnung: { select: { mietverhaeltnisId: true } } } }) : null;
  const bereit: MailBereit = d ? await holeMailBereit(akteur, { mietverhaeltnisId: d.mietverhaeltnisId ?? d.abrechnung?.mietverhaeltnisId }) : { schreibbar: false, grund: null, einrichten: null };
  return { vermerke, mailbar, bereit };
}
export type MailStand = Awaited<ReturnType<typeof holeMailStand>>;
