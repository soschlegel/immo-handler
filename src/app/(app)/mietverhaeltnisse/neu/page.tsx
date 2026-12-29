import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MietverhaeltnisFormular } from "@/components/formular/mietverhaeltnis-formular";
import { MIETVERHAELTNIS_FELDER } from "@/components/stammdaten/felder";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { ruecksprung } from "@/lib/formular/adresse";
import { parameter, type Suchparameter } from "@/lib/listen";
import { einheitText } from "@/lib/nutzung";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { legeMietverhaeltnisAnAktion } from "../aktionen";

export const metadata: Metadata = { title: "Mietverhältnis anlegen" };

/** Formularseite „Mietverhältnis anlegen“; `?wohnung=` nennt die Einheit. */
export default async function MietverhaeltnisNeuSeite({ searchParams }: PageProps<"/mietverhaeltnisse/neu">) {
  const s = (await searchParams) as Suchparameter;
  const akteur = await akteurFuerSeite();
  const wohnungId = parameter(s, "wohnung");
  if (!wohnungId) notFound();
  const w = await oder404(holeWohnung(akteur, wohnungId));
  if (!(await rechteAmOrt(akteur, { wohnungId: w.id })).schreiben) notFound();
  return (
    <MietverhaeltnisFormular
      titel="Mietverhältnis anlegen"
      beschreibung={`für ${einheitText(w.art)} ${w.bezeichnung}`}
      pfad={[
        { text: w.wohnobjekt.name, href: `/wohnobjekte/${w.wohnobjekt.id}` },
        { text: w.bezeichnung, href: einheitReiterHref(w.id, "vermietung") },
      ]}
      zurueck={ruecksprung(s.von, einheitReiterHref(w.id, "vermietung"))}
      aktion={legeMietverhaeltnisAnAktion}
      felder={MIETVERHAELTNIS_FELDER}
      versteckt={{ wohnungId: w.id }}
      mieter={[]}
      einzugAufgabe={w.art !== "STELLPLATZ"}
      absenden="Anlegen"
    />
  );
}
