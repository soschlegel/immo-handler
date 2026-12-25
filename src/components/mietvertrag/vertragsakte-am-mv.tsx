// Paket „vertrag“: unter der Liste „Mietvertrag“ am Mietverhältnis – welcher Vertrag gilt, und der Weg, einen extern
// erstellten, unterschriebenen Vertrag (Dokument am Mietverhältnis bzw. an der Einheit) als geltend zu kennzeichnen.

import Link from "next/link";
import { Karte } from "@/components/ui/karte";
import { formatiereDatum } from "@/lib/datum";
import { unterzeichnerText } from "@/lib/mietvertrag/unterschrift";
import type { Vertragsakte } from "@/server/dienste/vertragsakte";
import { AnhaengenDialog, Vertragsdokumente, type WaehlbaresDokument } from "./vertragsdokumente";

export function VertragsakteAmMv({
  akte,
  mietverhaeltnisId,
  schreiben,
  waehlbar,
  heute,
}: {
  akte: Vertragsakte;
  mietverhaeltnisId: string;
  schreiben: boolean;
  waehlbar: WaehlbaresDokument[];
  heute: string;
}) {
  const g = akte.geltend;
  const herkunft = g ? (g.mietvertragsentwurfId ? akte.vertraege.find((v) => v.id === g.mietvertragsentwurfId) : akte.extern) : null;
  return (
    <div className="mt-3 flex flex-col gap-3" data-testid="geltender-vertrag">
      <Karte className="px-5 py-3.5 text-sm">
        <p>
          <span className="font-medium">Geltender Vertrag: </span>
          {g ? (
            <>
              unterschrieben am {formatiereDatum(g.unterschriebenAm)} von {unterzeichnerText(g, herkunft?.namen)}
              {g.mietvertragsentwurfId ? " (von der App erzeugt)" : " (außerhalb der App erstellt)"}
              {g.dokument && (
                <>
                  {" · "}
                  <Link href={`/dokumente/${g.dokument.id}`} className="font-medium text-akzent underline-offset-4 hover:underline">
                    {g.dokument.titel}
                  </Link>
                </>
              )}
            </>
          ) : (
            <span className="text-gedaempft">noch kein unterschriebener Vertrag gekennzeichnet.</span>
          )}
        </p>
      </Karte>
      {akte.extern ? (
        <Karte className="px-5 py-3.5">
          <p className="mb-2 text-sm font-medium">Außerhalb der App erstellter Vertrag</p>
          <Vertragsdokumente vertrag={akte.extern} mietverhaeltnisId={mietverhaeltnisId} schreiben={schreiben} waehlbar={waehlbar} heute={heute} />
        </Karte>
      ) : (
        schreiben && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-gedaempft">
            <span>Gilt ein älterer, außerhalb der App erstellter Vertrag?</span>
            <AnhaengenDialog mietverhaeltnisId={mietverhaeltnisId} ziel={{ mietverhaeltnisId }} namen={akte.namenExtern} waehlbar={waehlbar} heute={heute} />
          </div>
        )
      )}
    </div>
  );
}
