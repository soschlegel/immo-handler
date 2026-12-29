// Abonnements für Mitteilungen am Gerät: Prüfung und Speicherung an einer Stelle für Verwaltung (dienste/erinnerungen-geraete.ts)
// und Mieter (dienste/mieterportal-mitteilungen.ts). Wer das darf, prüfen die Dienste.
//
// - Endpunkt: eine Adresse aus dem Browser, also fremde Eingabe. Angenommen wird nur https an einem Push-Dienst der festen Liste
//   (`pushHost`, src/server/push/dienste.ts); eigene Server, IP-Adressen und interne Namen scheitern hier und beim Versand noch einmal.
// - `fuerMieter` trennt die Bereiche: Ein Abo gehört entweder zur Verwaltung oder zum Mieterbereich und bekommt nur dessen Anlässe.
// - Derselbe Browser (gleicher Endpunkt) hat nur ein Abo; es gehört danach der Person und dem Bereich, die ihn zuletzt angemeldet haben.

import { z } from "zod";
import type { GeraetAnzeige } from "@/lib/erinnerungen/geraet";
import { pushDienstName, pushHost } from "@/server/push/dienste";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { pruefe } from "@/server/dienste/gemeinsam";
import { leseMieterImageAngaben } from "@/server/mieter-image-angaben";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { endpunktHash, verschluesseleAbo, versiegeleAbo, type AboDaten } from "./push-stand";

export const MELDUNG_DIENST_UNBEKANNT =
  "Dieser Browser nutzt einen Push-Dienst, den die App nicht kennt. Mitteilungen gehen mit Chrome, Edge, Firefox und Safari (auf dem iPhone als installierte App).";
const UNBEKANNT = "Dieses Gerät gibt es nicht.";

const b64u = (laenge: number, feld: string) =>
  z.string({ error: `${feld} fehlt.` }).refine((s) => /^[A-Za-z0-9_-]+={0,2}$/.test(s) && Buffer.from(s, "base64url").length === laenge, `${feld} ist ungültig.`);
const aboEingabe = z.object({
  endpoint: z.string({ error: "Endpunkt fehlt." }).max(2000, "Endpunkt zu lang."),
  keys: z.object({ p256dh: b64u(65, "Schlüssel"), auth: b64u(16, "Geheimnis") }),
  geraet: z.string().trim().max(80).optional(),
});

export type GeprueftesAbo = z.infer<typeof aboEingabe> & { host: string };

/** Abonnement aus `PushManager.subscribe` prüfen (Form, Schlüssellängen, zugelassener Push-Dienst). */
export function pruefeAbo(eingabe: unknown): GeprueftesAbo {
  const a = pruefe(aboEingabe, eingabe);
  const host = pushHost(a.endpoint);
  if (!host) throw new EingabeFehler({ endpoint: MELDUNG_DIENST_UNBEKANNT }, MELDUNG_DIENST_UNBEKANNT);
  return { ...a, host };
}

/** Änderungen an den Abos einer Person nacheinander (Höchstzahl, Sperren des Zugangs). */
export async function sperreAbos(tx: Tx, nutzerId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`push-abo:${nutzerId}`}))`;
}

/** Im Eingang der Mieter mit dem öffentlichen Schlüssel der Verwaltung versiegelt, sonst mit dem eigenen Schlüssel. */
async function verpackeAbo(tx: Tx, a: AboDaten): Promise<string> {
  if (!istEingangFuerMieter()) return verschluesseleAbo(a);
  const schluessel = (await leseMieterImageAngaben(tx))?.aboSchluessel;
  if (!schluessel) throw new RegelFehler("Mitteilungen lassen sich gerade nicht einschalten. Bitte später erneut versuchen.");
  return versiegeleAbo(a, schluessel);
}

/** Speichert ein geprüftes Abo der eigenen Person; vorher `sperreAbos`. */
export async function speichereAboInTx(tx: Tx, akteur: Akteur, a: GeprueftesAbo, o: { fuerMieter: boolean; max: number }): Promise<{ id: string }> {
  const nutzerId = akteur.nutzer.id;
  const hash = endpunktHash(a.endpoint);
  const vorhanden = await tx.pushAbo.findUnique({ where: { endpunktHash: hash }, select: { id: true, nutzerId: true, fuerMieter: true } });
  const schonGezaehlt = vorhanden?.nutzerId === nutzerId && vorhanden.fuerMieter === o.fuerMieter;
  if (!schonGezaehlt && (await tx.pushAbo.count({ where: { nutzerId, fuerMieter: o.fuerMieter } })) >= o.max) {
    throw new RegelFehler(`Höchstens ${o.max} Geräte je Person. Bitte zuerst ein altes Gerät entfernen.`);
  }
  const daten = {
    nutzerId,
    fuerMieter: o.fuerMieter,
    abo: await verpackeAbo(tx, { endpoint: a.endpoint, p256dh: a.keys.p256dh, auth: a.keys.auth }),
    host: a.host,
    geraet: a.geraet || "Unbekanntes Gerät",
  };
  const zeile = vorhanden
    ? await tx.pushAbo.update({ where: { id: vorhanden.id }, data: { ...daten, erstelltAm: new Date(), zuletztAm: null }, select: { id: true } })
    : await tx.pushAbo.create({ data: { endpunktHash: hash, ...daten }, select: { id: true } });
  await auditEintrag(tx, akteur, "anlegen", "PushAbo", zeile.id, { dienst: pushDienstName(a.host), geraet: daten.geraet });
  return zeile;
}

/** Entfernt ein eigenes Gerät dieses Bereichs; fremde Ids → 404. */
export async function entferneAbo(akteur: Akteur, id: string, fuerMieter: boolean): Promise<void> {
  await db.$transaction(async (tx) => {
    const { count } = await tx.pushAbo.deleteMany({ where: { id, nutzerId: akteur.nutzer.id, fuerMieter } });
    if (count === 0) throw new NichtGefundenFehler(UNBEKANNT);
    await auditEintrag(tx, akteur, "loeschen", "PushAbo", id);
  });
}

/** Eigene Geräte eines Bereichs, ohne Endpunkt und Schlüssel. */
export async function eigeneGeraete(nutzerId: string, fuerMieter: boolean): Promise<GeraetAnzeige[]> {
  const geraete = await db.pushAbo.findMany({
    where: { nutzerId, fuerMieter },
    select: { id: true, geraet: true, host: true, endpunktHash: true, erstelltAm: true, zuletztAm: true },
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
  });
  return geraete.map((g) => ({ id: g.id, name: g.geraet, dienst: pushDienstName(g.host), kennung: g.endpunktHash.slice(0, 16), erstelltAm: g.erstelltAm.toISOString(), zuletztAm: g.zuletztAm?.toISOString() ?? null }));
}

/**
 * Löscht alle Abos eines Mieter-Kontos (Zugang gesperrt, Passwort neu gesetzt): Wie die Sitzungen enden sie auf allen Geräten.
 * Nach dem Ändern des Zugangs aufrufen; `sperreAbos` sorgt dafür, dass kein gleichzeitiges Einschalten durchrutscht.
 */
export async function loescheMieterAbosInTx(tx: Tx, nutzerId: string): Promise<number> {
  await sperreAbos(tx, nutzerId);
  return (await tx.pushAbo.deleteMany({ where: { nutzerId, fuerMieter: true } })).count;
}
