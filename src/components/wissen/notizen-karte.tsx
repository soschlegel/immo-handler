// Karte „Eigene Notizen“ unter einem Artikel bzw. „Sonstige Notizen“ in der Übersicht (Paket „wissen“). Anlegen, ändern und löschen dürfen
// Bearbeiter mit uneingeschränktem Zugriff (src/server/dienste/wissen.ts); die Knöpfe fehlen sonst.

import { aendereWissenNotizAktion, legeWissenNotizAnAktion, loescheWissenNotizAktion } from "@/app/(app)/wissen/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { formularName } from "@/lib/formular/adresse";
import { findeArtikel, nachThemen, pruefungFaellig } from "@/lib/wissen/wissen";
import type { WissenNotizAnsicht } from "@/server/dienste/wissen";
import { NotizText } from "./wissen-text";

function felder(entfallen: string | null): FeldDefinition[] {
  return [
    {
      name: "artikelId",
      beschriftung: "Artikel",
      typ: "auswahl",
      leer: "Sonstiges (ohne Artikel)",
      breit: true,
      optionen: [
        // Bisherige Auswahl bleibt wählbar, auch wenn es den Artikel nicht mehr gibt.
        ...(entfallen ? [{ wert: entfallen, text: `Entfallener Artikel (${entfallen})` }] : []),
        ...nachThemen().flatMap((t) => t.artikel.map((a) => ({ wert: a.id, text: a.titel }))),
      ],
    },
    { name: "titel", beschriftung: "Titel", pflicht: true, breit: true, platzhalter: "z. B. Zuständige Stelle, Mietobergrenzen" },
    {
      name: "text",
      beschriftung: "Text",
      typ: "textbereich",
      zeilen: 12,
      pflicht: true,
      breit: true,
      hinweis: "Reiner Text. Zeilen mit „- “ werden zur Liste, Internetadressen zu Links. Nennen Sie bei örtlichen Werten Quelle und Stand.",
    },
    { name: "pruefenAm", beschriftung: "Gilt bis / prüfen am", typ: "datum", hinweis: "Danach steht ein Hinweis am Artikel. Eine Erinnerung gibt es nicht." },
  ];
}

export function NotizenKarte({
  notizen,
  artikelId,
  schreiben,
  heute,
  className,
}: {
  notizen: WissenNotizAnsicht[];
  /** null: Notizen ohne Artikel („Sonstiges“) */
  artikelId: string | null;
  schreiben: boolean;
  heute: Date;
  className?: string;
}) {
  return (
    <Karte id="notizen" className={className} data-testid="wissen-notizen">
      <KarteKopf
        titel={artikelId ? "Eigene Notizen" : "Sonstige Notizen"}
        beschreibung={
          artikelId
            ? "Zum Beispiel zuständige Stelle oder örtliche Tabellen. Alle Personen der Verwaltung lesen sie."
            : "Notizen, die zu keinem Artikel gehören. Alle Personen der Verwaltung lesen sie."
        }
        aktionen={
          schreiben && (
            <FormularDialog
              adresse={formularName("wissensnotiz")}
              mindestens="mittel"
              knopf="Notiz anlegen"
              icon="plus"
              titel="Notiz anlegen"
              aktion={legeWissenNotizAnAktion}
              felder={felder(null)}
              werte={{ artikelId: artikelId ?? "" }}
              absenden="Anlegen"
            />
          )
        }
      />
      {notizen.length === 0 ? (
        <KarteInhalt>
          <p className="text-sm text-gedaempft">Noch keine Notiz.</p>
        </KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand">
          {notizen.map((n) => {
            const entfallen = n.artikelId && !findeArtikel(n.artikelId) ? n.artikelId : null;
            const faellig = pruefungFaellig(n.pruefenAm, heute);
            return (
              <li key={n.id} id={`notiz-${n.id}`} className="scroll-mt-20 px-5 py-4 target:bg-akzent-weich/50 lg:scroll-mt-6">
                <div className="mb-2 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <h3 className="min-w-0 flex-[1_1_10rem] pt-1 text-sm font-semibold break-words">{n.titel}</h3>
                  {schreiben && (
                    <div className="flex shrink-0 gap-1">
                      <FormularDialog
                        adresse={formularName("wissensnotiz", n.id)}
                        mindestens="mittel"
                        knopf={`Notiz „${n.titel}“ bearbeiten`}
                        nurIcon
                        icon="stift"
                        knopfVariante="geist"
                        titel="Notiz bearbeiten"
                        aktion={aendereWissenNotizAktion}
                        felder={felder(entfallen)}
                        werte={{ artikelId: n.artikelId ?? "", titel: n.titel, text: n.text, pruefenAm: datumZuEingabe(n.pruefenAm) }}
                        versteckt={{ id: n.id, baseVersion: String(n.version) }}
                      />
                      <LoeschenDialog aktion={loescheWissenNotizAktion} id={n.id} was="Notiz" knopf={`Notiz „${n.titel}“ löschen`} nurIcon />
                    </div>
                  )}
                </div>
                <NotizText text={n.text} />
                <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gedaempft">
                  {n.pruefenAm &&
                    (faellig ? <Abzeichen ton="warnung">Prüfen seit {formatiereDatum(n.pruefenAm)}</Abzeichen> : <span>prüfen am {formatiereDatum(n.pruefenAm)} ·</span>)}
                  <span>
                    geändert am {formatiereDatum(n.geaendertAm)}
                    {n.erstelltVon && ` · angelegt von ${n.erstelltVon.name ?? n.erstelltVon.email}`}
                  </span>
                  {entfallen && <span>· gehörte zu einem Artikel, den es nicht mehr gibt</span>}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Karte>
  );
}
