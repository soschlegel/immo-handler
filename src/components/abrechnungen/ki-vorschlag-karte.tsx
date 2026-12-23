import { Sparkles } from "lucide-react";
import Link from "next/link";
import { sendeAnKiAktion } from "@/app/(app)/dokumente/aktionen";
import { uebernimmKiVorschlagAktion } from "@/app/(app)/abrechnungen/aktionen";
import { KI_STATUS } from "@/components/dokumente/felder";
import { KiSendenKnopf } from "@/components/dokumente/ki-senden-knopf";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { HINWEIS_GRUNDLAGE_TEXTERKENNUNG } from "@/lib/ki-grundlage";
import type { KiVorschlagEintrag } from "@/server/dienste/abrechnung-ki";
import type { AbrechnungsVorschlag } from "@/server/ki/vorschlag";
import { ART_BEZEICHNUNG, ergebnisText } from "./felder";
import { KiUebernehmenDialog } from "./ki-uebernehmen-dialog";
import { UebernahmeVorschau } from "./uebernahme-vorschau";

/** Alle von der KI erkannten Werte (zum Nachsehen, eingeklappt). */
function ErkannteWerte({ v }: { v: AbrechnungsVorschlag }) {
  const zeitraum = v.zeitraumVon && v.zeitraumBis ? `${formatiereDatum(v.zeitraumVon)} – ${formatiereDatum(v.zeitraumBis)}` : "";
  return (
    <details className="group rounded-lg border border-rand">
      <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-gedaempft">
        <span className="group-open:hidden">Alle erkannten Werte anzeigen</span>
        <span className="hidden group-open:inline">Erkannte Werte ausblenden</span>
      </summary>
      <div className="border-t border-rand px-3 py-3">
        <Datenliste
          eintraege={[
            { titel: "Erkannt als", wert: [v.art && ART_BEZEICHNUNG[v.art], v.jahr].filter(Boolean).join(" ") },
            { titel: "Zeitraum", wert: zeitraum },
            { titel: "Gesamtkosten", wert: formatiereEuro(v.gesamtCent) },
            { titel: "Umlagefähig", wert: formatiereEuro(v.umlagefaehigCent) },
            { titel: "Nicht umlagefähig", wert: formatiereEuro(v.nichtUmlagefaehigCent) },
            { titel: "Vorauszahlungen", wert: formatiereEuro(v.vorauszahlungenCent) },
            { titel: "Ergebnis", wert: ergebnisText(v.ergebnisCent) },
            { titel: "Messdienst", wert: v.messdienst },
            { titel: "CO2-Kosten", wert: formatiereEuro(v.co2KostenCent) },
            {
              titel: "Anteil Vermieter CO2",
              wert: [v.co2AnteilVermieterProzent && `${v.co2AnteilVermieterProzent.replace(".", ",")} %`, formatiereEuro(v.co2AnteilVermieterCent)]
                .filter(Boolean)
                .join(" · "),
            },
            { titel: "Zuführung Erhaltungsrücklage", wert: formatiereEuro(v.ruecklageZufuehrungCent ?? null) },
            { titel: "Aus der Rücklage bezahlt", wert: formatiereEuro(v.ruecklageEntnahmeCent ?? null) },
            { titel: "Hinweise", wert: v.hinweise, breit: true },
          ]}
          className="grid-cols-2 [&>div:last-child]:col-span-2"
        />
      </div>
    </details>
  );
}

function VorschlagBlock({ e, versteckt, schreiben, gesperrt }: { e: KiVorschlagEintrag; versteckt: Record<string, string>; schreiben: boolean; gesperrt?: string }) {
  const aenderbar = !e.plan.bereitsUebernommen && (e.plan.aenderungen.length > 0 || e.plan.neu.length > 0);
  return (
    <section aria-label={`Vorschlag aus ${e.titel}`} className="space-y-3 rounded-lg border border-rand p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/dokumente/${e.dokumentId}`} className="font-medium break-words underline-offset-4 hover:text-akzent hover:underline">
            {e.titel}
          </Link>
          <span className="mt-1 flex flex-wrap gap-1.5">
            {e.rolle ? <Abzeichen ton="neutral">{ROLLE_BEZEICHNUNG[e.rolle]}</Abzeichen> : <Abzeichen ton="neutral">ohne Rolle</Abzeichen>}
            {e.erkannteRolle && <Abzeichen ton="akzent">KI erkennt: {ROLLE_BEZEICHNUNG[e.erkannteRolle]}</Abzeichen>}
          </span>
          {e.zusammenfassung && <p className="mt-2 text-gedaempft">{e.zusammenfassung}</p>}
          {e.grundlage === "TEXTERKENNUNG" && <p className="mt-2 text-xs text-gedaempft">{HINWEIS_GRUNDLAGE_TEXTERKENNUNG}</p>}
        </div>
        {schreiben && aenderbar && !e.plan.co2Fehler && gesperrt && (
          <GesperrtKnopf knopf="Übernehmen" titel="Vorschlag lässt sich nicht übernehmen" meldung={gesperrt} />
        )}
        {schreiben && aenderbar && !e.plan.co2Fehler && !gesperrt && (
          <KiUebernehmenDialog
            aktion={uebernimmKiVorschlagAktion}
            versteckt={{ ...versteckt, dokumentId: e.dokumentId }}
            vorschau={<UebernahmeVorschau plan={e.plan} />}
            ersetztePosten={e.plan.entfernt.length}
            neuePosten={e.plan.neu.length}
            erkannteRolle={!e.rolle && e.erkannteRolle ? ROLLE_BEZEICHNUNG[e.erkannteRolle] : undefined}
            titel={e.titel}
          />
        )}
      </div>
      <UebernahmeVorschau plan={e.plan} />
      <ErkannteWerte v={e.vorschlag} />
    </section>
  );
}

/** Je ausgewertetem Dokument ein eigener Vorschlag mit „Übernehmen“; „An die KI senden“ für die übrigen Dokumente. */
export function KiVorschlagKarte({
  vorschlaege,
  offeneDokumente,
  versteckt,
  schreiben,
  gesperrt,
  kiVerfuegbar,
}: {
  vorschlaege: KiVorschlagEintrag[];
  offeneDokumente: { id: string; titel: string; kiStatus: string }[];
  versteckt: Record<string, string>;
  schreiben: boolean;
  /** Paket „sperre2“: Grund und Weg an einer versendeten Abrechnung */
  gesperrt?: string;
  kiVerfuegbar: boolean;
}) {
  return (
    <Karte className="lg:col-span-2">
      <KarteKopf
        titel={
          <span className="flex items-center gap-2">
            <Sparkles className="size-4 text-akzent" aria-hidden />
            KI-Vorschläge
          </span>
        }
        beschreibung="Jedes ausgewertete Dokument liefert einen eigenen Vorschlag. „Übernehmen“ setzt nur, was zur Rolle des Dokuments gehört."
      />
      <KarteInhalt className="space-y-4 text-sm">
        {vorschlaege.map((e) => (
          <VorschlagBlock key={e.dokumentId} e={e} versteckt={versteckt} schreiben={schreiben} gesperrt={gesperrt} />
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
