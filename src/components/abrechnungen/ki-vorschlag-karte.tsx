import { Sparkles } from "lucide-react";
import Link from "next/link";
import { sendeAnKiAktion } from "@/app/(app)/dokumente/aktionen";
import { uebernimmKiVorschlagAktion } from "@/app/(app)/abrechnungen/aktionen";
import { KI_STATUS } from "@/components/dokumente/felder";
import { KiSendenKnopf } from "@/components/dokumente/ki-senden-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import type { KiVorschlagEintrag } from "@/server/dienste/abrechnung-ki";
import type { AbrechnungsVorschlag } from "@/server/ki/vorschlag";
import { ART_BEZEICHNUNG, ergebnisText } from "./felder";
import { KiUebernehmenDialog } from "./ki-uebernehmen-dialog";

function Vorschau({ v }: { v: AbrechnungsVorschlag }) {
  const zeitraum = v.zeitraumVon && v.zeitraumBis ? `${formatiereDatum(v.zeitraumVon)} – ${formatiereDatum(v.zeitraumBis)}` : "";
  return (
    <div className="space-y-3">
      <Datenliste
        eintraege={[
          { titel: "Erkannt als", wert: [v.art && ART_BEZEICHNUNG[v.art], v.jahr].filter(Boolean).join(" ") },
          { titel: "Zeitraum", wert: zeitraum },
          { titel: "Gesamtkosten", wert: formatiereEuro(v.gesamtCent) },
          { titel: "Umlagefähig", wert: formatiereEuro(v.umlagefaehigCent) },
          { titel: "Nicht umlagefähig", wert: formatiereEuro(v.nichtUmlagefaehigCent) },
          { titel: "Vorauszahlungen", wert: formatiereEuro(v.vorauszahlungenCent) },
          { titel: "Ergebnis", wert: ergebnisText(v.ergebnisCent) },
          { titel: "Hinweise", wert: v.hinweise, breit: true },
        ]}
        className="grid-cols-2 [&>div:last-child]:col-span-2"
      />
      {v.posten.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-gedaempft">Posten ({v.posten.length})</p>
          <ul className="divide-y divide-rand rounded-lg border border-rand text-sm">
            {v.posten.map((p, i) => (
              <li key={i} className="flex justify-between gap-3 px-3 py-1.5">
                <span className="min-w-0 break-words">
                  {p.bezeichnung}
                  {p.umlagefaehig && <span className="ml-1.5 text-xs text-gedaempft">umlagefähig</span>}
                </span>
                <span className="shrink-0 tabular-nums">{formatiereEuro(p.betragCent)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** KI-Vorschläge der Abrechnung mit „Vorschlag übernehmen“ und „An die KI senden“ für die übrigen Dokumente. */
export function KiVorschlagKarte({
  vorschlaege,
  offeneDokumente,
  versteckt,
  vorhandenePosten,
  schreiben,
  kiVerfuegbar,
}: {
  vorschlaege: KiVorschlagEintrag[];
  offeneDokumente: { id: string; titel: string; kiStatus: string }[];
  versteckt: Record<string, string>;
  vorhandenePosten: number;
  schreiben: boolean;
  kiVerfuegbar: boolean;
}) {
  return (
    <Karte className="lg:col-span-2">
      <KarteKopf
        titel={
          <span className="flex items-center gap-2">
            <Sparkles className="size-4 text-akzent" aria-hidden />
            KI-Vorschlag
          </span>
        }
        beschreibung="Ein Dokument dieser Abrechnung an die KI senden; das Ergebnis erscheint hier als Vorschlag."
      />
      <KarteInhalt className="space-y-6 text-sm">
        {vorschlaege.map((e) => (
          <div key={e.dokumentId} className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/dokumente/${e.dokumentId}`} className="font-medium underline-offset-4 hover:text-akzent hover:underline">
                  {e.titel}
                </Link>
                {e.zusammenfassung && <p className="mt-1 text-gedaempft">{e.zusammenfassung}</p>}
              </div>
              {schreiben && (
                <KiUebernehmenDialog
                  aktion={uebernimmKiVorschlagAktion}
                  versteckt={{ ...versteckt, dokumentId: e.dokumentId }}
                  vorschau={<Vorschau v={e.vorschlag} />}
                  vorhandenePosten={vorhandenePosten}
                  neuePosten={e.vorschlag.posten.length}
                />
              )}
            </div>
            <Vorschau v={e.vorschlag} />
          </div>
        ))}
        {offeneDokumente.length > 0 && (
          <ul className="divide-y divide-rand rounded-lg border border-rand">
            {offeneDokumente.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <Link href={`/dokumente/${d.id}`} className="font-medium underline-offset-4 hover:underline">
                    {d.titel}
                  </Link>
                  {d.kiStatus !== "KEINE" && (
                    <Abzeichen ton={KI_STATUS[d.kiStatus].ton} className="ml-2">
                      {KI_STATUS[d.kiStatus].text}
                    </Abzeichen>
                  )}
                </span>
                {schreiben && (
                  <KiSendenKnopf
                    aktion={sendeAnKiAktion}
                    id={d.id}
                    verfuegbar={kiVerfuegbar}
                    laeuft={d.kiStatus === "LAEUFT"}
                    erneut={d.kiStatus === "FEHLER"}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {vorschlaege.length === 0 && offeneDokumente.length === 0 && (
          <p className="text-gedaempft">Zuerst die Abrechnung als Dokument hochladen.</p>
        )}
      </KarteInhalt>
    </Karte>
  );
}
