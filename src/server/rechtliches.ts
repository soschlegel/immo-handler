// Ermittelt den Kontext der öffentlichen Rechtsseiten aus dem tatsächlichen Stand (Muster: Digital Brain,
// lib/legal/context.ts). Texte: src/lib/rechtliches/.

import type { RechtlicherKontext } from "@/lib/rechtliches/kontext";
import { aktiveAnbieter } from "@/server/auth";
import { oeffentlicheAngaben } from "@/server/dienste/rechtliches";

export async function ladeRechtlichenKontext(): Promise<RechtlicherKontext> {
  const angaben = await oeffentlicheAngaben();
  return { ...angaben, anmeldewege: aktiveAnbieter().map((a) => a.name) };
}
