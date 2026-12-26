import { formatiereZeitpunkt } from "@/lib/datum";
import { MAX_OFFEN_GESAMT } from "@/lib/interessenten/arten";
import type { holeOffenenLink, LinkVorgaben } from "@/server/dienste/interessenten-links";
import { AngebotHinweis } from "./angebot-hinweis";
import { linkFelder, linkWerte } from "./felder";
import { LinkAktionen } from "./link-aktionen";
import { LinkDialog } from "./link-dialog";

/** Offener Link der Einheit für Aushang oder Anzeige (Paket „neuvermietung“: auf der Seite der Neuvermietung). */
export function OffenerLink({ wohnungId, link, vorgaben }: { wohnungId: string; link: Awaited<ReturnType<typeof holeOffenenLink>>; vorgaben: LinkVorgaben }) {
  return (
    <div className="flex flex-col gap-3 text-sm" data-testid="offener-link">
      <p className="lesebreite text-gedaempft">
        {link
          ? `Gültig bis ${formatiereZeitpunkt(link.laeuftAbAm)} Uhr, ${link.eingaenge} von höchstens ${MAX_OFFEN_GESAMT} Anfragen in 30 Tagen.`
          : "Für Aushang oder Anzeige: Wer ihn ausfüllt, steht hier als neue Anfrage. Gefragt wird nur nach Name und Kontakt."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <LinkDialog
          adresse="offenerlink-neu"
          knopf={link ? "Neuen offenen Link erzeugen" : "Offenen Link erzeugen"}
          titel="Offenen Link erzeugen"
          beschreibung="Fragt nur Name, eine Kontaktangabe und Wunschtermine. Gefragt und gezeigt wird, was Sie hier freigeben."
          felder={linkFelder("BESICHTIGUNG", vorgaben)}
          werte={linkWerte("BESICHTIGUNG", vorgaben)}
          versteckt={{ wohnungId }}
          einmalig={false}
          vorspann={<AngebotHinweis vorgaben={vorgaben} />}
        />
        {link && <LinkAktionen l={{ id: link.id, mitPin: false, pinFehlversuche: 0, pinGesperrtAm: null }} offen />}
      </div>
      <p className="lesebreite text-gedaempft">Persönliche Links für Selbstauskunft und Nachweise erzeugen Sie auf der Seite des jeweiligen Interessenten.</p>
    </div>
  );
}
