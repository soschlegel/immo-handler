// Mietangebot und Vertragsentwurf für einen Interessenten (Paket „neuvermietung“): was er bei einer öffentlichen Stelle vorlegt, bevor ein
// Vertrag besteht (Hintergrund in src/lib/schreiben/mietangebot.ts). Nur ab EDITOR in der Web-Oberfläche, ab Stand „will anmieten“.
//
// Ablage: eigene Tabelle `InteressentSchreiben`, kein Dokument. Beides nennt den Interessenten; als Dokument an der Einheit stünde sein Name in
// Suche, KI, Exporten und REST/MCP und überlebte sein Löschen. So verschwindet es mit ihm (interessenten-loeschen.ts). Beim Übernehmen als
// Mieter wird das letzte Mietangebot auf Wunsch ein Dokument am Mietverhältnis, der Rest verschwindet (interessenten-uebernahme.ts). Von selbst
// verschickt die App nichts; per E-Mail geht es nur über einen Entwurf hinaus (`entwirfInteressentMail`, Paket „pdfversand“).
//
// Nutzt pdfkit: nicht aus Dateien importieren, die der Worker lädt.

import { z } from "zod";
import type { InteressentSchreibenArt } from "@/generated/prisma/client";
import { datumZuEingabe, heute } from "@/lib/datum";
import { personName, phaseErlaubt } from "@/lib/interessenten/regeln";
import { leseBedingungen } from "@/lib/mietvertrag/bedingungen";
import { aufgeteilt, vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import { einheitText } from "@/lib/nutzung";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { verantwortliche, vermieterVollstaendig } from "@/server/interessenten/vermieter";
import { ladeAngebot } from "@/server/neuvermietung/angebot";
import { mietangebotPdf } from "@/server/pdf/mietangebot";
import { bereinigeDateiname, dateiVorhanden, legeDateiAb, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import type { EingesetzteUnterschrift, UnterschriftEinsetzer } from "@/server/unterschrift/einsetzer";
import { raeumeDateiAuf, sperreDatei } from "./dokument-ablage";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { MELDUNG_NEUVERMIETUNG_ZU, UNBEKANNT_INTERESSENT, verlangeInteressent } from "./interessenten";
import { MELDUNG_VERMIETER_FEHLT } from "./interessenten-links";
import { vertragsentwurfSchema } from "./interessenten-schemata";
import { MELDUNG_HAUSHALTSSTROM, vertragsentwurfPdf } from "./mietvertraege";
import { datumOpt } from "./schemata";

export const MELDUNG_ZU_FRUEH = "Mietangebot und Entwurf fürs Amt gibt es ab dem Stand „will anmieten“.";
export const MELDUNG_KEINE_MIETE = "Im Angebot der Neuvermietung fehlt die Kaltmiete. Bitte zuerst dort eintragen.";
const UNBEKANNT_SCHREIBEN = "Dieses Schreiben gibt es nicht.";
const angebotSchema = z.object({ gueltigBis: datumOpt() });

/** Alles Gemeinsame: Rechte, Stand, Angebot, Personen. */
async function ladeGrundlage(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const x = await db.interessent.findUnique({
    where: { id },
    select: {
      wohnungId: true,
      stand: true,
      erwachsene: true,
      kinder: true,
      neuvermietung: { select: { abgeschlossenAm: true, vertragsbedingungen: true } },
      personen: { select: { vorname: true, name: true, geburtsdatum: true, anschrift: true, email: true, telefon: true }, orderBy: { reihenfolge: "asc" } },
      wohnung: {
        select: {
          art: true,
          bezeichnung: true,
          zimmer: true,
          wohnflaecheQm: true,
          anschriftStrasse: true,
          anschriftZusatz: true,
          energieausweis: { select: { baujahr: true, energietraeger: true, liegtVor: true } },
          wohnobjekt: { select: { strasse: true, plz: true, ort: true, baujahr: true, energieausweis: { select: { baujahr: true, energietraeger: true, liegtVor: true } } } },
        },
      },
    },
  });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: x.wohnungId }, "aendern", UNBEKANNT_INTERESSENT);
  if (!phaseErlaubt("ANMIETUNG", x.stand)) throw new RegelFehler(MELDUNG_ZU_FRUEH);
  if (!x.neuvermietung || x.neuvermietung.abgeschlossenAm) throw new RegelFehler(MELDUNG_NEUVERMIETUNG_ZU);
  const { angebot } = await ladeAngebot(db, x.wohnungId);
  if (angebot.kaltmieteCent === null) throw new RegelFehler(MELDUNG_KEINE_MIETE);
  return { ...x, angebot: { ...angebot, kaltmieteCent: angebot.kaltmieteCent }, stromGeregelt: leseBedingungen(x.neuvermietung.vertragsbedingungen)?.strom.aktiv ?? false };
}

async function legeSchreibenAb(akteur: Akteur, interessentId: string, art: InteressentSchreibenArt, pdf: Buffer, dateiname: string, gueltigBis: Date | null, unterschrift?: EingesetzteUnterschrift, haushalt: { version: number; erwachsene: number | null; kinder: number | null } | null = null): Promise<{ id: string }> {
  const hash = sha256(pdf);
  try {
    return await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${interessentId} FOR UPDATE`;
      const x = await verlangeInteressent(tx, akteur, interessentId);
      if (!phaseErlaubt("ANMIETUNG", x.stand)) throw new RegelFehler(MELDUNG_ZU_FRUEH);
      if (haushalt) {
        if (x.version !== haushalt.version) throw new KonfliktFehler();
        await tx.interessent.update({ where: { id: interessentId }, data: { erwachsene: haushalt.erwachsene, kinder: haushalt.kinder, version: { increment: 1 } } });
        await auditEintrag(tx, akteur, "aendern", "Interessent", interessentId, { felder: ["erwachsene", "kinder"] });
      }
      await sperreDatei(tx, hash);
      await legeDateiAb(pdf);
      const s = await tx.interessentSchreiben.create({ data: { interessentId, art, dateiname: bereinigeDateiname(dateiname.replace(/[\\/:*?<>|]/g, "-")), groesse: pdf.length, sha256: hash, gueltigBis }, select: { id: true } });
      await auditEintrag(tx, akteur, "schreiben-erzeugen", "Interessent", interessentId, { art, schreibenId: s.id, ...unterschrift?.vermerk });
      await unterschrift?.halteFest(tx, { interessentSchreibenId: s.id });
      return s;
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
}

/** Erzeugt das „Mietangebot zur Vorlage“; `gueltigBis` ist freigestellt. */
export async function erzeugeMietangebot(akteur: Akteur, id: string, eingabe: unknown, einsetzer?: UnterschriftEinsetzer): Promise<{ id: string }> {
  const g = await ladeGrundlage(akteur, id);
  const { gueltigBis } = pruefe(angebotSchema, eingabe);
  const datum = heute();
  if (gueltigBis && gueltigBis.getTime() < datum.getTime()) throw new EingabeFehler({ gueltigBis: "Der Tag liegt in der Vergangenheit." });
  const v = await vermieterDerEinheit(db, g.wohnungId);
  if (!vermieterVollstaendig(v)) throw new RegelFehler(MELDUNG_VERMIETER_FEHLT);
  const w = g.wohnung;
  const stellplatz = w.art === "STELLPLATZ";
  const ausweise = [w.energieausweis, w.wohnobjekt.energieausweis].filter((e) => e?.liegtVor);
  const unterschrift = await einsetzer?.lade("MIETANGEBOT", v.vermieter);
  const pdf = await mietangebotPdf({
    vermieter: verantwortliche(v),
    mietsache: { art: einheitText(w.art), bezeichnung: w.bezeichnung, ...mietsacheAnschrift(w, w.wohnobjekt) },
    wohnflaecheQm: w.wohnflaecheQm?.toString() ?? null,
    zimmer: w.zimmer?.toString() ?? null,
    baujahr: stellplatz ? null : (ausweise.find((e) => e?.baujahr)?.baujahr ?? w.wohnobjekt.baujahr),
    energietraeger: stellplatz ? null : (ausweise.find((e) => e?.energietraeger)?.energietraeger ?? null),
    angebot: g.angebot,
    stromInNebenkosten: g.stromGeregelt,
    interessenten: g.personen.map(personName),
    erwachsene: g.erwachsene,
    kinder: g.kinder,
    datum,
    gueltigBis,
  }, { unterschrift: unterschrift?.bild });
  return legeSchreibenAb(akteur, id, "MIETANGEBOT", pdf, `Mietangebot ${w.bezeichnung} ${datumZuEingabe(datum)}.pdf`, gueltigBis, unterschrift);
}

/**
 * Erzeugt den Mietvertrag als gekennzeichneten Entwurf ohne Unterschriftsfelder; ein Mietverhältnis entsteht nicht. Grundlage sind Angebot und
 * Vertragsbedingungen der Neuvermietung. Steht Haushaltsstrom im Angebot und regeln die Bedingungen ihn nicht (Schalter aus Paket „hausstrom“), fehlt er
 * im Entwurf: Der Dialog weist darauf hin und schickt den gezeigten Betrag mit (`haushaltsstromCent`).
 *
 * „Personen bei Einzug“ (Paket „vertragrest“): Die Zahl hängt am Interessenten (Erwachsene und Kinder), nicht an den Vertragsbedingungen. Der Dialog
 * zeigt sie änderbar; was dort steht, wird am Interessenten gespeichert und geht so in Mietangebot, Übernahme und Mietvertrag mit.
 */
export async function erzeugeVertragsentwurf(akteur: Akteur, id: string, eingabe: unknown = {}): Promise<{ id: string }> {
  const g = await ladeGrundlage(akteur, id);
  const a = g.angebot;
  const { haushaltsstromCent, ...eingegeben } = pruefe(vertragsentwurfSchema, eingabe);
  const erwachsene = eingegeben.erwachsene === undefined ? g.erwachsene : eingegeben.erwachsene;
  const kinder = eingegeben.kinder === undefined ? g.kinder : eingegeben.kinder;
  const geaendert = erwachsene !== g.erwachsene || kinder !== g.kinder;
  const version = geaendert ? pruefeVersion((eingabe as Record<string, unknown> | null)?.baseVersion) : null;
  if (!g.stromGeregelt && a.haushaltsstromCent && haushaltsstromCent !== a.haushaltsstromCent) throw new RegelFehler(MELDUNG_HAUSHALTSSTROM);
  const pdf = await vertragsentwurfPdf(
    akteur,
    g.wohnungId,
    { beginn: a.freiAb, kaltmieteCent: a.kaltmieteCent, nebenkostenVorauszahlungCent: vorauszahlungCent(a), heizkostenCent: aufgeteilt(a) ? a.heizkostenCent : null, haushaltsstromCent: a.haushaltsstromCent, kautionCent: a.kautionCent, personen: erwachsene === null ? null : erwachsene + (kinder ?? 0) },
    g.personen.map((p) => ({ name: personName(p), geburtsdatum: datumZuEingabe(p.geburtsdatum), anschrift: p.anschrift ?? "", email: p.email, telefon: p.telefon })),
    g.neuvermietung?.vertragsbedingungen,
  );
  return legeSchreibenAb(akteur, id, "VERTRAGSENTWURF", pdf, `Mietvertrag Entwurf ${g.wohnung.bezeichnung} ${datumZuEingabe(heute())}.pdf`, null, undefined, version === null ? null : { version, erwachsene, kinder });
}

async function holeSchreiben(akteur: Akteur, interessentId: string, schreibenId: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const s = await db.interessentSchreiben.findFirst({ where: { id: schreibenId, interessentId }, select: { id: true, art: true, sha256: true, dateiname: true, interessent: { select: { wohnungId: true } } } });
  if (!s) throw new NichtGefundenFehler(UNBEKANNT_SCHREIBEN);
  await verlangeOrt(akteur, { wohnungId: s.interessent.wohnungId }, "aendern", UNBEKANNT_SCHREIBEN);
  return s;
}

/** Name und Typ eines Schreibens für die Dateiansicht (Paket „dateiansicht“): dieselbe Prüfung wie beim Abruf, aber ohne Inhalt und ohne Eintrag im AuditLog. */
export async function interessentSchreibenAngaben(akteur: Akteur, interessentId: string, schreibenId: string) {
  const s = await holeSchreiben(akteur, interessentId, schreibenId);
  if (!(await dateiVorhanden(s.sha256))) throw new NichtGefundenFehler(UNBEKANNT_SCHREIBEN);
  return { sha256: s.sha256, mimeTyp: "application/pdf", dateiname: s.dateiname, art: s.art };
}

/** PDF zum Ansehen oder Herunterladen; jeder Abruf steht im AuditLog. */
export async function ladeInteressentSchreiben(akteur: Akteur, interessentId: string, schreibenId: string) {
  const s = await interessentSchreibenAngaben(akteur, interessentId, schreibenId);
  await auditEintrag(db, akteur, "schreiben-ansehen", "Interessent", interessentId, { art: s.art });
  return { inhalt: await leseAbgelegteDatei(s.sha256), mimeTyp: s.mimeTyp, dateiname: s.dateiname };
}

export async function loescheInteressentSchreiben(akteur: Akteur, interessentId: string, schreibenId: string): Promise<void> {
  const s = await holeSchreiben(akteur, interessentId, schreibenId);
  await db.$transaction(async (tx) => {
    await tx.interessentSchreiben.delete({ where: { id: s.id } });
    await auditEintrag(tx, akteur, "schreiben-loeschen", "Interessent", interessentId, { art: s.art });
  });
  await raeumeDateiAuf(s.sha256);
}
