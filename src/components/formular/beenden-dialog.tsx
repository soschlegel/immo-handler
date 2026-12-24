"use client";

// „Mietverhältnis beenden“ mit der Rückfrage zu versendeten Abrechnungen (Paket „kaution2“). Eigene Client-Komponente, weil
// `zusatz` nur aus Client-Komponenten kommt.

import { FormularDialog, type FormularDialogProps } from "./formular-dialog";
import { MietzeitFrage, type MietzeitFrageDaten } from "./mietzeit-frage";

export function BeendenDialog({ mietzeit, ...props }: Omit<FormularDialogProps, "zusatz"> & { mietzeit: MietzeitFrageDaten }) {
  return <FormularDialog {...props} zusatz={() => (mietzeit.abrechnungen.length > 0 ? <MietzeitFrage daten={mietzeit} mitBeginn={false} /> : null)} />;
}
