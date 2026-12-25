// Aktionen an einem Einladungslink (Paket „interessenten“): in der Karte am Interessenten, an der Einheit und in der Übersicht der Links.

import { entsperreLinkAktion, widerrufeLinkAktion } from "@/app/(app)/interessenten/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { formatiereZeitpunkt } from "@/lib/datum";
import { MAX_PIN_VERSUCHE } from "@/lib/interessenten/arten";
import { NeuePinDialog } from "./link-dialog";

export interface LinkPinStand {
  id: string;
  mitPin: boolean;
  pinFehlversuche: number;
  pinGesperrtAm: Date | null;
}

export function PinAbzeichen({ l }: { l: LinkPinStand }) {
  if (!l.mitPin) return null;
  return l.pinGesperrtAm ? <Abzeichen ton="fehler">gesperrt</Abzeichen> : <Abzeichen ton="neutral">mit PIN</Abzeichen>;
}

/** „Gesperrt seit … nach 5 falschen PINs.“ bzw. „2 von 5 falschen PINs.“; ohne Fehlversuche leer. */
export function pinText(l: LinkPinStand): string {
  if (!l.mitPin) return "";
  if (l.pinGesperrtAm) return `Gesperrt seit ${formatiereZeitpunkt(l.pinGesperrtAm)} Uhr nach ${l.pinFehlversuche} falschen PINs.`;
  return l.pinFehlversuche > 0 ? `${l.pinFehlversuche} von ${MAX_PIN_VERSUCHE} falschen PINs.` : "";
}

export function LinkAktionen({ l, offen = false }: { l: LinkPinStand; /** offener Link einer Einheit */ offen?: boolean }) {
  return (
    <>
      {l.pinGesperrtAm && (
        <FormularDialog
          knopf="Entsperren"
          titel="Link entsperren?"
          aktion={entsperreLinkAktion}
          felder={[]}
          versteckt={{ id: l.id }}
          absenden="Entsperren"
          vorspann={<p className="text-gedaempft">Die bisherige PIN gilt dann wieder. Kennt die Person sie nicht mehr oder hat jemand anderes geraten, erzeugen Sie besser eine neue PIN oder einen neuen Link.</p>}
        />
      )}
      {l.mitPin && <NeuePinDialog id={l.id} />}
      <FormularDialog
        knopf="Widerrufen"
        knopfVariante="geist"
        titel={offen ? "Offenen Link widerrufen?" : "Link widerrufen?"}
        aktion={widerrufeLinkAktion}
        felder={[]}
        versteckt={{ id: l.id }}
        absenden="Widerrufen"
        absendenVariante="gefahr"
        vorspann={<p className="text-gedaempft">Wer den Link danach öffnet, sieht nur noch, dass er nicht mehr gültig ist. {offen ? "Eingegangene Anfragen bleiben." : "Bisherige Angaben bleiben hier stehen."}</p>}
      />
    </>
  );
}
