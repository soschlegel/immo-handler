import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormularSeite } from "@/components/formular/formular-seite";
import { KANDIDAT_ZUSATZ_FELDER, wohnobjektFelder } from "@/components/stammdaten/felder";
import { wohnobjektWerte } from "@/components/stammdaten/werte";
import { ruecksprung } from "@/lib/formular/adresse";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { listeHausverwaltungen } from "@/server/dienste/hausverwaltungen";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";
import { aendereWohnobjektAktion } from "../../aktionen";

export const metadata: Metadata = { title: "Wohnobjekt bearbeiten" };

export default async function WohnobjektBearbeitenSeite({ params, searchParams }: PageProps<"/wohnobjekte/[id]/bearbeiten">) {
  const { id } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  const objekt = await oder404(holeWohnobjekt(akteur, id));
  if (!(await rechteAmOrt(akteur, { wohnobjektId: objekt.id })).schreiben) notFound();
  const hausverwaltungen = await listeHausverwaltungen(akteur);
  return (
    <FormularSeite
      titel="Wohnobjekt bearbeiten"
      pfad={[
        { text: "Wohnobjekte", href: "/wohnobjekte" },
        { text: objekt.name, href: `/wohnobjekte/${objekt.id}` },
      ]}
      zurueck={ruecksprung(von, `/wohnobjekte/${objekt.id}`)}
      aktion={aendereWohnobjektAktion}
      felder={[...wohnobjektFelder(hausverwaltungen.map((h) => ({ wert: h.id, text: h.name }))), ...(objekt.status !== "BESTAND" ? KANDIDAT_ZUSATZ_FELDER : [])]}
      werte={wohnobjektWerte(objekt)}
      versteckt={{ id: objekt.id, baseVersion: String(objekt.version) }}
    />
  );
}
