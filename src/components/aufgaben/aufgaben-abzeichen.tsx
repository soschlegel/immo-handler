import { Abzeichen } from "@/components/ui/abzeichen";
import { istBaldFaellig, istUeberfaellig, PRIORITAET_BEZEICHNUNG, type AufgabenPrioritaet, type AufgabenStatus } from "@/lib/aufgaben";
import { PRIORITAET_TON } from "./felder";

/** Abzeichen zu Priorität und Fälligkeit (Priorität „Mittel“ ohne Abzeichen, um die Liste ruhig zu halten). */
export function AufgabenAbzeichen({ a, heute }: { a: { status: AufgabenStatus; prioritaet: AufgabenPrioritaet; faelligAm: Date | null }; heute: Date }) {
  return (
    <>
      {a.prioritaet !== "MITTEL" && <Abzeichen ton={PRIORITAET_TON[a.prioritaet]}>{PRIORITAET_BEZEICHNUNG[a.prioritaet]}</Abzeichen>}
      {istUeberfaellig(a, heute) && <Abzeichen ton="fehler">überfällig</Abzeichen>}
      {istBaldFaellig(a, heute) && <Abzeichen ton="warnung">bald fällig</Abzeichen>}
    </>
  );
}
