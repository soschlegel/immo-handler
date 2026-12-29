import { einheitReiterHref } from "@/lib/einheit-reiter";
import { SICHTBAR } from "@/lib/kurzliste";
import { BeginnenDialog } from "@/components/neuvermietung/beginnen-dialog";
import { NeuvermietungenListe } from "@/components/neuvermietung/neuvermietungen-liste";
import { FormularLink } from "@/components/formular/formular-link";
import { Verweis } from "@/components/ui/verweis";
import { heute as heuteBerechnen } from "@/lib/datum";
import { neuvermietungPasst } from "@/lib/hervorhebung";
import { formularSeite } from "@/lib/formular/adresse";
import type { Akteur } from "@/server/access/regeln";
import type { OrtRechte } from "@/server/access/sicht";
import { listeInteressenten } from "@/server/dienste/interessenten";
import { beginnVorgaben, neuvermietungAnEinheit } from "@/server/dienste/neuvermietungen";
import { InteressentenListe } from "./interessenten-liste";

/**
 * Neuvermietung einer Einheit im Reiter „Vermietung“ (Paket „neuvermietung“): der laufende Vorgang mit seinen offenen Interessenten, sonst der
 * Weg, eine zu beginnen. Angebot, Links und Termine stehen auf der Seite des Vorgangs.
 */
export async function InteressentenAmOrt({ akteur, wohnungId, rechte, nutzungen }: { akteur: Akteur; wohnungId: string; rechte: OrtRechte; /** Mietverhältnisse und Selbstnutzungen der Einheit */ nutzungen: { ende: Date | null }[] }) {
  const web = rechte.schreiben && akteur.art === "sitzung";
  const { offen, fruehere } = await neuvermietungAnEinheit(akteur, wohnungId);
  const [liste, vorgaben] = await Promise.all([offen ? listeInteressenten(akteur, { neuvermietungId: offen.id, stand: "offen", proSeite: 20 }) : null, web && !offen ? beginnVorgaben(akteur, wohnungId) : null]);
  return (
    <section aria-labelledby="neuvermietung-titel" id="interessenten" className="min-w-0" data-testid="neuvermietung-am-ort">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="neuvermietung-titel" className="text-base font-semibold tracking-tight">
          Neuvermietung
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {fruehere > 0 && (
            <Verweis href={`/interessenten?ort=wohnung:${wohnungId}&zustand=abgeschlossen`} className="text-sm">
              {`Frühere (${fruehere})`}
            </Verweis>
          )}
          {web && (
            <FormularLink href={formularSeite("/interessenten/neu", { wohnung: wohnungId }, einheitReiterHref(wohnungId, "vermietung"))} icon="plus">
              Interessent anlegen
            </FormularLink>
          )}
          {vorgaben && <BeginnenDialog wohnungId={wohnungId} vorgaben={vorgaben} variante={neuvermietungPasst(nutzungen) ? "primaer" : "sekundaer"} />}
        </div>
      </div>
      {offen && liste ? (
        <div className="flex flex-col gap-4">
          <NeuvermietungenListe neuvermietungen={[offen]} leerText="" />
          {liste.gesamt > 0 && <InteressentenListe grenze={SICHTBAR} interessenten={liste.eintraege} heute={heuteBerechnen()} leerText="" />}
          {liste.gesamt > liste.eintraege.length && (
            <Verweis href={`/neuvermietungen/${offen.id}`} className="text-sm">{`Alle ${liste.gesamt} Interessenten`}</Verweis>
          )}
        </div>
      ) : (
        <p className="lesebreite text-sm text-gedaempft">
          Es läuft keine Neuvermietung. Sie bündelt Angebot, Exposé, Besichtigungen, Interessenten und Links dieser Einheit.
          {web && " Legen Sie gleich einen Interessenten an, beginnt sie von selbst."}
        </p>
      )}
    </section>
  );
}
