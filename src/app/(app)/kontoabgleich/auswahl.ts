// Auswahllisten der Dialoge im Kontoabgleich (Paket „konto“): Mietverhältnisse, Darlehen und Orte im Bereich.

import type { Auswahl } from "@/components/kontoabgleich/pruefliste";
import { ortOptionen } from "@/components/finanzen/felder";
import { formatiereDatum } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { listeDarlehen } from "@/server/dienste/darlehen";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";

export async function kontoAuswahl(akteur: Akteur): Promise<Auswahl & { ziele: { wert: string; text: string }[] }> {
  const [a, darlehen] = await Promise.all([finanzAuswahl(akteur), listeDarlehen(akteur)]);
  const wohnung = new Map(a.wohnungen.map((w) => [w.id, `${w.wohnobjekt.name} / ${w.bezeichnung}`]));
  const mvs = a.mvs.map((m) => ({
    wert: m.id,
    text: `${wohnung.get(m.wohnungId) ?? "Einheit"} · ${m.mieter.map((x) => x.name).join(", ") || "ohne Mieter"} (ab ${formatiereDatum(m.beginn)}${m.ende ? ` bis ${formatiereDatum(m.ende)}` : ""})`,
  }));
  const dls = darlehen.map((d) => ({ wert: d.id, text: `${d.bank}${d.darlehensnummer ? ` ${d.darlehensnummer}` : ""}` }));
  const orte = ortOptionen(a);
  return {
    mvs,
    darlehen: dls,
    orte,
    ziele: [
      ...mvs.map((m) => ({ wert: `mv:${m.wert}`, text: `Mietverhältnis · ${m.text}` })),
      ...dls.map((d) => ({ wert: `darlehen:${d.wert}`, text: `Darlehen · ${d.text}` })),
      ...a.wohnungen.map((w) => ({ wert: `wohnung:${w.id}`, text: `Einheit · ${w.wohnobjekt.name} / ${w.bezeichnung}` })),
    ],
  };
}
