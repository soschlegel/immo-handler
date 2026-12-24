// Energieausweis-Angaben auf der Seite des Wohnobjekts (Paket „Exposé“): der Ausweis gilt für das Gebäude und damit
// für alle Wohnungen darin (Häuser haben eigene Angaben an der Einheit, Reiter „Exposé“).

import { aendereEnergieausweisAktion, legeEnergieausweisAnAktion } from "@/app/(app)/wohnungen/expose-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { energieausweisZeilen } from "@/lib/expose";
import type { Akteur } from "@/server/access/regeln";
import { rechteAmOrt } from "@/server/access/sicht";
import { listeEnergieausweise } from "@/server/dienste/energieausweise";
import { energieausweisWerte, ENERGIEAUSWEIS_FELDER } from "./felder";

export async function EnergieausweisAmObjekt({ akteur, wohnobjektId, baujahr }: { akteur: Akteur; wohnobjektId: string; baujahr: number | null }) {
  const [[roh], rechte] = await Promise.all([listeEnergieausweise(akteur, { wohnobjektId }), rechteAmOrt(akteur, { wohnobjektId })]);
  const a = roh ? { ...roh, kennwert: roh.kennwert?.toString() ?? null } : null;
  return (
    <Karte>
      <KarteKopf
        titel="Energieausweis"
        beschreibung="Pflichtangaben für Anzeigen; erscheinen im Exposé der Wohnungen."
        aktionen={
          rechte.schreiben &&
          (a ? (
            <FormularDialog
              adresse={formularName("energieausweis", a.id)}
              knopf="Bearbeiten"
              icon="stift"
              titel="Energieausweis bearbeiten"
              aktion={aendereEnergieausweisAktion}
              felder={ENERGIEAUSWEIS_FELDER}
              werte={energieausweisWerte(a, baujahr)}
              versteckt={{ id: a.id, baseVersion: String(a.version) }}
            />
          ) : (
            <FormularDialog
              adresse="energieausweis-neu"
              knopf="Eintragen"
              icon="plus"
              titel="Energieausweis eintragen"
              aktion={legeEnergieausweisAnAktion}
              felder={ENERGIEAUSWEIS_FELDER}
              werte={energieausweisWerte(null, baujahr)}
              versteckt={{ wohnobjektId }}
              absenden="Eintragen"
            />
          ))
        }
      />
      <KarteInhalt>
        <Datenliste eintraege={energieausweisZeilen(a).map(([titel, wert]) => ({ titel, wert }))} />
      </KarteInhalt>
    </Karte>
  );
}
