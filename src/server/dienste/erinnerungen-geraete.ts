// Mitteilungen am Gerät (Paket „erinnerungen“): eigene Geräte anmelden, auflisten, entfernen, Probemitteilung, und
// die Schalter für die ganze Installation (nur ADMIN). Alles Schreibende nur über die Web-Sitzung; jede Person nur
// ihre eigenen Geräte (fremde Ids → 404). Mieter nie: Ihr Weg ist mieterportal-mitteilungen.ts.
//
// Anmelden (`src/server/erinnerungen/abos.ts`): Endpunkt nur bei einem zugelassenen Push-Dienst, Schlüssel in der
// Länge geprüft, höchstens 10 Geräte je Person; derselbe Browser (gleicher Endpunkt) ersetzt seinen Eintrag und gehört danach der
// angemeldeten Person. Probemitteilung: höchstens 5 je 10 Minuten und Person, gezählt
// im AuditLog unter Sperre (überlebt einen Neustart).

import type { GeraetAnzeige } from "@/lib/erinnerungen/geraet";
import { RegelFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { versucheMieterImageAngaben } from "@/server/mieter-image-angaben-nachfuehren";
import { eigeneGeraete, entferneAbo, pruefeAbo, speichereAboInTx, sperreAbos } from "@/server/erinnerungen/abos";
import { sendeAnGeraete, type VersandErgebnis } from "@/server/erinnerungen/push";
import { mieterSchalterAn, pushErlaubt, speicherePushSchalter, vapidSchluessel } from "@/server/erinnerungen/push-stand";
import { MELDUNG_NUR_WEB } from "./erinnerungen";

export const MAX_GERAETE = 10;
export const PROBE_JE_10_MIN = 5;
export const MELDUNG_AUS = "Mitteilungen am Gerät sind für diese Installation ausgeschaltet (Einstellungen › Erinnerungen, nur Administratoren).";

function verlangeEigeneSitzung(akteur: Akteur): void {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
}

/** Zustand für die Einstellungen: Schalter der Installation und für Mieter, öffentlicher Schlüssel (nur wenn erlaubt), eigene Geräte. */
export async function holeMitteilungsZustand(akteur: Akteur): Promise<{ erlaubt: boolean; mieterErlaubt: boolean; schluessel: string | null; geraete: GeraetAnzeige[] }> {
  verlangeLesen(akteur);
  const [erlaubt, mieterErlaubt, geraete] = await Promise.all([
    pushErlaubt(),
    mieterSchalterAn(),
    eigeneGeraete(akteur.nutzer.id, false),
  ]);
  return {
    erlaubt,
    mieterErlaubt,
    schluessel: erlaubt ? (await vapidSchluessel()).oeffentlich : null,
    geraete,
  };
}

/** Gerät der eigenen Person anmelden (Abonnement aus `PushManager.subscribe`). */
export async function meldeGeraetAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeEigeneSitzung(akteur);
  if (!(await pushErlaubt())) throw new RegelFehler(MELDUNG_AUS);
  const abo = pruefeAbo(eingabe);
  return db.$transaction(async (tx) => {
    await sperreAbos(tx, akteur.nutzer.id);
    return speichereAboInTx(tx, akteur, abo, { fuerMieter: false, max: MAX_GERAETE });
  });
}

export async function entferneGeraet(akteur: Akteur, id: string): Promise<void> {
  verlangeEigeneSitzung(akteur);
  await entferneAbo(akteur, id, false);
}

/** Probemitteilung an alle eigenen Geräte (neutraler Text). */
export async function sendeProbemitteilung(akteur: Akteur): Promise<VersandErgebnis> {
  verlangeEigeneSitzung(akteur);
  if (!(await pushErlaubt())) throw new RegelFehler(MELDUNG_AUS);
  const nutzerId = akteur.nutzer.id;
  if ((await db.pushAbo.count({ where: { nutzerId, fuerMieter: false } })) === 0) throw new RegelFehler("Auf keinem Gerät sind Mitteilungen eingeschaltet.");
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
    await speicherePushSchalter(tx, { pushAus: !erlaubt });
    await auditEintrag(tx, akteur, "aendern", "Einstellung", "erinnerungen", { mitteilungenAmGeraet: erlaubt });
  });
  await versucheMieterImageAngaben();
}

/** Mieter über Neues zu ihren Schadensmeldungen benachrichtigen (nur ADMIN über die Web-Sitzung); ihre Geräte bleiben angemeldet. */
export async function setzeMieterMitteilungenErlaubt(akteur: Akteur, erlaubt: boolean): Promise<void> {
  verlangeVerwalten(akteur);
  await db.$transaction(async (tx) => {
    await speicherePushSchalter(tx, { mieterPushAus: !erlaubt });
    await auditEintrag(tx, akteur, "aendern", "Einstellung", "erinnerungen", { mitteilungenAnMieter: erlaubt });
  });
  await versucheMieterImageAngaben();
}
