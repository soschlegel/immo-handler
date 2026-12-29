import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { cn } from "@/lib/cn";
import { formatiereZeitpunkt } from "@/lib/datum";
import { formularName } from "@/lib/formular/adresse";
import { PHASE_TEXT, PHASEN, type InteressentPhase, type InteressentStand } from "@/lib/interessenten/arten";
import { istBeendet, PHASE_VORAUSSETZUNG, phaseErlaubt } from "@/lib/interessenten/regeln";
import { MELDUNG_VERMIETER_FEHLT, type LinkVorgaben } from "@/server/dienste/interessenten-links";
import type { InteressentLinkAnsicht } from "@/server/interessenten/laden";
import { AmtHinweis } from "./amt-hinweis";
import { AngebotHinweis } from "./angebot-hinweis";
import { linkFelder, linkWerte } from "./felder";
import { LinkAktionen, PinAbzeichen, pinText } from "./link-aktionen";
import { LinkDialog } from "./link-dialog";

/** Welcher Link zum Stand als Nächstes dran ist */
const DRAN: Partial<Record<InteressentStand, InteressentPhase>> = { ANFRAGE: "BESICHTIGUNG", BESICHTIGUNG_GEPLANT: "BESICHTIGUNG", BESICHTIGT: "BESICHTIGUNG", WILL_ANMIETEN: "ANMIETUNG", AUSGEWAEHLT: "ENTSCHEIDUNG" };

/** Links je Zeitpunkt: Stand, erzeugen, widerrufen. Der zum Stand passende ist hervorgehoben, gesperrte nennen den Grund. */
export function LinksKarte({ id, stand, links, vorgaben, amtZahlt, schreibenVorhanden }: { id: string; stand: InteressentStand; links: InteressentLinkAnsicht[]; vorgaben: LinkVorgaben; amtZahlt: boolean; /** Mietangebot oder Entwurf fürs Amt erzeugt */ schreibenVorhanden: boolean }) {
  return (
    <Karte data-testid="links-karte">
      <KarteKopf titel="Nächster Schritt: Link an die Person" beschreibung="Selbstauskunft und Nachweise füllt die Person selbst aus, ohne Konto. Sie geben den Link weiter, die App verschickt nichts." />
      {istBeendet(stand) ? (
        <KarteInhalt>
          <p className="text-sm text-gedaempft">{PHASE_VORAUSSETZUNG.BESICHTIGUNG}</p>
        </KarteInhalt>
      ) : vorgaben.vermieterFehlt ? (
        <KarteInhalt>
          <p className="lesebreite text-sm text-gedaempft">{MELDUNG_VERMIETER_FEHLT}</p>
        </KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand">
          {PHASEN.map((p) => {
            const gueltig = links.find((l) => l.phase === p && l.gueltig);
            const erlaubt = phaseErlaubt(p, stand);
            return (
              <li key={p} className={cn("flex flex-col gap-2 px-5 py-3.5 text-sm", DRAN[stand] === p && "bg-akzent-weich")} data-phase={p} aria-current={DRAN[stand] === p ? "step" : undefined}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">{PHASE_TEXT[p].titel}</span>
                  {DRAN[stand] === p && !gueltig && <Abzeichen ton="akzent">passt jetzt</Abzeichen>}
                  {gueltig && <Abzeichen ton="erfolg">Link gültig</Abzeichen>}
                  {gueltig && <PinAbzeichen l={gueltig} />}
                </div>
                <p className="lesebreite text-xs text-gedaempft">{!erlaubt ? PHASE_VORAUSSETZUNG[p] : gueltig ? `Gültig bis ${formatiereZeitpunkt(gueltig.laeuftAbAm)} Uhr. ${gueltig.angabenAm ? `Zuletzt ausgefüllt am ${formatiereZeitpunkt(gueltig.angabenAm)} Uhr.` : "Noch nichts eingegangen."} ${pinText(gueltig)}`.trim() : PHASE_TEXT[p].kurz}</p>
                {erlaubt && (
                  <div className="flex flex-wrap gap-2">
                    <LinkDialog
                      adresse={formularName(`interessentenlink-${p.toLowerCase()}`)}
                      knopf={gueltig ? "Neuen Link erzeugen" : "Link erzeugen"}
                      knopfVariante={DRAN[stand] === p && !gueltig ? "primaer" : undefined}
                      titel={`Link erzeugen: ${PHASE_TEXT[p].titel}`}
                      beschreibung="Gefragt und gezeigt wird nur, was Sie hier freigeben."
                      felder={linkFelder(p, vorgaben, true)}
                      werte={linkWerte(p, vorgaben, amtZahlt)}
                      vorspann={
                        <>
                          <AngebotHinweis vorgaben={vorgaben} />
                          {p === "ENTSCHEIDUNG" && !schreibenVorhanden && <AmtHinweis />}
                        </>
                      }
                      versteckt={{ id, phase: p }}
                      einmalig
                    />
                    {gueltig && <LinkAktionen l={gueltig} />}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Karte>
  );
}
