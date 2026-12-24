// Karte „Konto für Mietzahlungen“ an Wohnobjekt und Einheit (Paket „schreiben2“): welches Konto Schreiben an Mieter nennen und
// eine abweichende Bankverbindung für diesen Ort. Bearbeiten nur ADMIN; ohne Sichtrecht nur, dass eine hinterlegt ist.

import { setzeBankverbindungAktion } from "@/app/(app)/eigentuemer/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereIban } from "@/lib/iban";
import type { Akteur } from "@/server/access/regeln";
import { darfVerwalten } from "@/server/access/regeln";
import { holeBankverbindungAmOrt, type BankAmOrt } from "@/server/dienste/bankverbindung";

const FELDER: FeldDefinition[] = [
  { name: "iban", beschriftung: "IBAN", breit: true, hinweis: "Konto, auf das die Mieter zahlen; die Prüfziffer wird geprüft. Leer: Es gilt wieder das übliche Konto." },
  { name: "kontoinhaber", beschriftung: "Kontoinhaber" },
  { name: "bank", beschriftung: "Bank" },
];

function text(b: BankAmOrt, einheit: boolean): string {
  if (b.hinterlegt) return einheit ? "Abweichendes Konto dieser Einheit." : "Abweichendes Konto für alle Einheiten ohne eigenes.";
  if (!einheit) return "Kein abweichendes Konto: Es gilt das Konto des Eigentümers, ersatzweise des Betreibers.";
  if (b.quelle === "objekt") return "Es gilt das abweichende Konto des Wohnobjekts.";
  if (b.quelle === "vermieter") return "Es gilt das Konto des Eigentümers bzw. des Betreibers.";
  return "Kein Konto hinterlegt: Schreiben bitten um Zahlung „auf das Ihnen bekannte Konto“.";
}

export async function BankverbindungKarte({ akteur, ort }: { akteur: Akteur; ort: { wohnobjektId: string } | { wohnungId: string } }) {
  const b = await holeBankverbindungAmOrt(akteur, ort);
  const e = b.eigene;
  return (
    <Karte className="self-start" data-testid="bankverbindung-karte">
      <KarteKopf
        titel="Konto für Mietzahlungen"
        beschreibung={text(b, "wohnungId" in ort)}
        aktionen={
          darfVerwalten(akteur) && (
            <FormularDialog
              knopf={b.hinterlegt ? "Bearbeiten" : "Abweichend festlegen"}
              icon="stift"
              titel="Abweichendes Konto für Mietzahlungen"
              beschreibung="Steht in Mahnung, Zahlungserinnerung, Nebenkosten- und Kautionsabrechnung und in neuen Mietverträgen statt des Kontos des Eigentümers."
              aktion={setzeBankverbindungAktion}
              felder={FELDER}
              werte={{ iban: e?.iban ? formatiereIban(e.iban) : "", kontoinhaber: e?.kontoinhaber ?? "", bank: e?.bank ?? "" }}
              versteckt={{ ...ort, baseVersion: b.version }}
            />
          )
        }
      />
      {b.hinterlegt && (
        <KarteInhalt>
          {b.sichtbar ? (
            <Datenliste
              eintraege={[
                { titel: "IBAN", wert: e?.iban && <span className="font-mono text-xs">{formatiereIban(e.iban)}</span>, breit: true },
                { titel: "Kontoinhaber", wert: e?.kontoinhaber },
                { titel: "Bank", wert: e?.bank },
              ]}
            />
          ) : (
            <p className="text-sm text-gedaempft">Die Bankverbindung sehen nur Personen, die für einen Eigentümer dieses Orts handeln.</p>
          )}
        </KarteInhalt>
      )}
    </Karte>
  );
}
