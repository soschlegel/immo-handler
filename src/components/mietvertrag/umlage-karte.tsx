// Karte „Umlageschlüssel“ am Wohnobjekt (Paket „bedingungen“): Vorgabe je Kostenart für neue Mietverträge.

import { setzeUmlagevorgabeAktion } from "@/app/(app)/wohnobjekte/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { UMLAGE_TEXT, umlageKurz } from "@/lib/mietvertrag/umlage";
import { kostenartText } from "@/lib/nebenkosten/kostenarten";
import type { Akteur } from "@/server/access/regeln";
import { holeUmlagevorgabe } from "@/server/dienste/umlagevorgabe";

export async function UmlageKarte({ akteur, wohnobjektId, schreiben }: { akteur: Akteur; wohnobjektId: string; schreiben: boolean }) {
  const u = await holeUmlagevorgabe(akteur, wohnobjektId);
  const web = schreiben && akteur.art === "sitzung";
  if (!u.vorgabe && !web) return null;
  return (
    <Karte className="self-start" data-testid="umlage-karte">
      <KarteKopf
        titel="Umlageschlüssel im Mietvertrag"
        beschreibung={u.vorgabe ? "Vorgabe für neue Verträge, je Vertrag änderbar." : "Noch keine Vorgabe für neue Mietverträge."}
        aktionen={
          web && (
            <>
              {u.vorgabe && (
                <FormularDialog
                  knopf="Entfernen"
                  knopfVariante="geist"
                  titel="Vorgabe entfernen?"
                  aktion={setzeUmlagevorgabeAktion}
                  felder={[]}
                  versteckt={{ id: wohnobjektId, baseVersion: String(u.version), entfernen: "ja" }}
                  absenden="Entfernen"
                  vorspann={<p className="text-gedaempft">Neue Verträge beginnen dann wieder mit der Wohnfläche. Bestehende ändern sich nicht.</p>}
                />
              )}
              <FormularLink href={`/wohnobjekte/${wohnobjektId}/umlageschluessel`} icon="stift">
                {u.vorgabe ? "Ändern" : "Festlegen"}
              </FormularLink>
            </>
          )
        }
      />
      <KarteInhalt className="text-sm">
        {u.vorgabe ? (
          <Datenliste
            eintraege={[
              { titel: "Grundregel", wert: UMLAGE_TEXT[u.vorgabe.schluessel], breit: true },
              ...[...u.vorgabe.jeKostenart].sort((a, b) => a.nr - b.nr).map((x) => ({ titel: kostenartText(x.nr), wert: UMLAGE_TEXT[x.schluessel] })),
            ]}
          />
        ) : (
          <p className="text-gedaempft">
            {u.vorschlag.quelle || u.weg ? `Vorschlag${u.vorschlag.quelle ? ` aus ${u.vorschlag.quelle}` : ""}: ${umlageKurz(u.vorschlag.umlage)}` : "Ohne Vorgabe beginnt ein Vertrag mit der Wohnfläche."}
          </p>
        )}
      </KarteInhalt>
    </Karte>
  );
}
