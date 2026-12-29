// Mieter-Bereich: Mitteilungen auf dem eigenen Gerät ein- und ausschalten (Paket „nacharbeit7“). Nur Rolle MIETER über die
// Web-Sitzung und nur mit aktivem Zugang (`erlaubteMietverhaeltnisse`); nie über REST oder MCP. Jede Person nur ihre eigenen
// Geräte (fremde Ids → 404), höchstens `MAX_MIETER_GERAETE`.
//
// Begrenzung: höchstens `MAX_ANMELDUNGEN_JE_TAG` Anmeldungen je Konto in 24 Stunden, gezählt im AuditLog unter Sperre.
// Welche Mitteilungen kommen und wann, steht in src/lib/erinnerungen/mieter-anlaesse.ts, der Versand in
// src/server/erinnerungen/mieter-lauf.ts. Ausschalten geht immer, auch wenn die Verwaltung Mitteilungen abgeschaltet hat.

import type { GeraetAnzeige } from "@/lib/erinnerungen/geraet";
import { NichtGefundenFehler, RegelFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { verlangeEigeneAnmeldung } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { leseMieterImageAngaben } from "@/server/mieter-image-angaben";
import { eigeneGeraete, entferneAbo, pruefeAbo, speichereAboInTx, sperreAbos } from "@/server/erinnerungen/abos";
import { mieterPushErlaubt, vapidSchluessel } from "@/server/erinnerungen/push-stand";
import { erlaubteMietverhaeltnisse } from "./mieterportal";

export const MAX_MIETER_GERAETE = 5;
export const MAX_ANMELDUNGEN_JE_TAG = 20;
const TAG_S = 24 * 60 * 60;
export const MELDUNG_MIETER_AUS = "Mitteilungen aufs Gerät sind hier nicht eingeschaltet. Neues zu Ihren Meldungen steht weiter in Ihrem Bereich.";
const MELDUNG_ZU_OFT = "Heute wurden Mitteilungen schon sehr oft eingeschaltet. Bitte morgen erneut versuchen.";

/** Aktiver Zugang zu mindestens einem Mietverhältnis; andere Rollen und Keys → 403, ohne Zugang → 404. */
async function verlangeAktivenZugang(akteur: Akteur): Promise<void> {
  if ((await erlaubteMietverhaeltnisse(akteur)).length === 0) throw new NichtGefundenFehler("Nicht gefunden.");
}

/** Der Eingang der Mieter liest Schalter und öffentlichen Schlüssel aus seinen Angaben, die Verwaltung aus den Einstellungen. */
async function mitteilungsStand(): Promise<{ erlaubt: boolean; schluessel: string | null }> {
  if (istEingangFuerMieter()) {
    const a = await leseMieterImageAngaben();
    const erlaubt = Boolean(a?.mitteilungen && a.vapidOeffentlich && a.aboSchluessel);
    return { erlaubt, schluessel: erlaubt ? a!.vapidOeffentlich : null };
  }
  const erlaubt = await mieterPushErlaubt();
  return { erlaubt, schluessel: erlaubt ? (await vapidSchluessel()).oeffentlich : null };
}

/** Zustand für „Konto“: ob Mitteilungen möglich sind, öffentlicher Schlüssel, eigene Geräte. */
export async function holeMeineMitteilungen(akteur: Akteur): Promise<{ erlaubt: boolean; schluessel: string | null; geraete: GeraetAnzeige[] }> {
  const zugaenge = await erlaubteMietverhaeltnisse(akteur);
  const { erlaubt, schluessel } = zugaenge.length > 0 ? await mitteilungsStand() : { erlaubt: false, schluessel: null };
  return { erlaubt, schluessel, geraete: await eigeneGeraete(akteur.nutzer.id, true) };
}

/** Dieses Gerät des eigenen Kontos anmelden (Abonnement aus `PushManager.subscribe`). */
export async function meldeMeinGeraetAn(akteur: Akteur, eingabe: unknown): Promise<{ id: string }> {
  verlangeEigeneAnmeldung(akteur);
  await verlangeAktivenZugang(akteur);
  if (!(await mitteilungsStand()).erlaubt) throw new RegelFehler(MELDUNG_MIETER_AUS);
  const abo = pruefeAbo(eingabe);
  const nutzerId = akteur.nutzer.id;
  return db.$transaction(async (tx) => {
    await sperreAbos(tx, nutzerId);
    // Erneut unter der Sperre: Wird der Zugang gerade gesperrt, entsteht kein Abo mehr.
    if ((await tx.mieterZugang.count({ where: { userId: nutzerId, gesperrtAm: null } })) === 0) throw new NichtGefundenFehler("Nicht gefunden.");
    const n = await tx.auditLog.count({ where: { nutzerId, aktion: "anlegen", objektArt: "PushAbo", zeitpunkt: { gt: new Date(Date.now() - TAG_S * 1000) } } });
    if (n >= MAX_ANMELDUNGEN_JE_TAG) throw new ZuVieleAnfragenFehler(TAG_S, MELDUNG_ZU_OFT);
    return speichereAboInTx(tx, akteur, abo, { fuerMieter: true, max: MAX_MIETER_GERAETE });
  });
}

export async function entferneMeinGeraet(akteur: Akteur, id: string): Promise<void> {
  verlangeEigeneAnmeldung(akteur);
  await verlangeAktivenZugang(akteur);
  await entferneAbo(akteur, id, true);
}
