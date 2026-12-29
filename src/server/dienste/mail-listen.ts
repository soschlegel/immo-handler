// Ausgehende E-Mails lesen (Paket „mailversand“): eine einzelne samt bekannten Adressen für die Vorschau, die Liste „Gesendet“, Listen am Bezug
// und die Versandvermerke an Dokumenten. Rechte wie am Bezug; nur in der Web-Oberfläche, nicht über REST oder MCP.

import type { Prisma } from "@/generated/prisma/client";
import { formatiereZeitpunkt } from "@/lib/datum";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { personName } from "@/lib/interessenten/regeln";
import { absenderAnzeige } from "@/lib/mail/absender";
import { mailZustand, NUR_MIT_ANHANG } from "@/lib/mail/regeln";
import type { MailVermerk } from "@/lib/mail/vermerk";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { NichtGefundenFehler, ZugriffsFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeWeb } from "@/server/access/pruefen";
import { darfSchreiben, darfVerwalten, type Akteur } from "@/server/access/regeln";
import { dokumentBedingung, istEingeschraenkt, ladeSicht, undBereich, type OrtRecht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeVorgaenge } from "@/server/dokumente/eintrag";
import { schreibenOhneKosten } from "@/server/nebenkosten/ohne-kosten";
import { rueckweg } from "@/lib/mail/rueckweg";
import { bezugDesDokuments, DOKUMENT_ORT } from "@/server/mail/dokument-bezug";
import { bekannteAdressen } from "@/server/mail/vorschlaege";
import { ladeWegwahl, OHNE_BEZUG, ortDerMail, type MailBezug } from "@/server/mail/weg";
import { MAIL_UNBEKANNT, sichtbareMails, verlangeMail } from "@/server/mail/recht";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";

export const PRO_SEITE = 25;
/** „JJJJ-MM-TT“ in deutscher Ortszeit */
const ORTSTAG = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });

const PERSON = { select: { name: true, email: true } } as const;
const BEZUG = {
  mietverhaeltnis: { select: { id: true, wohnung: { select: { bezeichnung: true } }, mieter: { select: { name: true, email: true }, orderBy: MIETER_REIHENFOLGE } } },
  schaden: { select: { id: true, titel: true, kontaktId: true } },
  email: { select: { id: true, betreff: true, von: true, vonAdresse: true, datum: true } },
  interessent: { select: { id: true, wohnung: { select: { bezeichnung: true } }, personen: { select: { vorname: true, name: true }, orderBy: { reihenfolge: "asc" } } } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } },
  wohnobjekt: { select: { id: true, name: true } },
} as const satisfies Prisma.AusgehendeMailInclude;

const LISTE = { id: true, art: true, status: true, an: true, betreff: true, versuchAm: true, gesendetAm: true, erstelltAm: true, ...BEZUG, erstelltVon: PERSON, gesendetVon: PERSON, _count: { select: { anhaenge: true } } } as const satisfies Prisma.AusgehendeMailSelect;
type Zeile = Prisma.AusgehendeMailGetPayload<{ select: typeof LISTE }>;

const nutzerName = (p: { name: string | null; email: string } | null) => p && (p.name ?? p.email);

function bezugVon(m: Pick<Zeile, keyof typeof BEZUG>): { text: string; href: string } | null {
  if (m.mietverhaeltnis) return { text: `${m.mietverhaeltnis.wohnung.bezeichnung} · ${m.mietverhaeltnis.mieter.map((x) => x.name).join(", ") || "Mietverhältnis"}`, href: `/mietverhaeltnisse/${m.mietverhaeltnis.id}` };
  if (m.schaden) return { text: m.schaden.titel, href: `/schaeden/${m.schaden.id}` };
  if (m.interessent) return { text: `${m.interessent.wohnung.bezeichnung} · ${m.interessent.personen.map(personName).join(", ") || "Interessent"}`, href: `/interessenten/${m.interessent.id}` };
  if (m.wohnung) return { text: `${m.wohnung.wohnobjekt.name} · ${m.wohnung.bezeichnung}`, href: einheitReiterHref(m.wohnung.id, "dokumente") };
  if (m.wohnobjekt) return { text: m.wohnobjekt.name, href: objektAbschnittHref(m.wohnobjekt.id, "dokumente") };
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
  person: nutzerName(m.gesendetVon ?? m.erstelltVon),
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
    include: { ...BEZUG, erstelltVon: PERSON, gesendetVon: PERSON, anhaenge: { orderBy: { reihenfolge: "asc" }, select: { id: true, name: true, groesse: true, mimeTyp: true, dokumentId: true, schadenFotoId: true, interessentSchreibenId: true, dokument: { select: { kategorie: true, abrechnung: { select: { id: true, jahr: true, art: true, status: true } } } } } } },
  });
  if (!m) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
  const bekannt = await bekannteAdressen(akteur, m);
  const dokumente = m.anhaenge.flatMap((a) => (a.dokumentId ? [a.dokumentId] : []));
  const schreiben = m.anhaenge.flatMap((a) => (a.interessentSchreibenId ? [a.interessentSchreibenId] : []));
  const vermerke = m.status === "ENTWURF" && NUR_MIT_ANHANG.includes(m.art) ? [await versandVermerke(akteur, dokumente), await schreibenVermerke(akteur, schreiben)] : [];
  const frueher = vermerke.flatMap((x) => [...x.values()].flat()).filter((v) => v.zustand !== "FEHLGESCHLAGEN");
  /** Nebenkostenabrechnung im Anhang: Ihren Status ändert der Versand nicht, die Seite verweist darauf. */
  const abrechnung = m.art === "SCHREIBEN" ? (m.anhaenge.map((a) => a.dokument?.abrechnung).find((a) => a?.art === "NEBENKOSTEN") ?? null) : null;
  /** Abrechnungen ohne Kosten im Anhang: „Jetzt senden“ fragt dann nach (Paket „wegweiser“). */
  const ohneKosten = m.status === "ENTWURF" ? await schreibenOhneKosten(dokumente) : [];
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
  const wahl = m.status === "ENTWURF" && rechte.schreiben && m.art !== "TEST" ? await ladeWegwahl(akteur, await ortDerMail(m)) : null;
  return { ...m, wahl, gewaehlt: wahl?.wege.find((w) => w.id === m.versandwegId) ?? null, rechte, zustand: mailZustand(m), bezug: bezugVon(m), rueckweg: rueckweg({ ...m, abrechnung }), ohneKosten, person: nutzerName(m.gesendetVon ?? m.erstelltVon), abrechnung, bekannt, frueher: [...new Map(frueher.map((v) => [v.mailId, v])).values()] };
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
export const versandVermerke = (akteur: Akteur, dokumentIds: readonly string[]) => vermerkeZu(akteur, "dokumentId", dokumentIds);

/** Dasselbe je Mietangebot bzw. Vertragsentwurf eines Interessenten (Paket „pdfversand“). */
export const schreibenVermerke = (akteur: Akteur, schreibenIds: readonly string[]) => vermerkeZu(akteur, "interessentSchreibenId", schreibenIds);

async function vermerkeZu(akteur: Akteur, quelle: "dokumentId" | "interessentSchreibenId", quellenIds: readonly string[]): Promise<Map<string, MailVermerk[]>> {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  const ergebnis = new Map<string, MailVermerk[]>();
  if (quellenIds.length === 0) return ergebnis;
  const ids = [...new Set(quellenIds)];
  const mails = await db.ausgehendeMail.findMany({
    where: await sichtbareMails(akteur, { status: { not: "ENTWURF" }, anhaenge: { some: { [quelle]: { in: ids } } } }),
    select: { id: true, status: true, an: true, abgelehnt: true, weg: true, wegBezeichnung: true, absender: true, versuchAm: true, gesendetAm: true, gesendetVon: PERSON, anhaenge: { where: { [quelle]: { in: ids } }, select: { dokumentId: true, interessentSchreibenId: true } } },
    orderBy: [{ versuchAm: "desc" }, { id: "asc" }],
  });
  for (const m of mails) {
    const v: MailVermerk = { mailId: m.id, zustand: mailZustand(m), am: formatiereZeitpunkt((m.gesendetAm ?? m.versuchAm)!), tag: ORTSTAG.format((m.gesendetAm ?? m.versuchAm)!), an: m.an.filter((a) => !m.abgelehnt.includes(a)), weg: m.weg, bezeichnung: m.wegBezeichnung, absender: m.absender, von: nutzerName(m.gesendetVon) };
    for (const a of m.anhaenge) ergebnis.set(a[quelle]!, [...(ergebnis.get(a[quelle]!) ?? []), v]);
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
export async function holeMailBereit(akteur: Akteur, bezug: Partial<MailBezug>) {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  if (!darfSchreiben(akteur)) return { schreibbar: false, grund: null, einrichten: null };
  const { grund, einrichten } = await ladeWegwahl(akteur, await ortDerMail({ ...OHNE_BEZUG, ...bezug }));
  return { schreibbar: true, grund, einrichten };
}
export type MailBereit = Awaited<ReturnType<typeof holeMailBereit>>;

export const MELDUNG_OHNE_ORT = "Das Dokument gehört noch zu keinem Objekt und keiner Einheit. Bitte es zuerst zuordnen („Bearbeiten“ › „Gehört zu“): Danach richtet sich, wer es senden darf und über welchen Versandweg.";

/** Kann die Person dieses Dokument per E-Mail senden (Paket „pdfversand“)? Für Knöpfe; null = kein Knopf (geschützt, ohne Recht, unbekannt). */
export async function holeDokumentMailBereit(akteur: Akteur, dokumentId: string): Promise<MailBereit | null> {
  verlangeWeb(akteur);
  verlangeLesen(akteur);
  if (!darfSchreiben(akteur)) return null;
  const d = await db.dokument.findFirst({ where: undBereich({ id: dokumentId, geschuetzt: false }, dokumentBedingung(await ladeSicht(akteur), "aendern")), select: DOKUMENT_ORT });
  if (!d) return null;
  const bezug = bezugDesDokuments(d);
  return bezug ? holeMailBereit(akteur, bezug) : { schreibbar: true, grund: MELDUNG_OHNE_ORT, einrichten: null };
}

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
