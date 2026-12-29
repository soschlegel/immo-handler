import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereZeitpunkt } from "@/lib/datum";
import { formularName } from "@/lib/formular/adresse";
import { PHASE_TEXT, PHASEN, type InteressentStand } from "@/lib/interessenten/arten";
import { istBeendet, PHASE_VORAUSSETZUNG } from "@/lib/interessenten/regeln";
import { noetigerStand, STAND_VORAUS } from "@/lib/interessenten/standwechsel";
import { MELDUNG_VERMIETER_FEHLT, type LinkVorgaben } from "@/server/dienste/interessenten-links";
import type { InteressentLinkAnsicht } from "@/server/interessenten/laden";
import { AmtHinweis } from "./amt-hinweis";
import { AngebotHinweis } from "./angebot-hinweis";
import { linkFelder, linkWerte } from "./felder";
import { LinkAktionen, PinAbzeichen, pinText } from "./link-aktionen";
import { LinkDialog } from "./link-dialog";
import { StandwechselHinweis, standwechselFelder } from "./standwechsel";

/**
 * Links je Zeitpunkt: Stand, erzeugen, widerrufen. Welcher Schritt dran ist, sagt die Schrittleiste (Paket „gefuehrt“). Setzt ein Zeitpunkt einen anderen
 * Stand voraus, nennt die Zeile den Grund, und der Dialog wechselt ihn nach Rückfrage mit.
 */
export function LinksKarte({ id, version, stand, links, vorgaben, amtZahlt, schreibenVorhanden }: { id: string; version: number; stand: InteressentStand; links: InteressentLinkAnsicht[]; vorgaben: LinkVorgaben; amtZahlt: boolean; /** Mietangebot oder Vertragsentwurf erzeugt */ schreibenVorhanden: boolean }) {
  return (
    <Karte id="links" className="scroll-mt-20" data-testid="links-karte">
      <KarteKopf titel="Links an die Person" beschreibung="Freiwillig: Selbstauskunft und Nachweise füllt die Person selbst aus, ohne Konto. Sie geben den Link weiter, die App verschickt nichts." />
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
            const ziel = noetigerStand(p, stand);
            return (
              <li key={p} className="flex flex-col gap-2 px-5 py-3.5 text-sm" data-phase={p}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">{PHASE_TEXT[p].titel}</span>
                  {gueltig && <Abzeichen ton="erfolg">Link gültig</Abzeichen>}
                  {gueltig && <PinAbzeichen l={gueltig} />}
                </div>
                <p className="lesebreite text-xs text-gedaempft">{ziel ? STAND_VORAUS[ziel] : gueltig ? `Gültig bis ${formatiereZeitpunkt(gueltig.laeuftAbAm)} Uhr. ${gueltig.angabenAm ? `Zuletzt ausgefüllt am ${formatiereZeitpunkt(gueltig.angabenAm)} Uhr.` : "Noch nichts eingegangen."} ${pinText(gueltig)}`.trim() : PHASE_TEXT[p].kurz}</p>
                <div className="flex flex-wrap gap-2">
                    <LinkDialog
                      adresse={formularName(`interessentenlink-${p.toLowerCase()}`)}
                      knopf={gueltig ? "Neuen Link erzeugen" : "Link erzeugen"}
                      titel={`Link erzeugen: ${PHASE_TEXT[p].titel}`}
                      beschreibung="Gefragt und gezeigt wird nur, was Sie hier freigeben."
                      felder={linkFelder(p, vorgaben, true)}
                      werte={linkWerte(p, vorgaben, amtZahlt)}
                      vorspann={
                        <>
                          <StandwechselHinweis von={stand} ziel={ziel} />
                          <AngebotHinweis vorgaben={vorgaben} />
                          {p === "ENTSCHEIDUNG" && !schreibenVorhanden && <AmtHinweis />}
                        </>
                      }
                      versteckt={{ id, phase: p, ...standwechselFelder(ziel, version) }}
                      absenden={ziel ? "Stand ändern und Link erzeugen" : undefined}
                      einmalig
                    />
                    {gueltig && <LinkAktionen l={gueltig} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Karte>
  );
}
