import { objektReiterHref } from "@/lib/objekt-reiter";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { einheitFelder } from "@/components/stammdaten/felder";
import { EinheitFormularSeite } from "@/components/stammdaten/schluessel-felder";
import { ruecksprung } from "@/lib/formular/adresse";
import { parameter, type Suchparameter } from "@/lib/listen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";
import { legeWohnungAnAktion } from "../aktionen";

export const metadata: Metadata = { title: "Einheit anlegen" };

/** Formularseite „Einheit anlegen“; `?wohnobjekt=` nennt das Wohnobjekt. */
export default async function EinheitNeuSeite({ searchParams }: PageProps<"/wohnungen/neu">) {
  const s = (await searchParams) as Suchparameter;
  const akteur = await akteurFuerSeite();
  const objektId = parameter(s, "wohnobjekt");
  if (!objektId) notFound();
  const objekt = await oder404(holeWohnobjekt(akteur, objektId));
  if (!(await rechteAmOrt(akteur, { wohnobjektId: objekt.id })).schreiben) notFound();
  return (
    <EinheitFormularSeite
      titel="Einheit anlegen"
      beschreibung={`im Wohnobjekt ${objekt.name} – Wohnung, Haus oder Stellplatz`}
      pfad={[
        { text: "Wohnobjekte", href: "/wohnobjekte" },
        { text: objekt.name, href: `/wohnobjekte/${objekt.id}` },
      ]}
      zurueck={ruecksprung(s.von, objektReiterHref(objekt.id, "einheiten"))}
      aktion={legeWohnungAnAktion}
      felder={einheitFelder(objekt.weg)}
      werte={{ art: "WOHNUNG" }}
      versteckt={{ wohnobjektId: objekt.id }}
      absenden="Anlegen"
    />
  );
}
