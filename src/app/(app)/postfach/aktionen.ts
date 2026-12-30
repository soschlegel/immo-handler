"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereRegel, legeRegelAn, loescheRegel } from "@/server/dienste/email-regeln";
import { loescheEmail, ordneEmailZu } from "@/server/dienste/emails";

/** Von Hand zuordnen; leerer Ort = „nicht zugeordnet“. Fehlt das Feld „vorgang“, bleibt er, solange er zum Ort passt. */
export async function ordneEmailZuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      ordneEmailZu(akteur, text(daten, "id"), text(daten, "baseVersion"), { ort: text(daten, "ort"), ...(daten.has("vorgang") ? { vorgang: text(daten, "vorgang") } : {}) }),
    ),
  );
}

export async function legeRegelAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeRegelAn(akteur, formularDaten(daten))));
}

export async function aendereRegelAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereRegel(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheRegelAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheRegel(akteur, text(daten, "id"))));
}

export async function loescheEmailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheEmail(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect("/postfach");
}
