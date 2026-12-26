"use server";

import { objektReiterHref } from "@/lib/objekt-reiter";
import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereSelbstnutzung, legeSelbstnutzungAn, loescheSelbstnutzung } from "@/server/dienste/selbstnutzungen";
import { aendereWohnung, legeWohnungAn, loescheWohnung } from "@/server/dienste/wohnungen";

/** Legt eine Wohnung im Wohnobjekt `wohnobjektId` an; die Seite des Wohnobjekts bleibt offen. */
export async function legeWohnungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeWohnungAn(akteur, text(daten, "wohnobjektId"), formularDaten(daten))));
}

/** Ändert nur die Felder, die das Formular mitschickt (Stammdaten oder Kauf). */
export async function aendereWohnungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      aendereWohnung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten)),
    ),
  );
}

export async function loescheWohnungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheWohnung(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(objektReiterHref(a.wert.wohnobjektId, "einheiten"));
}

/** Selbstnutzung (Paket „Häuser“) an der Einheit `wohnungId`. */
export async function legeSelbstnutzungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeSelbstnutzungAn(akteur, text(daten, "wohnungId"), formularDaten(daten))));
}

export async function aendereSelbstnutzungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereSelbstnutzung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheSelbstnutzungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheSelbstnutzung(akteur, text(daten, "id"))));
}
