// Offene Umsätze neu bewerten (Paket „konto“; nach dem Merken einer Zuordnung bzw. Aufteilung): Die Erkenner laufen
// mit dem frischen Kontext erneut; gebucht wird nichts. Befunde „schon gebucht?“ bleiben erhalten.

import { Prisma } from "@/generated/prisma/client";
import { erkenne } from "@/lib/kontoabgleich/erkenner";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { ladeKontext } from "./kontext";

/** Bewertet die offenen Umsätze der Person mit den gemerkten Zuordnungen neu (bucht nichts). */
export async function bewerteOffeneNeu(akteur: Akteur): Promise<void> {
  const offen = await db.kontoumsatz.findMany({
    where: { nutzerId: akteur.nutzer.id, status: "OFFEN", inhaltGeloeschtAm: null, verwendungszweck: { not: null } },
    select: { id: true, datum: true, betragCent: true, gegenseite: true, verwendungszweck: true, ibanHash: true, ibanMaske: true, vorschlag: true },
    take: 500,
  });
  if (offen.length === 0) return;
  const ctx = await ladeKontext(akteur);
  for (const o of offen) {
    const alt = o.vorschlag as unknown as Vorschlag | null;
    if (alt?.gruende.some((g) => g.code === "zurueckgenommen")) continue;
    const v = erkenne(
      { nr: 0, datum: o.datum, wertstellung: null, betragCent: o.betragCent, gegenseite: o.gegenseite ?? "", zweck: o.verwendungszweck ?? "", buchungstext: "", iban: o.ibanMaske, konto: null, kategorie: null, ibanHash: o.ibanHash },
      ctx,
    );
    if (alt?.vorhandene?.length || alt?.befund) {
      v.vorhandene = alt.vorhandene;
      v.befund = alt.befund;
      v.sicher = false;
      v.gruende = [...alt.gruende.filter((g) => g.code === "vorhandene_buchung" || g.code === "schon_gebucht_monat" || g.code === "jahresbetrag" || g.code === "doppelzahlung"), ...v.gruende];
    }
    await db.kontoumsatz.updateMany({ where: { id: o.id, status: "OFFEN" }, data: { vorschlag: v as unknown as Prisma.InputJsonObject } });
  }
}
