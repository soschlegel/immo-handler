"use server";

// Server Actions unter „Konto“ im Mieterbereich: Mitteilungen auf dem eigenen Gerät (Paket „nacharbeit7“). Wer das darf, prüft allein
// der Dienst (mieterportal-mitteilungen.ts).

import type { AktionsErgebnis } from "@/components/formular/typen";
import { verlangeSitzungsAkteur } from "@/server/access/akteur";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { entferneMeinGeraet, meldeMeinGeraetAn } from "@/server/dienste/mieterportal-mitteilungen";

/** Abonnement aus `PushManager.subscribe` (vom Browser dieses Geräts). */
export async function meldeMeinGeraetAnAktion(abo: { endpoint: string; keys: { p256dh: string; auth: string }; geraet: string }): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => meldeMeinGeraetAn(akteur, abo), verlangeSitzungsAkteur));
}

export async function entferneMeinGeraetAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entferneMeinGeraet(akteur, text(daten, "id")), verlangeSitzungsAkteur));
}
