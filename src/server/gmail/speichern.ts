// Speichert eine ausgewertete Nachricht als E-Mail samt Anhängen (als Dokumente). Dubletten über gmailId.
// Eingebettete Bilder (Signaturen, Logos) werden nach bilder.ts nicht abgelegt; ein Anhang, dessen Inhalt
// (SHA-256) am selben Ort schon als Dokument liegt, wird kein zweites Dokument. Beides steht als Vermerk an der
// E-Mail (Feld uebersprungeneAnhaenge), mit Verweis auf das vorhandene Dokument.

import type { Prisma } from "@/generated/prisma/client";
import { ortVon, type Ort } from "@/lib/dokument-ort";
import { vermerkeAlsJson, type AnhangVermerk } from "@/lib/email-vermerke";
import { db, type Tx } from "@/server/db";
import { legeEmailAnhangAb, raeumeDateiAuf } from "@/server/dienste/dokumente";
import { MAX_GROESSE, sha256 } from "@/server/speicher";
import { pruefeBild, type EinbettungsMerkmal } from "./bilder";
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

/** Lädt die Inhalte der Anhänge (außer zu großen); Fehler beim Laden werfen weiter (Lauf wird wiederholt). */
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
    const inhalt = a.daten ?? (a.attachmentId ? await lade(a.attachmentId) : null);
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

const ORT_FELDER = { id: true, titel: true, emailId: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true, abrechnungId: true } as const;

type Vorhanden = { art: "gleicherOrt" | "eingebettetWiederkehrend" | "anderswo"; id: string; titel: string } | null;

/**
 * Gibt es den Inhalt schon als Dokument? Am selben Ort (auch: beide nur an einer E-Mail) → Verweis statt neuem
 * Dokument. Ein eingebettetes Bild, das schon aus einer anderen E-Mail stammt (wiederkehrende Signatur, in
 * Antworten zitierte Bilder), wird nirgends ein zweites Mal abgelegt. Sonst: neues Dokument mit Hinweis.
 */
async function suchVorhandenes(tx: Tx, hash: string, ort: Ort | null, einbettung: EinbettungsMerkmal | null): Promise<Vorhanden> {
  const docs = await tx.dokument.findMany({ where: { sha256: hash }, select: ORT_FELDER, orderBy: { erstelltAm: "asc" }, take: 50 });
  if (docs.length === 0) return null;
  const gleich = docs.find((d) => gleicherOrt(ortVon(d), ort));
  if (gleich) return { art: "gleicherOrt", id: gleich.id, titel: gleich.titel };
  const ausMail = einbettung ? docs.find((d) => d.emailId) : undefined;
  if (ausMail) return { art: "eingebettetWiederkehrend", id: ausMail.id, titel: ausMail.titel };
  return { art: "anderswo", id: docs[0].id, titel: docs[0].titel };
}

export async function speichereNachricht(
  n: AusgewerteteNachricht,
  zuordnung: Zuordnung,
  lade: (attachmentId: string) => Promise<Buffer>,
  /** Nutzer der abrufenden Verbindung (Paket „zugang“: eigene, nicht zugeordnete Post) */
  abgerufenVonId: string | null = null,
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
          const vorhanden = await suchVorhandenes(tx, sha256(a.inhalt), ort, a.einbettung);
          if (vorhanden && vorhanden.art !== "anderswo") {
            const grund =
              vorhanden.art === "gleicherOrt"
                ? `schon vorhanden als „${vorhanden.titel}“`
                : `gleiches Bild schon vorhanden als „${vorhanden.titel}“ (z. B. Signatur oder zitiertes Bild)`;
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
            vermerke.push({ name: a.name, grund: `Inhalt auch an anderem Ort vorhanden („${vorhanden.titel}“)`, art: "auch-anderswo", dokumentId: vorhanden.id });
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
