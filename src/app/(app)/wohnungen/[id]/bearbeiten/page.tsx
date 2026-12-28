import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { einheitFelder } from "@/components/stammdaten/felder";
import { EinheitFormularSeite } from "@/components/stammdaten/schluessel-felder";
import { wohnungWerte } from "@/components/stammdaten/werte";
import { formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { ruecksprung } from "@/lib/formular/adresse";
import { einheitText } from "@/lib/nutzung";
import { leseSchluesselliste } from "@/lib/schluessel";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeSchluesselVorschlag } from "@/server/dienste/schluessel-vorschlag";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { aendereWohnungAktion } from "../../aktionen";

export const metadata: Metadata = { title: "Einheit bearbeiten" };

export default async function EinheitBearbeitenSeite({ params, searchParams }: PageProps<"/wohnungen/[id]/bearbeiten">) {
  const { id } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  const w = await oder404(holeWohnung(akteur, id));
  if (!(await rechteAmOrt(akteur, { wohnungId: w.id })).schreiben) notFound();
  const schluessel = leseSchluesselliste(w.schluessel);
  const v = schluessel.length === 0 ? await holeSchluesselVorschlag(akteur, w.id) : null;
  return (
    <EinheitFormularSeite
      schluessel={schluessel}
      vorschlag={
        v && {
          quelle: v.quelle === "protokoll" ? `Übergabeprotokoll vom ${formatiereDatum(v.vom)}` : `Mietvertrag vom ${formatiereZeitpunkt(v.vom).slice(0, 10)}`,
          schluessel: v.schluessel,
        }
      }
      titel={`${einheitText(w.art)} bearbeiten`}
      pfad={[
        { text: "Wohnobjekte", href: "/wohnobjekte" },
        { text: w.wohnobjekt.name, href: `/wohnobjekte/${w.wohnobjekt.id}` },
        { text: w.bezeichnung, href: `/wohnungen/${w.id}` },
      ]}
      zurueck={ruecksprung(von, `/wohnungen/${w.id}`)}
      aktion={aendereWohnungAktion}
      felder={einheitFelder(w.wohnobjekt.weg)}
      werte={wohnungWerte(w)}
      versteckt={{ id: w.id, baseVersion: String(w.version) }}
    />
  );
}
