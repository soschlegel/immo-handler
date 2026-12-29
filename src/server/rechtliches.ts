// Ermittelt den Kontext der öffentlichen Rechtsseiten aus dem tatsächlichen Stand (Muster: Digital Brain,
// lib/legal/context.ts). Texte: src/lib/rechtliches/.

import type { RechtlicherKontext } from "@/lib/rechtliches/kontext";
import { aktiveAnbieter } from "@/server/auth";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { oeffentlicheAngaben, type OeffentlicheAngaben } from "@/server/dienste/rechtliches";
import { leseMieterImageAngaben } from "@/server/mieter-image-angaben";

/** Fehlen die Angaben im Eingang der Mieter noch, nennt die Erklärung lieber zu viel als zu wenig. */
const UNBEKANNT: OeffentlicheAngaben = { betreiber: null, gmail: "verbunden", versand: { gmail: true, smtp: true }, ki: "fremd" };

/** Der Eingang der Mieter liest Gmail, Versandwege und KI nie selbst, sondern den Stand, den die Verwaltung für ihn schreibt. */
async function angabenHier(): Promise<OeffentlicheAngaben> {
  if (!istEingangFuerMieter()) return oeffentlicheAngaben();
  return ((await leseMieterImageAngaben())?.rechtliches as unknown as OeffentlicheAngaben | undefined) ?? UNBEKANNT;
}

export async function ladeRechtlichenKontext(): Promise<RechtlicherKontext> {
  const angaben = await angabenHier();
  return { ...angaben, anmeldewege: aktiveAnbieter().map((a) => a.name) };
}
