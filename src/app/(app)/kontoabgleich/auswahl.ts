// Auswahllisten der Dialoge im Kontoabgleich (Paket „konto“): Mietverhältnisse, Darlehen und Orte im Bereich.

import type { Auswahl } from "@/components/kontoabgleich/pruefliste";
import { ortOptionen } from "@/components/finanzen/felder";
import { formatiereDatum } from "@/lib/datum";
import { ortsOptionen, unterUeberschrift, type OrtsOption } from "@/lib/orts-optionen";
import type { Akteur } from "@/server/access/regeln";
import { listeDarlehen } from "@/server/dienste/darlehen";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";

export async function kontoAuswahl(akteur: Akteur): Promise<Auswahl & { ziele: OrtsOption[] }> {
  const [a, darlehen] = await Promise.all([finanzAuswahl(akteur), listeDarlehen(akteur)]);
  // Mietverhältnisse unter ihrem Wohnobjekt, in der Reihenfolge der Einheiten (Ortsauswahl).
  const einheiten = ortsOptionen({ objekte: [], wohnungen: a.wohnungen }, { einheitWert: (id) => id });
  const rang = new Map(einheiten.map((e, i) => [e.wert, i]));
  const mvs: OrtsOption[] = a.mvs
    .map((m) => ({ m, i: rang.get(m.wohnungId) ?? einheiten.length }))
    .sort((x, y) => x.i - y.i)
    .map(({ m, i }) => {
      const e = einheiten[i];
      const text = `${m.mieter.map((x) => x.name).join(", ") || "ohne Mieter"} (ab ${formatiereDatum(m.beginn)}${m.ende ? ` bis ${formatiereDatum(m.ende)}` : ""})`;
      return { wert: m.id, text: `${e?.text ?? "Einheit"} · ${text}`, ...(e?.ort ? { ort: { ...e.ort, kurz: `${e.ort.kurz} · ${text}` } } : {}) };
    });
  const dls = darlehen.map((d) => ({ wert: d.id, text: `${d.bank}${d.darlehensnummer ? ` ${d.darlehensnummer}` : ""}` }));
  const orte = ortOptionen(a);
  return {
    mvs,
    darlehen: dls,
    orte,
    ziele: [
      ...unterUeberschrift("Mietverhältnisse", mvs.map((m) => ({ wert: `mv:${m.wert}`, text: m.text }))),
      ...unterUeberschrift("Darlehen", dls.map((d) => ({ wert: `darlehen:${d.wert}`, text: d.text }))),
      ...unterUeberschrift("Einheiten", einheiten.map((e) => ({ wert: `wohnung:${e.wert}`, text: e.text }))),
    ],
  };
}
