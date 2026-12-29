import { ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { legeUebergabeAnAktion } from "@/app/(app)/uebergaben/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { protokollPasst } from "@/lib/hervorhebung";
import { UEBERGABE_ART_BEZEICHNUNG, UEBERGABE_ARTEN, type UebergabeArt } from "@/lib/uebergabe";
import type { Akteur } from "@/server/access/regeln";
import { darfProtokollAufnehmen, listeUebergabeprotokolle } from "@/server/dienste/uebergabeprotokolle";

/**
 * Abschnitt „Übergaben“ am Mietverhältnis: je Art (Einzug, Auszug) das abgeschlossene Protokoll („ansehen“) oder
 * offene Entwürfe („weiter aufnehmen“) bzw. „Protokoll aufnehmen“.
 */
export async function UebergabenAmMietverhaeltnis({ akteur, mietverhaeltnisId, mietzeit }: { akteur: Akteur; mietverhaeltnisId: string; /** bestimmt, welches Protokoll hervorgehoben ist */ mietzeit: { beginn: Date; ende: Date | null } }) {
  const protokolle = await listeUebergabeprotokolle(akteur, mietverhaeltnisId);
  const aufnehmen = darfProtokollAufnehmen(akteur);

  const zeile = (art: UebergabeArt) => {
    const eigene = protokolle.filter((p) => p.art === art);
    const fertig = eigene.find((p) => p.status === "ABGESCHLOSSEN");
    const entwuerfe = eigene.filter((p) => p.status === "ENTWURF");
    return (
      <li key={art} className="flex flex-col gap-2 px-5 py-3.5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="font-medium">{UEBERGABE_ART_BEZEICHNUNG[art]}</span>
            {fertig ? (
              <Abzeichen ton="erfolg">abgeschlossen {formatiereDatum(fertig.datum)}</Abzeichen>
            ) : entwuerfe.length > 0 ? (
              <Abzeichen ton="warnung">Entwurf</Abzeichen>
            ) : (
              <span className="text-gedaempft">noch kein Protokoll</span>
            )}
          </div>
          {fertig ? (
            <Link href={`/uebergaben/${fertig.id}`} className={buttonKlassen("sekundaer", "klein")}>
              Ansehen
            </Link>
          ) : (
            aufnehmen &&
            entwuerfe.length === 0 && (
              <FormularDialog
                knopf="Protokoll aufnehmen"
                icon="plus"
                knopfVariante={protokollPasst(art, mietzeit, heute()) ? "primaer" : "sekundaer"}
                titel={`Übergabeprotokoll ${UEBERGABE_ART_BEZEICHNUNG[art]}`}
                beschreibung="Die Aufnahme führt Schritt für Schritt durch Zähler, Schlüssel, Räume und Unterschriften; jeder Schritt wird sofort gespeichert. Am Übergabeort ist eine Internetverbindung nötig."
                aktion={legeUebergabeAnAktion}
                felder={[{ name: "datum", beschriftung: "Datum der Übergabe", typ: "datum", pflicht: true }]}
                werte={{ datum: datumZuEingabe(heute()) }}
                versteckt={{ mietverhaeltnisId, art }}
                absenden="Aufnahme beginnen"
              />
            )
          )}
        </div>
        {entwuerfe.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-flaeche-2/60 px-3 py-2">
            <span className="flex flex-wrap items-center gap-2 text-gedaempft">
              Entwurf vom {formatiereDatum(e.datum)}
              {e._count.fotos > 0 ? ` · ${e._count.fotos} Fotos` : ""}
              {e.perKey && <Abzeichen ton="akzent">von Assistent/Programm eingetragen – bitte prüfen</Abzeichen>}
            </span>
            <Link href={`/uebergaben/${e.id}`} className={buttonKlassen(aufnehmen && !fertig ? "primaer" : "sekundaer", "klein")}>
              {aufnehmen && !fertig ? "Weiter aufnehmen" : "Ansehen"}
            </Link>
          </div>
        ))}
      </li>
    );
  };

  return (
    <Karte>
      <KarteKopf
        titel={
          <span className="flex items-center gap-2">
            <ClipboardCheck className="size-4 text-gedaempft" aria-hidden />
            Übergaben
          </span>
        }
        beschreibung="Protokoll bei Ein- und Auszug mit Zählerständen, Schlüsseln, Räumen und Unterschriften"
      />
      <ul className="divide-y divide-rand">{UEBERGABE_ARTEN.map(zeile)}</ul>
    </Karte>
  );
}
