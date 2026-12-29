import { beginneNeuvermietungAktion } from "@/app/(app)/neuvermietungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { ButtonVariante } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import type { beginnVorgaben } from "@/server/dienste/neuvermietungen";
import { ANGEBOT_FELDER, angebotWerte } from "./felder";

/** „Neuvermietung beginnen“ mit kurzem Angebot, vorbelegt aus dem, was über die Einheit bekannt ist; führt danach auf die Seite des Vorgangs. */
export function BeginnenDialog({ wohnungId, vorgaben, variante = "primaer" }: { wohnungId: string; vorgaben: Awaited<ReturnType<typeof beginnVorgaben>>; variante?: ButtonVariante }) {
  const w = angebotWerte(vorgaben);
  return (
    <FormularDialog
      adresse="neuvermietung-neu"
      knopf="Neuvermietung beginnen"
      knopfVariante={variante}
      icon="plus"
      titel="Neuvermietung beginnen"
      beschreibung="Das Angebot gilt für alle Links, das Exposé und die Übernahme als Mieter. Sie können es jederzeit ändern."
      aktion={beginneNeuvermietungAktion}
      felder={ANGEBOT_FELDER}
      werte={w}
      versteckt={{ wohnungId }}
      absenden="Beginnen"
      vorspann={
        vorgaben.belegung || vorgaben.aufteilungPruefen ? (
          <div className="flex flex-col gap-3">
            {vorgaben.belegung && <Meldung ton="hinweis">{vorgaben.belegung.text} Beginnen können Sie trotzdem schon.</Meldung>}
            {vorgaben.aufteilungPruefen && <p className="lesebreite text-gedaempft">Die Nebenkosten stammen aus einem Gesamtbetrag. Sind Heizkosten darin enthalten, teilen Sie ihn bitte auf.</p>}
          </div>
        ) : undefined
      }
    />
  );
}
