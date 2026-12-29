// „An der Wohnung zugeordnet“ im Reiter „Dokumente & Post“ (Paket „dokumente“): was beim Zuordnen an die Einheit statt an den Mieter ging,
// aus der Mietzeit (Regel in `mietverhaeltnis-wohnung.ts`). Ohne Einträge erscheint nichts.

import { FileText, Mail } from "lucide-react";
import { KATEGORIE_BEZEICHNUNG } from "@/components/dokumente/felder";
import { absenderAnzeige, ZEITPUNKT } from "@/components/emails/anzeige";
import { KurzListe } from "@/components/ui/kurz-liste";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import type { Akteur } from "@/server/access/regeln";
import { listeAnDerWohnung } from "@/server/dienste/mietverhaeltnis-wohnung";

export async function AnDerWohnung({ akteur, mietverhaeltnisId }: { akteur: Akteur; mietverhaeltnisId: string }) {
  const { wohnungId, dokumente, emails, gesamt } = await listeAnDerWohnung(akteur, mietverhaeltnisId);
  if (gesamt === 0) return null;
  const eintraege = [
    ...emails.map((e) => ({ id: e.id, href: `/postfach/${e.id}`, icon: Mail, titel: e.betreff || "(ohne Betreff)", zeile: `E-Mail · ${ZEITPUNKT.format(e.datum)} · ${absenderAnzeige(e.von)}`, datum: e.datum.getTime() })),
    ...dokumente.map((d) => ({
      id: d.id,
      href: `/dokumente/${d.id}`,
      icon: FileText,
      titel: d.titel,
      zeile: `${KATEGORIE_BEZEICHNUNG[d.kategorie] ?? d.kategorie} · ${d.datum ? formatiereDatum(d.datum) : "ohne Datum"}`,
      datum: d.datum?.getTime() ?? 0,
    })),
  ].sort((a, b) => b.datum - a.datum);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="an-der-wohnung-titel" className="text-base font-semibold tracking-tight">
          An der Wohnung zugeordnet ({gesamt})
        </h2>
        <Verweis href={einheitReiterHref(wohnungId, "dokumente")} className="text-sm">
          Alles an der Wohnung
        </Verweis>
      </div>
      <p className="mb-3 text-sm text-gedaempft">Liegt an der Wohnung, nicht an diesem Mietverhältnis; aus der Mietzeit. Zuordnen lässt es sich am Eintrag selbst.{eintraege.length < gesamt && ` Gezeigt sind die neuesten ${eintraege.length}.`}</p>
      <KurzListe aria-label="An der Wohnung zugeordnet" className="rounded-xl border border-dashed border-rand-stark">
        {eintraege.map((e) => (
          <li key={e.id} data-linkzeile className="flex items-start gap-3 px-4 py-3 text-sm">
            <e.icon className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
            <div className="min-w-0 flex-1">
              <ZeilenLink href={e.href} className="block min-w-0 truncate">
                {e.titel}
              </ZeilenLink>
              <span className="block truncate text-xs text-gedaempft">{e.zeile}</span>
            </div>
          </li>
        ))}
      </KurzListe>
    </>
  );
}
