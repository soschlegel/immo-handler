"use client";

// „Mietverhältnis beenden“ mit der Rückfrage zu versendeten Abrechnungen (Paket „kaution2“). Eigene Client-Komponente, weil
// `zusatz` nur aus Client-Komponenten kommt. Paket „kuendigung“: auch für „Kündigung bestätigen“, „zurücknehmen“ und „Ende
// übernehmen“; das neue Ende steht dann als verstecktes Feld „ende“ im Formular (leer mit `offenErlaubt` = kein Ende mehr).

import { FormularDialog, type FormularDialogProps } from "./formular-dialog";
import { MietzeitFrage, type MietzeitFrageDaten } from "./mietzeit-frage";

export function BeendenDialog({ mietzeit, offenErlaubt, ...props }: Omit<FormularDialogProps, "zusatz"> & { mietzeit: MietzeitFrageDaten; offenErlaubt?: boolean }) {
  return <FormularDialog {...props} zusatz={() => (mietzeit.abrechnungen.length > 0 ? <MietzeitFrage daten={mietzeit} mitBeginn={false} offenErlaubt={offenErlaubt} /> : null)} />;
}
