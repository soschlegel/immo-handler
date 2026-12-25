import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ANZAHL_FELDER, NOTIZ_FELD } from "@/components/interessenten/felder";
import { InteressentFormular } from "@/components/interessenten/interessent-formular";
import { ruecksprung } from "@/lib/formular/adresse";
import { parameter, type Suchparameter } from "@/lib/listen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { legeInteressentAnAktion } from "../aktionen";

export const metadata: Metadata = { title: "Interessent anlegen" };

/** Formularseite „Interessent anlegen“; `?wohnung=` nennt die Einheit. */
export default async function InteressentNeuSeite({ searchParams }: PageProps<"/interessenten/neu">) {
  const s = (await searchParams) as Suchparameter;
  const akteur = await akteurFuerSeite();
  const wohnungId = parameter(s, "wohnung");
  if (!wohnungId) notFound();
  const w = await oder404(holeWohnung(akteur, wohnungId));
  if (!(await rechteAmOrt(akteur, { wohnungId: w.id })).schreiben) notFound();
  const zurueck = `/wohnungen/${w.id}?reiter=mietverhaeltnisse`;
  return (
    <InteressentFormular
      titel="Interessent anlegen"
      beschreibung="Vor der Besichtigung genügen Name und eine Kontaktangabe. Wer gemeinsam mieten will, gehört zu einem Eintrag."
      pfad={[
        { text: w.wohnobjekt.name, href: `/wohnobjekte/${w.wohnobjekt.id}` },
        { text: w.bezeichnung, href: zurueck },
      ]}
      zurueck={ruecksprung(s.von, zurueck)}
      aktion={legeInteressentAnAktion}
      felder={[...ANZAHL_FELDER, NOTIZ_FELD]}
      versteckt={{ wohnungId: w.id }}
      personen={[]}
      mitVertrag={false}
      absenden="Anlegen"
    />
  );
}
