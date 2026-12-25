import { setzeMieterBankAktion } from "@/app/(app)/mietverhaeltnisse/wohnungsgeber-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereIban } from "@/lib/iban";

/** Bankverbindung des Mieters für Guthaben und Kautionsrückzahlung (nur ab Bearbeiter geladen). */
export function MieterBankKarte({ mietverhaeltnisId, bank }: { mietverhaeltnisId: string; bank: { iban: string; kontoinhaber: string | null } | null }) {
  return (
    <Karte>
      <KarteKopf
        titel="Bankverbindung des Mieters"
        aktionen={
          <FormularDialog
            knopf={bank ? "Bearbeiten" : "Eintragen"}
            icon={bank ? "stift" : "plus"}
            titel="Bankverbindung des Mieters"
            beschreibung="Für Guthaben aus Abrechnungen und die Rückzahlung der Kaution. Beide Felder leeren entfernt sie."
            aktion={setzeMieterBankAktion}
            felder={[
              { name: "iban", beschriftung: "IBAN", breit: true },
              { name: "kontoinhaber", beschriftung: "Kontoinhaber", breit: true },
            ]}
            werte={{ iban: bank ? formatiereIban(bank.iban) : "", kontoinhaber: bank?.kontoinhaber ?? "" }}
            versteckt={{ mietverhaeltnisId }}
          />
        }
      />
      <KarteInhalt>
        <p className="text-sm break-words">{bank ? [formatiereIban(bank.iban), bank.kontoinhaber].filter(Boolean).join(", ") : <span className="text-gedaempft">Nicht eingetragen.</span>}</p>
      </KarteInhalt>
    </Karte>
  );
}
