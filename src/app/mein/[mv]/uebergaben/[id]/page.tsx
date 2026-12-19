import type { Metadata } from "next";
import Link from "next/link";
import { ProtokollAnsicht } from "@/components/uebergabe/protokoll-ansicht";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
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
          <Link href={`/mein/${mv}?reiter=uebergaben`} className="hover:text-akzent">
            ← Übergaben
          </Link>
        }
        titel={ansicht.titel}
        beschreibung={`${ansicht.objekt.name} · ${ansicht.wohnung.bezeichnung} · ${ansicht.datum}`}
      />
      <Karte className="max-w-3xl">
        <KarteInhalt className="py-5">
          <ProtokollAnsicht ansicht={ansicht} dateiBasis={`/api/mein/uebergaben/${ansicht.id}`} />
        </KarteInhalt>
      </Karte>
    </>
  );
}
