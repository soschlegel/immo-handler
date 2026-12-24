import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MietverhaeltnisFormular } from "@/components/formular/mietverhaeltnis-formular";
import { MIETVERHAELTNIS_FELDER } from "@/components/stammdaten/felder";
import { mieterWerte, mietverhaeltnisWerte, mietzeitFrageDaten } from "@/components/stammdaten/werte";
import { ruecksprung } from "@/lib/formular/adresse";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { abrechnungenZurMietzeit } from "@/server/dienste/versand-mietzeit";
import { aendereMietverhaeltnisAktion } from "../../aktionen";

export const metadata: Metadata = { title: "Mietverhältnis bearbeiten" };

export default async function MietverhaeltnisBearbeitenSeite({ params, searchParams }: PageProps<"/mietverhaeltnisse/[id]/bearbeiten">) {
  const { id } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  const mv = await oder404(holeMietverhaeltnis(akteur, id));
  if (!(await rechteAmOrt(akteur, { mietverhaeltnisId: mv.id })).schreiben) notFound();
  return (
    <MietverhaeltnisFormular
      titel="Mietverhältnis bearbeiten"
      pfad={[
        { text: mv.wohnung.wohnobjekt.name, href: `/wohnobjekte/${mv.wohnung.wohnobjekt.id}` },
        { text: mv.wohnung.bezeichnung, href: `/wohnungen/${mv.wohnung.id}?reiter=mietverhaeltnisse` },
        { text: mv.mieter.map((m) => m.name).join(", ") || "Mietverhältnis", href: `/mietverhaeltnisse/${mv.id}` },
      ]}
      zurueck={ruecksprung(von, `/mietverhaeltnisse/${mv.id}`)}
      aktion={aendereMietverhaeltnisAktion}
      felder={MIETVERHAELTNIS_FELDER}
      werte={mietverhaeltnisWerte(mv)}
      versteckt={{ id: mv.id, baseVersion: String(mv.version) }}
      mieter={mieterWerte(mv.mieter)}
      mietzeit={mietzeitFrageDaten(mv, await abrechnungenZurMietzeit(akteur, mv.id))}
    />
  );
}
