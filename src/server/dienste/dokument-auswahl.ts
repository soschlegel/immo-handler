// Dokumentauswahl (Paket „dokumente2“, Baustein `src/components/ui/dokumentauswahl.tsx`): Einträge für die Dialoge, in denen
// man ein vorhandenes Dokument wählt. Die Seite lädt die ersten `DOKUMENTE_JE_SEITE`; gibt es mehr, sucht und blättert der
// Baustein über `sucheAuswahlDokumente`. Rechte und Bedingungen je Quelle sind dieselben wie beim Dialog – nie mehr.

import type { Prisma } from "@/generated/prisma/client";
import { ortGibtEsNicht } from "@/lib/dokument-ort";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { DOKUMENTE_JE_SEITE } from "@/lib/dokumente/auswahl";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/dokumente/kategorien";
import { suchtext } from "@/lib/dokumente/suchtext";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, ladeSicht, undBereich, verlangeOrt, type OrtRecht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { kuendigungsDokumentWahl, mailDokumentWahl, MIT_ORT, schadenDokumentWahl, unterlagenDokumentWahl, vertragsDokumentWahl } from "@/server/dokumente/auswahl-bedingungen";
import { MAIL_UNBEKANNT, verlangeMail } from "@/server/mail/recht";
import { EINTRAG_AUSWAHL, NEUESTE_ZUERST, zuEintraegen } from "@/server/dokumente/eintrag";
import { KATEGORIEN } from "./dokument-schemata";
import { belegBedingung, finanzOrtFelder, finanzOrtVon, leseFinanzOrt } from "./finanz-ort";
import { leseVorgang, OHNE_VORGANG } from "@/lib/vorgang/vorgang";
import { anPassendemOrt, ladeVorgang } from "@/server/vorgang/laden";
import { MELDUNG_VORGANG_UNBEKANNT } from "@/server/vorgang/zuordnen";
import { UNBEKANNT_SCHADEN } from "./schaeden";

const MV_UNBEKANNT = ortGibtEsNicht("mietverhaeltnis");

interface Vorgabe {
  where: Prisma.DokumentWhereInput;
  /** Recht, mit dem das Dokument im Bereich liegen muss; null: das Recht am Ort des Dialogs genügt (wie in dessen Dienst) */
  recht: OrtRecht | null;
  /** kommt auf der ersten Seite mit, auch wenn es älter ist als die neuesten Dokumente (z. B. der Mietvertrag von 2012) */
  vorrang: Prisma.DokumentWhereInput | null;
}

const enthaelt = (text: string) => ({ contains: text.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const });

/** Kategorien, deren Bezeichnung das Wort enthält („rechnung“ → RECHNUNG, ABRECHNUNG). */
const kategorienMit = (wort: string) => KATEGORIEN.filter((k) => suchtext(KATEGORIE_BEZEICHNUNG[k]).includes(suchtext(wort)));

async function ladeMv(akteur: Akteur, id: string, recht: OrtRecht) {
  await verlangeOrt(akteur, { mietverhaeltnisId: id }, recht, MV_UNBEKANNT);
  const mv = await db.mietverhaeltnis.findUnique({ where: { id }, select: { id: true, wohnungId: true } });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  return mv;
}

/** Quelle „art:id“ aus dem Baustein: „vertrag:<mv>“, „kuendigung:<mv>“, „schaden:<id>“, „unterlage:<objekt>“, „protokoll:<mv>“, „mail:<ausgehende E-Mail>“, „vorgang:<art>:<id>“, „beleg:<ort>“ oder „beleg:“. */
async function vorgabeAus(akteur: Akteur, quelle: string): Promise<Vorgabe> {
  const trenner = quelle.indexOf(":");
  const art = quelle.slice(0, trenner);
  const id = quelle.slice(trenner + 1);
  // Paket „vorgang“: „vorgang:<art>:<id>“ – was am selben Haus liegt und noch zu keinem Vorgang gehört
  if (art === "vorgang") {
    verlangeSchreiben(akteur);
    const v = leseVorgang(id);
    const x = v && (await ladeVorgang(db, await ladeSicht(akteur), v, "aendern"));
    if (!x) throw new NichtGefundenFehler(MELDUNG_VORGANG_UNBEKANNT);
    return { where: { AND: [OHNE_VORGANG, { kuendigungen: { none: { id: x.id } }, kuendigungsBestaetigungen: { none: { id: x.id } } }, anPassendemOrt(x.lage)] }, recht: "aendern", vorrang: null };
  }
  if (art !== "beleg" && !/^[A-Za-z0-9_-]{1,50}$/.test(id)) throw new EingabeFehler({ quelle: "Unbekannte Auswahl." });
  verlangeSchreiben(akteur);
  switch (art) {
    case "vertrag":
      return { where: vertragsDokumentWahl(await ladeMv(akteur, id, "aendern")), recht: null, vorrang: { OR: [{ kategorie: "MIETVERTRAG" }, { titel: enthaelt("vertrag") }] } };
    case "kuendigung":
      return { where: kuendigungsDokumentWahl(await ladeMv(akteur, id, "aendern")), recht: null, vorrang: { titel: enthaelt("kündigung") } };
    case "schaden": {
      const s = await db.schaden.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true, wohnung: { select: { wohnobjektId: true } } } });
      if (!s) throw new NichtGefundenFehler(UNBEKANNT_SCHADEN);
      await verlangeOrt(akteur, finanzOrtFelder(finanzOrtVon(s)), "aendern", UNBEKANNT_SCHADEN);
      return { where: schadenDokumentWahl({ wohnobjektId: s.wohnobjektId ?? s.wohnung!.wohnobjektId, wohnungId: s.wohnungId }), recht: "aendern", vorrang: { kategorie: "RECHNUNG" } };
    }
    case "unterlage":
      await verlangeOrt(akteur, { wohnobjektId: id }, "aendern", ortGibtEsNicht("wohnobjekt"));
      return { where: unterlagenDokumentWahl(id), recht: "lesen", vorrang: null };
    case "protokoll":
      return { where: { mietverhaeltnisId: (await ladeMv(akteur, id, "aendern")).id }, recht: "lesen", vorrang: { kategorie: "PROTOKOLL" } };
    case "mail": {
      await verlangeMail(akteur, id, "aendern");
      const m = await db.ausgehendeMail.findUnique({ where: { id }, select: { art: true, mietverhaeltnisId: true, wohnungId: true, wohnobjektId: true } });
      const where = m && mailDokumentWahl(m);
      if (!where) throw new NichtGefundenFehler(MAIL_UNBEKANNT);
      // Weitere Dokumente zu einem Dokument: das eigene Haus kommt auf der ersten Seite mit.
      const w = m.wohnungId ? { id: m.wohnungId } : m.wohnobjektId ? { wohnobjektId: m.wohnobjektId } : null;
      return { where, recht: "lesen", vorrang: w && { OR: [{ wohnung: w }, { mietverhaeltnis: { wohnung: w } }, { abrechnung: { wohnung: w } }, ...(m.wohnobjektId ? [{ wohnobjektId: m.wohnobjektId }] : [])] } };
    }
    case "beleg":
      return { where: id ? belegBedingung(leseFinanzOrt({ ort: id })) : MIT_ORT, recht: "lesen", vorrang: { kategorie: { in: ["RECHNUNG", "KAUFVERTRAG"] } } };
    default:
      throw new EingabeFehler({ quelle: "Unbekannte Auswahl." });
  }
}

/**
 * Paket „nacharbeit8“: ein gespeichertes Dokument, das im Dialog nicht (mehr) zur Wahl steht, für den Hinweis am Feld (Titel und
 * Ort). Nur im Bereich der Person, sonst null – der Hinweis nennt dann weder Titel noch Ort.
 */
export async function holeVerknuepftesDokument(akteur: Akteur, id: string): Promise<DokumentEintrag | null> {
  verlangeLesen(akteur);
  const d = await db.dokument.findFirst({ where: undBereich({ id }, dokumentBedingung(await ladeSicht(akteur))), select: EINTRAG_AUSWAHL });
  return d ? (await zuEintraegen(db, [d]))[0] : null;
}

/** Erste Seite für einen Dialog: die neuesten Dokumente, bei mehr als einer Seite dazu die vorrangigen. */
export async function ladeAuswahlDokumente(akteur: Akteur, quelle: string): Promise<DokumentEintrag[]> {
  return (await sucheAuswahlDokumente(akteur, quelle)).eintraege;
}

/**
 * Eine Seite der Auswahl, neueste zuerst. `suche`: jedes Wort in Titel, Dateiname, Kategorie, Einheit oder Jahr. `id`: nur dieses
 * Dokument (der gewählte Eintrag, wenn ihn die erste Seite nicht nennt). `naechste` = Beginn der nächsten Seite oder null.
 */
export async function sucheAuswahlDokumente(
  akteur: Akteur,
  quelle: string,
  o: { suche?: string; ab?: number; id?: string } = {},
): Promise<{ eintraege: DokumentEintrag[]; naechste: number | null }> {
  verlangeLesen(akteur);
  const v = await vorgabeAus(akteur, quelle);
  const bereich = v.recht ? dokumentBedingung(await ladeSicht(akteur), v.recht) : undefined;
  const worte = (o.suche ?? "").slice(0, 200).split(/[\s_]+/).filter(Boolean).slice(0, 10);
  const where = undBereich(
    {
      AND: [
        v.where,
        // Selbstauskunft und Nachweise eines Mieters gehören zu keinem anderen Vorgang (Paket „interessenten“)
        { geschuetzt: false },
        ...(o.id ? [{ id: o.id }] : []),
        ...worte.map((w): Prisma.DokumentWhereInput => {
          const jahr = /^(19|20)\d\d$/.test(w) ? Number(w) : null;
          return {
            OR: [
              { titel: enthaelt(w) },
              { dateiname: enthaelt(w) },
              ...[enthaelt(w)].flatMap((bezeichnung) => [{ wohnung: { bezeichnung } }, { mietverhaeltnis: { wohnung: { bezeichnung } } }, { abrechnung: { wohnung: { bezeichnung } } }]),
              ...(jahr ? [{ datum: { gte: new Date(Date.UTC(jahr, 0, 1)), lt: new Date(Date.UTC(jahr + 1, 0, 1)) } }, { abrechnung: { jahr } }] : []),
              ...kategorienMit(w).map((kategorie) => ({ kategorie })),
            ],
          };
        }),
      ],
    },
    bereich,
  );
  const ab = Math.max(0, Math.floor(o.ab ?? 0));
  const zeilen = await db.dokument.findMany({ where, select: EINTRAG_AUSWAHL, orderBy: [...NEUESTE_ZUERST], skip: ab, take: DOKUMENTE_JE_SEITE + 1 });
  const mehr = zeilen.length > DOKUMENTE_JE_SEITE;
  if (mehr) zeilen.pop();
  if (mehr && ab === 0 && worte.length === 0 && v.vorrang) {
    zeilen.push(...(await db.dokument.findMany({ where: { AND: [where, v.vorrang, { id: { notIn: zeilen.map((d) => d.id) } }] }, select: EINTRAG_AUSWAHL, orderBy: [...NEUESTE_ZUERST], take: DOKUMENTE_JE_SEITE / 2 })));
  }
  return { eintraege: await zuEintraegen(db, zeilen), naechste: mehr ? ab + DOKUMENTE_JE_SEITE : null };
}
