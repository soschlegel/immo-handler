import { Home } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { MieterSeitenkopf as Seitenkopf } from "@/components/ui/mieter-seitenkopf";
import { ZeilenLink } from "@/components/ui/verweis";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { neuesText } from "@/lib/schaeden/regeln";
import { mieterFuerSeite } from "@/server/access/akteur";
import { listeMeineMietverhaeltnisse } from "@/server/dienste/mieterportal";
import { mietverhaeltnisseMitNeuem } from "@/server/dienste/mieterportal-schaeden";

export const metadata: Metadata = { title: "Übersicht" };

/** Ein Mietverhältnis: direkt dorthin. Mehrere (derselbe Mensch in zwei Wohnungen): Auswahl. */
export default async function MeinSeite() {
  const akteur = await mieterFuerSeite();
  const mvs = await listeMeineMietverhaeltnisse(akteur);
  if (mvs.length === 1) redirect(`/mein/${mvs[0].id}`);
  const mitNeuem = await mietverhaeltnisseMitNeuem(akteur);
  return (
    <>
      <Seitenkopf titel="Ihre Mietverhältnisse" beschreibung="Bitte wählen Sie das Mietverhältnis." />
      {mvs.length === 0 ? (
        <LeererZustand icon={Home} titel="Kein Mietverhältnis freigegeben" />
      ) : (
        <ul className="raster-karte [--luecke:1rem]">
          {mvs.map((mv) => (
            <li key={mv.id}>
              <ZeilenLink art="karte" href={`/mein/${mv.id}`}>
                <Karte className="p-5 transition-colors hover:border-akzent">
                  <p className="font-semibold">
                    {mv.wohnung.wohnobjekt.name} · {mv.wohnung.bezeichnung}
                  </p>
                  <p className="mt-1 text-sm text-gedaempft">
                    {mv.wohnung.wohnobjekt.strasse}, {mv.wohnung.wohnobjekt.plz} {mv.wohnung.wohnobjekt.ort}
                  </p>
                  <p className="mt-1 text-sm text-gedaempft">{zeitraumText(mv.beginn, mv.ende)}</p>
                  {mitNeuem.get(mv.id)?.map((m) => (
                    <p key={m.id} className="mt-2 text-sm font-medium break-words text-akzent">
                      {neuesText(m)}
                    </p>
                  ))}
                </Karte>
              </ZeilenLink>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
