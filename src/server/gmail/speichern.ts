// Speichert eine ausgewertete Nachricht als E-Mail samt Anhängen (als Dokumente). Dubletten über gmailId.
// Eingebettete Bilder (Signaturen, Logos) werden nach bilder.ts nicht abgelegt; ein Anhang, dessen Inhalt
// (SHA-256) am selben Ort schon als Dokument liegt, wird kein zweites Dokument. Beides steht als Vermerk an der
// E-Mail (Feld uebersprungeneAnhaenge), mit Verweis auf das vorhandene Dokument.

import type { Prisma } from "@/generated/prisma/client";
import { ortVon, type Ort } from "@/lib/dokument-ort";
import { VERMERK_TEXT, vermerkeAlsJson, type AnhangVermerk } from "@/lib/email-vermerke";
import { dokumentBedingung, undBereich, type Sicht } from "@/server/access/sicht";
import { ohneMetadaten } from "@/server/bild-metadaten";
import { db, type Tx } from "@/server/db";
import { legeEmailAnhangAb, raeumeDateiAuf } from "@/server/dienste/dokumente";
import { erkenneTyp, MAX_GROESSE, sha256 } from "@/server/speicher";
import { pruefeBild, type EinbettungsMerkmal } from "./bilder";
import { grundEinzelnerAblehnung } from "./http";
import type { AnhangInfo, AusgewerteteNachricht } from "./nachricht";
import type { Zuordnung } from "./zuordnung";

export interface UebersprungenerAnhang {
  name: string;
  grund: string;
}

export interface Gespeichert {
  neu: boolean;
  emailId: string | null;
  /** nicht abgelegt wegen Größe, Typ, leer (ohne eingebettete Bilder und Doppelte) */
  uebersprungen: UebersprungenerAnhang[];
  /** eingebettete Bilder, nicht abgelegt */
  bilder: number;
  /** schon vorhandene Inhalte, kein zweites Dokument */
  doppelt: number;
}

const GRUND_GROESSE = "größer als 25 MB";

interface Geladen {
  name: string;
  mimeTyp: string;
  inhalt: Buffer;
  einbettung: EinbettungsMerkmal | null;
}

/**
 * Lädt die Inhalte der Anhänge (außer zu großen). Lehnt Google nur diesen Anhang ab (404, zu groß, unbrauchbare
 * Antwort; Paket „pflege3“), bleibt er mit Vermerk an der E-Mail; alle anderen Fehler werfen weiter (Lauf wird
 * wiederholt).
 */
async function ladeAnhaenge(
  anhaenge: AnhangInfo[],
  lade: (attachmentId: string) => Promise<Buffer>,
): Promise<{ geladen: Geladen[]; vermerke: AnhangVermerk[] }> {
  const geladen: Geladen[] = [];
  const vermerke: AnhangVermerk[] = [];
  const fehler = (name: string, grund: string) => vermerke.push({ name, grund, art: "fehler", dokumentId: null });
  for (const a of anhaenge) {
    if (a.groesse > MAX_GROESSE) {
      fehler(a.dateiname, GRUND_GROESSE);
      continue;
    }
    let inhalt: Buffer | null;
    try {
      inhalt = a.daten ?? (a.attachmentId ? await lade(a.attachmentId) : null);
    } catch (f) {
      const grund = grundEinzelnerAblehnung(f);
      if (!grund) throw f;
      fehler(a.dateiname, `bei Gmail nicht lesbar (${grund})`);
      continue;
    }
    if (!inhalt || inhalt.length === 0) {
      fehler(a.dateiname, "leer");
      continue;
    }
    if (inhalt.length > MAX_GROESSE) {
      fehler(a.dateiname, GRUND_GROESSE);
      continue;
    }
    geladen.push({ name: a.dateiname, mimeTyp: a.mimeTyp, inhalt, einbettung: a.einbettung });
  }
  return { geladen, vermerke };
}

function gleicherOrt(a: Ort | null, b: Ort | null): boolean {
  return a === null ? b === null : b !== null && a.art === b.art && a.id === b.id;
}

const ORT_FELDER = { id: true, emailId: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true, abrechnungId: true } as const;

type Vorhanden = { art: "gleicherOrt" | "eingebettetWiederkehrend" | "anderswo"; id: string } | null;

/**
 * Gibt es den Inhalt schon als Dokument? Am selben Ort (auch: beide nur an einer E-Mail) → Verweis statt neuem
 * Dokument. Ein eingebettetes Bild, das schon aus einer anderen E-Mail stammt (wiederkehrende Signatur, in
 * Antworten zitierte Bilder), wird nirgends ein zweites Mal abgelegt. Sonst: neues Dokument mit Hinweis.
 * Verbindungen eingeschränkter Personen (Paket „sicher“) suchen nur in ihrem Bereich (ohne Ort: nur eigene Post),
 * sonst entstünde ein Verweis auf ein Dokument, das sie nicht sehen, statt eines eigenen Dokuments.
 */
async function suchVorhandenes(tx: Tx, hashes: string[], ort: Ort | null, einbettung: EinbettungsMerkmal | null, sicht: Sicht | null): Promise<Vorhanden> {
  const where = undBereich({ sha256: { in: hashes } }, sicht ? dokumentBedingung(sicht) : undefined);
  const docs = await tx.dokument.findMany({ where, select: ORT_FELDER, orderBy: { erstelltAm: "asc" }, take: 50 });
  if (docs.length === 0) return null;
  const gleich = docs.find((d) => gleicherOrt(ortVon(d), ort));
  if (gleich) return { art: "gleicherOrt", id: gleich.id };
  const ausMail = einbettung ? docs.find((d) => d.emailId) : undefined;
  if (ausMail) return { art: "eingebettetWiederkehrend", id: ausMail.id };
  return { art: "anderswo", id: docs[0].id };
}

export async function speichereNachricht(
  n: AusgewerteteNachricht,
  zuordnung: Zuordnung,
  lade: (attachmentId: string) => Promise<Buffer>,
  /** Nutzer der abrufenden Verbindung (Paket „zugang“: eigene, nicht zugeordnete Post) */
  abgerufenVonId: string | null = null,
  /** Sicht der abrufenden Person (eingeschränkt: Suche nach vorhandenem Inhalt nur im Bereich) */
  sicht: Sicht | null = null,
): Promise<Gespeichert> {
  const nichts: Gespeichert = { neu: false, emailId: null, uebersprungen: [], bilder: 0, doppelt: 0 };
  if (await db.email.findUnique({ where: { gmailId: n.gmailId }, select: { id: true } })) return nichts;
  const { geladen, vermerke: ladeVermerke } = await ladeAnhaenge(n.anhaenge, lade);
  const ort = ortVon(zuordnung);
  const hashes: string[] = [];
  try {
    return await db.$transaction(
      async (tx) => {
        // Gleichzeitige Läufe (zweite Verbindung) speichern dieselbe Nachricht nicht doppelt.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`gmail:${n.gmailId}`}))`;
        if (await tx.email.findUnique({ where: { gmailId: n.gmailId }, select: { id: true } })) return nichts;
        const email = await tx.email.create({
          data: {
            gmailId: n.gmailId,
            threadId: n.threadId,
            von: n.von,
            vonAdresse: n.vonAdresse,
            an: n.anText,
            cc: n.ccText,
            betreff: n.betreff,
            datum: n.datum,
            text: n.text,
            messageId: n.messageId,
            wohnobjektId: zuordnung.wohnobjektId,
            wohnungId: zuordnung.wohnungId,
            mietverhaeltnisId: zuordnung.mietverhaeltnisId,
            hausverwaltungId: zuordnung.hausverwaltungId,
            kontaktId: zuordnung.kontaktId,
            abgerufenVonId,
          },
          select: { id: true },
        });
        const vermerke = [...ladeVermerke];
        for (const a of geladen) {
          const bild = pruefeBild({ mimeTyp: a.mimeTyp, inhalt: a.inhalt, merkmal: a.einbettung });
          if (bild.ueberspringen) {
            vermerke.push({ name: a.name, grund: bild.grund, art: "eingebettet", dokumentId: null });
            continue;
          }
          // Auch innerhalb derselben Nachricht (zweimal angehängt): das eben angelegte Dokument zählt mit.
          // Bilder liegen ohne Metadaten ab (Paket „nacharbeit8“); ältere Dokumente tragen noch den Hash der Datei, wie sie kam.
          const bereinigt = ohneMetadaten(a.inhalt, erkenneTyp(a.inhalt) ?? "") ?? a.inhalt;
          const vorhanden = await suchVorhandenes(tx, [sha256(a.inhalt), sha256(bereinigt)], ort, a.einbettung, sicht);
          if (vorhanden && vorhanden.art !== "anderswo") {
            // Ohne Titel im Text: die Anzeige holt ihn aus dem Verweis, nur im Bereich des Lesers.
            const grund = vorhanden.art === "gleicherOrt" ? VERMERK_TEXT.vorhanden : VERMERK_TEXT.bildVorhanden;
            vermerke.push({ name: a.name, grund, art: "vorhanden", dokumentId: vorhanden.id });
            continue;
          }
          const r = await legeEmailAnhangAb(tx, { emailId: email.id, ort, datei: { name: a.name, inhalt: a.inhalt }, datum: n.datum });
          if (!r.ok) {
            vermerke.push({ name: a.name, grund: r.grund, art: "fehler", dokumentId: null });
            continue;
          }
          hashes.push(r.hash);
          if (vorhanden) {
            vermerke.push({ name: a.name, grund: VERMERK_TEXT.auchAnderswo, art: "auch-anderswo", dokumentId: vorhanden.id });
          }
        }
        if (vermerke.length > 0) {
          await tx.email.update({
            where: { id: email.id },
            data: { uebersprungeneAnhaenge: vermerkeAlsJson(vermerke) as unknown as Prisma.InputJsonValue },
          });
        }
        return {
          neu: true,
          emailId: email.id,
          uebersprungen: vermerke.filter((v) => v.art === "fehler").map((v) => ({ name: v.name, grund: v.grund })),
          bilder: vermerke.filter((v) => v.art === "eingebettet").length,
          doppelt: vermerke.filter((v) => v.art === "vorhanden").length,
        };
      },
      { timeout: 60_000 },
    );
  } catch (fehler) {
    for (const h of hashes) await raeumeDateiAuf(h).catch(() => {});
    throw fehler;
  }
}
