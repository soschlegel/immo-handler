// Mitteilungen am Gerät (Paket „erinnerungen“): eigene Geräte anmelden, auflisten, entfernen, Probemitteilung, und
// der Schalter für die ganze Installation (nur ADMIN). Alles Schreibende nur über die Web-Sitzung; jede Person nur
// ihre eigenen Geräte (fremde Ids → 404). Mieter nie.
//
// Anmelden: Endpunkt nur bei einem zugelassenen Push-Dienst (`pushHost`, Liste in src/server/abruf/push.ts),
// Schlüssel in der Länge geprüft, höchstens 10 Geräte je Person; derselbe Browser (gleicher Endpunkt) ersetzt seinen
// Eintrag und gehört danach der angemeldeten Person. Probemitteilung: höchstens 5 je 10 Minuten und Person, gezählt
// im AuditLog unter Sperre (überlebt einen Neustart).

import { z } from "zod";
import { pushDienstName, pushHost } from "@/server/abruf/push";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { endpunktHash, pushErlaubt, sendeAnGeraete, speicherePushErlaubt, vapidSchluessel, verschluesseleAbo, type VersandErgebnis } from "@/server/erinnerungen/push";
import { MELDUNG_NUR_WEB } from "./erinnerungen";
import { pruefe } from "./gemeinsam";

export const MAX_GERAETE = 10;
export const PROBE_JE_10_MIN = 5;
const UNBEKANNT = "Dieses Gerät gibt es nicht.";
export const MELDUNG_DIENST_UNBEKANNT =
  "Dieser Browser nutzt einen Push-Dienst, den die App nicht kennt. Mitteilungen gehen mit Chrome, Edge, Firefox und Safari (auf dem iPhone als installierte App).";
export const MELDUNG_AUS = "Mitteilungen am Gerät sind für diese Installation ausgeschaltet (Einstellungen › Erinnerungen, nur Administratoren).";

function verlangeEigeneSitzung(akteur: Akteur): void {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
}

export interface GeraetAnzeige {
  id: string;
  name: string;
  dienst: string;
  /** Anfang des SHA-256 des Endpunkts: der Browser erkennt daran „dieses Gerät“ (der Endpunkt selbst bleibt verborgen) */
  kennung: string;
  erstelltAm: string;
  zuletztAm: string | null;
}

/** Zustand für die Einstellungen: Schalter der Installation, öffentlicher Schlüssel (nur wenn erlaubt), eigene Geräte. */
export async function holeMitteilungsZustand(akteur: Akteur): Promise<{ erlaubt: boolean; schluessel: string | null; geraete: GeraetAnzeige[] }> {
  verlangeLesen(akteur);
  const [erlaubt, geraete] = await Promise.all([
    pushErlaubt(),
    db.pushAbo.findMany({ where: { nutzerId: akteur.nutzer.id }, select: { id: true, geraet: true, host: true, endpunktHash: true, erstelltAm: true, zuletztAm: true }, orderBy: [{ erstelltAm: "asc" }, { id: "asc" }] }),
  ]);
  return {
    erlaubt,
    schluessel: erlaubt ? (await vapidSchluessel()).oeffentlich : null,
    geraete: geraete.map((g) => ({ id: g.id, name: g.geraet, dienst: pushDienstName(g.host), kennung: g.endpunktHash.slice(0, 16), erstelltAm: g.erstelltAm.toISOString(), zuletztAm: g.zuletztAm?.toISOString() ?? null })),
  };
}

const b64u = (laenge: number, feld: string) =>
  z.string({ error: `${feld} fehlt.` }).refine((s) => /^[A-Za-z0-9_-]+={0,2}$/.test(s) && Buffer.from(s, "base64url").length === laenge, `${feld} ist ungültig.`);
const aboEingabe = z.object({
  endpoint: z.string({ error: "Endpunkt fehlt." }).max(2000, "Endpunkt zu lang."),
  keys: z.object({ p256dh: b64u(65, "Schlüssel"), auth: b64u(16, "Geheimnis") }),
  geraet: z.string().trim().max(80).optional(),
});

/** Gerät der eigenen Person anmelden (Abonnement aus `PushManager.subscribe`). */
export async function meldeGeraetAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeEigeneSitzung(akteur);
  if (!(await pushErlaubt())) throw new RegelFehler(MELDUNG_AUS);
  const a = pruefe(aboEingabe, eingabe);
  const host = pushHost(a.endpoint);
  if (!host) throw new EingabeFehler({ endpoint: MELDUNG_DIENST_UNBEKANNT }, MELDUNG_DIENST_UNBEKANNT);
  const hash = endpunktHash(a.endpoint);
  const nutzerId = akteur.nutzer.id;
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`push-abo:${nutzerId}`}))`;
    const vorhanden = await tx.pushAbo.findUnique({ where: { endpunktHash: hash }, select: { id: true, nutzerId: true } });
    if (!vorhanden && (await tx.pushAbo.count({ where: { nutzerId } })) >= MAX_GERAETE) {
      throw new RegelFehler(`Höchstens ${MAX_GERAETE} Geräte je Person. Bitte zuerst ein altes Gerät entfernen.`);
    }
    const daten = { nutzerId, abo: verschluesseleAbo({ endpoint: a.endpoint, p256dh: a.keys.p256dh, auth: a.keys.auth }), host, geraet: a.geraet || "Unbekanntes Gerät" };
    const zeile = vorhanden
      ? await tx.pushAbo.update({ where: { id: vorhanden.id }, data: { ...daten, erstelltAm: new Date(), zuletztAm: null }, select: { id: true } })
      : await tx.pushAbo.create({ data: { endpunktHash: hash, ...daten }, select: { id: true } });
    await auditEintrag(tx, akteur, "anlegen", "PushAbo", zeile.id, { dienst: pushDienstName(host), geraet: daten.geraet });
    return zeile;
  });
}

export async function entferneGeraet(akteur: Akteur, id: string): Promise<void> {
  verlangeEigeneSitzung(akteur);
  await db.$transaction(async (tx) => {
    const { count } = await tx.pushAbo.deleteMany({ where: { id, nutzerId: akteur.nutzer.id } });
    if (count === 0) throw new NichtGefundenFehler(UNBEKANNT);
    await auditEintrag(tx, akteur, "loeschen", "PushAbo", id);
  });
}

/** Probemitteilung an alle eigenen Geräte (neutraler Text). */
export async function sendeProbemitteilung(akteur: Akteur): Promise<VersandErgebnis> {
  verlangeEigeneSitzung(akteur);
  if (!(await pushErlaubt())) throw new RegelFehler(MELDUNG_AUS);
  const nutzerId = akteur.nutzer.id;
  if ((await db.pushAbo.count({ where: { nutzerId } })) === 0) throw new RegelFehler("Auf keinem Gerät sind Mitteilungen eingeschaltet.");
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`push-probe:${nutzerId}`}))`;
    const n = await tx.auditLog.count({ where: { nutzerId, aktion: "probemitteilung", zeitpunkt: { gt: new Date(Date.now() - 10 * 60 * 1000) } } });
    if (n >= PROBE_JE_10_MIN) throw new ZuVieleAnfragenFehler(600, "Eben wurden schon mehrere Probemitteilungen gesendet. Bitte in zehn Minuten erneut versuchen.");
    await auditEintrag(tx, akteur, "probemitteilung", "PushAbo", nutzerId);
  });
  return sendeAnGeraete(nutzerId, { titel: "Immobilienverwaltung", text: "Probemitteilung: Mitteilungen auf diesem Gerät funktionieren.", ziel: "/einstellungen/erinnerungen" });
}

/** Mitteilungen am Gerät für die ganze Installation ein- oder ausschalten (nur ADMIN über die Web-Sitzung). */
export async function setzeMitteilungenErlaubt(akteur: Akteur, erlaubt: boolean): Promise<void> {
  verlangeVerwalten(akteur);
  await db.$transaction(async (tx) => {
    await speicherePushErlaubt(tx, erlaubt);
    await auditEintrag(tx, akteur, "aendern", "Einstellung", "erinnerungen", { mitteilungenAmGeraet: erlaubt });
  });
}
