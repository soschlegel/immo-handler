import { ArrowLeft, FileText } from "lucide-react";
import type { Metadata } from "next";
import { ProtokollAnsicht } from "@/components/uebergabe/protokoll-ansicht";
import { buttonKlassen } from "@/components/ui/button";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { MieterSeitenkopf as Seitenkopf } from "@/components/ui/mieter-seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { mieterFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { holeMeineUebergabe } from "@/server/dienste/mieterportal-uebergaben";

export const metadata: Metadata = { title: "Übergabeprotokoll" };

/** Abgeschlossenes Übergabeprotokoll des eigenen Mietverhältnisses (nur lesen; Dateien über /api/mein/…). */
export default async function MeineUebergabeSeite({ params }: PageProps<"/mein/[mv]/uebergaben/[id]">) {
  const { mv, id } = await params;
  const akteur = await mieterFuerSeite();
  const ansicht = await oder404(holeMeineUebergabe(akteur, mv, id));
  return (
    <>
      <Seitenkopf
        vorzeile={
          <Verweis imText symbol={ArrowLeft} href={`/mein/${mv}?reiter=uebergaben`}>Übergaben</Verweis>
        }
        titel={ansicht.titel}
        beschreibung={`${ansicht.objekt.name} · ${ansicht.wohnung.bezeichnung} · ${ansicht.datum}`}
        aktionen={
          ansicht.dokumentId && (
            <DateiVerweis art="schlicht" href={`/api/mein/dokumente/${ansicht.dokumentId}/datei`} className={buttonKlassen("sekundaer", "klein")}>
              <FileText aria-hidden /> PDF öffnen
            </DateiVerweis>
          )
        }
      />
      <Karte className="max-w-3xl">
        <KarteInhalt className="py-5">
          <ProtokollAnsicht ansicht={ansicht} dateiBasis={`/api/mein/uebergaben/${ansicht.id}`} />
        </KarteInhalt>
      </Karte>
    </>
  );
}
