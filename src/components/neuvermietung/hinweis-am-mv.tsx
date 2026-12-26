import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { beginnVorgaben, neuvermietungAmMietverhaeltnis } from "@/server/dienste/neuvermietungen";
import { BeginnenDialog } from "./beginnen-dialog";

/** Dezenter Hinweis am endenden Mietverhältnis; angelegt wird nur mit einem Klick. */
export async function NeuvermietungHinweis({ akteur, mietverhaeltnisId }: { akteur: Akteur; mietverhaeltnisId: string }) {
  const h = await neuvermietungAmMietverhaeltnis(akteur, mietverhaeltnisId);
  if (!h) return null;
  const wann = h.ende ? `Das Mietverhältnis endet am ${formatiereDatum(h.ende)}.` : "Für dieses Mietverhältnis ist eine Kündigung erfasst.";
  return (
    <Meldung ton="hinweis" className="mb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2" data-testid="neuvermietung-hinweis">
        {h.offenId ? (
          <p>
            {wann} Die <Verweis imText href={`/neuvermietungen/${h.offenId}`}>Neuvermietung</Verweis> läuft.
          </p>
        ) : (
          <>
            <p>{wann} Soll die Einheit wieder vermietet werden?</p>
            <BeginnenDialog wohnungId={h.wohnungId} vorgaben={await beginnVorgaben(akteur, h.wohnungId)} variante="sekundaer" />
          </>
        )}
      </div>
    </Meldung>
  );
}
