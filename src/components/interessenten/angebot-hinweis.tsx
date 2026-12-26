import { ANGEBOT_ADRESSE } from "@/components/neuvermietung/felder";
import { Verweis } from "@/components/ui/verweis";
import { mitFormular } from "@/lib/formular/adresse";
import type { LinkVorgaben } from "@/server/dienste/interessenten-links";

export const angebotHref = (neuvermietungId: string) => `/neuvermietungen/${neuvermietungId}${mitFormular("", ANGEBOT_ADRESSE)}`;

/** Woher die Miete im Link-Dialog kommt und wo man sie für alle ändert. */
export function AngebotHinweis({ vorgaben: v }: { vorgaben: LinkVorgaben }) {
  return (
    <p className="lesebreite text-sm text-gedaempft">
      {v.kaltmieteCent === null
        ? "Im Angebot steht noch keine Miete. Was Sie hier eintragen, merkt sich das Angebot für weitere Links. "
        : "Vorbelegt aus dem Angebot der Neuvermietung. Änderungen hier gelten nur für diesen Link. "}
      {v.neuvermietungId && <Verweis imText href={angebotHref(v.neuvermietungId)}>Angebot ändern</Verweis>}
    </p>
  );
}
