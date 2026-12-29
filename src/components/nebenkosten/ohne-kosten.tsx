import type { ReactNode } from "react";
import type { FeldDefinition } from "@/components/formular/typen";
import { Meldung } from "@/components/ui/meldung";
import { istOhneKosten, ohneKostenStand, ohneKostenText, OHNE_KOSTEN_BESTAETIGUNG, OHNE_KOSTEN_FELD, OHNE_KOSTEN_STAND_FELD, type KostenAngaben } from "@/lib/nebenkosten/ohne-kosten";

export interface OhneKostenTeile {
  felder: FeldDefinition[];
  versteckt: Record<string, string>;
  hinweis: ReactNode;
}

/** Rückfrage „0,00 € Kosten“ als Teile eines `FormularDialog`: Hinweis mit der Folge, Haken und der gezeigte Stand; leer, wenn Kosten angesetzt sind. */
export function ohneKostenTeile(abrechnungen: readonly KostenAngaben[], nurWenn?: FeldDefinition["nurWenn"]): OhneKostenTeile {
  const betroffen = abrechnungen.filter(istOhneKosten);
  if (betroffen.length === 0) return { felder: [], versteckt: {}, hinweis: null };
  return {
    felder: [{ name: OHNE_KOSTEN_FELD, beschriftung: OHNE_KOSTEN_BESTAETIGUNG, typ: "schalter", breit: true, nurWenn }],
    versteckt: { [OHNE_KOSTEN_STAND_FELD]: ohneKostenStand(betroffen) },
    hinweis: <Meldung>{betroffen.map(ohneKostenText).join(" ")} Meist fehlen dann nur die Kosten.</Meldung>,
  };
}
