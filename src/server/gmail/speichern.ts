// Speichert eine ausgewertete Nachricht als E-Mail samt Anhängen (als Dokumente). Dubletten über gmailId.

import type { Prisma } from "@/generated/prisma/client";
import { ortVon } from "@/lib/dokument-ort";
import { db } from "@/server/db";
import { legeEmailAnhangAb, raeumeDateiAuf } from "@/server/dienste/dokumente";
import { MAX_GROESSE } from "@/server/speicher";
import type { AnhangInfo, AusgewerteteNachricht } from "./nachricht";
import type { Zuordnung } from "./zuordnung";

export interface UebersprungenerAnhang {
  name: string;
  grund: string;
}

export interface Gespeichert {
  neu: boolean;
  emailId: string | null;
  uebersprungen: UebersprungenerAnhang[];
}

const GRUND_GROESSE = "größer als 25 MB";

/** Lädt die Inhalte der Anhänge (außer zu großen); Fehler beim Laden werfen weiter (Lauf wird wiederholt). */
async function ladeAnhaenge(
  anhaenge: AnhangInfo[],
  lade: (attachmentId: string) => Promise<Buffer>,
): Promise<{ geladen: { name: string; inhalt: Buffer }[]; uebersprungen: UebersprungenerAnhang[] }> {
  const geladen: { name: string; inhalt: Buffer }[] = [];
  const uebersprungen: UebersprungenerAnhang[] = [];
  for (const a of anhaenge) {
    if (a.groesse > MAX_GROESSE) {
      uebersprungen.push({ name: a.dateiname, grund: GRUND_GROESSE });
      continue;
    }
    const inhalt = a.daten ?? (a.attachmentId ? await lade(a.attachmentId) : null);
    if (!inhalt || inhalt.length === 0) {
      uebersprungen.push({ name: a.dateiname, grund: "leer" });
      continue;
    }
    if (inhalt.length > MAX_GROESSE) {
      uebersprungen.push({ name: a.dateiname, grund: GRUND_GROESSE });
      continue;
    }
    geladen.push({ name: a.dateiname, inhalt });
  }
  return { geladen, uebersprungen };
}

export async function speichereNachricht(
  n: AusgewerteteNachricht,
  zuordnung: Zuordnung,
  lade: (attachmentId: string) => Promise<Buffer>,
): Promise<Gespeichert> {
  if (await db.email.findUnique({ where: { gmailId: n.gmailId }, select: { id: true } })) {
    return { neu: false, emailId: null, uebersprungen: [] };
  }
  const { geladen, uebersprungen } = await ladeAnhaenge(n.anhaenge, lade);
  const ort = ortVon(zuordnung);
  const hashes: string[] = [];
  try {
    return await db.$transaction(
      async (tx) => {
        // Gleichzeitige Läufe (zweite Verbindung) speichern dieselbe Nachricht nicht doppelt.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`gmail:${n.gmailId}`}))`;
        if (await tx.email.findUnique({ where: { gmailId: n.gmailId }, select: { id: true } })) {
          return { neu: false, emailId: null, uebersprungen: [] };
        }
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
          },
          select: { id: true },
        });
        const alle = [...uebersprungen];
        for (const a of geladen) {
          const r = await legeEmailAnhangAb(tx, {
            emailId: email.id,
            ort,
            datei: { name: a.name, inhalt: a.inhalt },
            datum: n.datum,
          });
          if (r.ok) hashes.push(r.hash);
          else alle.push({ name: a.name, grund: r.grund });
        }
        if (alle.length > 0) {
          await tx.email.update({
            where: { id: email.id },
            data: { uebersprungeneAnhaenge: alle as unknown as Prisma.InputJsonValue },
          });
        }
        return { neu: true, emailId: email.id, uebersprungen: alle };
      },
      { timeout: 60_000 },
    );
  } catch (fehler) {
    for (const h of hashes) await raeumeDateiAuf(h).catch(() => {});
    throw fehler;
  }
}
