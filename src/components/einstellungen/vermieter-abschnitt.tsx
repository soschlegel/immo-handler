// Abschnitt „Betreiber“ (Anker „vermieter“) in den Einstellungen: Angaben des Betreibers der Installation für
// Impressum, Datenschutzerklärung und als Rückfall ohne Eigentümer. Nur ADMIN sieht und ändert die Angaben; alle
// anderen sehen nur, ob sie vorhanden sind.

import {
  aendereVermieterangabenAktion,
  legeVermieterangabenAnAktion,
  loescheVermieterangabenAktion,
} from "@/app/(app)/einstellungen/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import type { FeldDefinition } from "@/components/formular/typen";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { personenartFeld } from "@/components/eigentuemer/felder";
import { formatiereIban } from "@/lib/iban";
import { personenartAnzeige } from "@/lib/schreiben/form";
import type { VermieterangabenAnsicht } from "@/server/dienste/vermieterangaben";

const felder = (name?: string): FeldDefinition[] => [
  { name: "name", beschriftung: "Name oder Firma", pflicht: true, breit: true },
  personenartFeld(name),
  { name: "anschrift", beschriftung: "Anschrift", typ: "textbereich", pflicht: true, breit: true, platzhalter: "Straße Nr., PLZ Ort" },
  { name: "vertretenDurch", beschriftung: "Vertreten durch", hinweis: "z. B. Geschäftsführer oder Hausverwaltung", breit: true },
  { name: "email", beschriftung: "E-Mail", typ: "email" },
  { name: "telefon", beschriftung: "Telefon", typ: "tel" },
  { name: "iban", beschriftung: "IBAN", hinweis: "Konto, auf das die Mieter zahlen; gilt für Objekte ohne Eigentümer; die Prüfziffer wird geprüft" },
  { name: "kontoinhaber", beschriftung: "Kontoinhaber" },
  { name: "bank", beschriftung: "Bank", breit: true },
];

function werte(v: VermieterangabenAnsicht): Record<string, string> {
  return {
    name: v.name,
    personenart: v.personenart ?? "",
    anschrift: v.anschrift,
    vertretenDurch: v.vertretenDurch ?? "",
    email: v.email ?? "",
    telefon: v.telefon ?? "",
    iban: v.iban ? formatiereIban(v.iban) : "",
    kontoinhaber: v.kontoinhaber ?? "",
    bank: v.bank ?? "",
  };
}

const LINK = "underline underline-offset-4 hover:text-akzent";

/**
 * Hinweis „öffentliche Seiten“: Die Angaben für alle Wohnobjekte erscheinen als Betreiber im Impressum und in der
 * Datenschutzerklärung (Paket „Rechtliches“). Für Administratoren zusätzlich deutlich, wenn etwas fehlt.
 */
export function BetreiberHinweis({ admin, standard }: { admin: boolean; standard?: { email: string | null } | null }) {
  const fehlt = admin && !standard ? "Für das Impressum sind noch keine Angaben hinterlegt – Besucher sehen dort nur den Hinweis „Die Angaben zum Betreiber wurden noch nicht hinterlegt“." : admin && standard && !standard.email ? "Für das Impressum fehlt eine Kontakt-E-Mail-Adresse. Bitte bei den Angaben des Betreibers eintragen." : null;
  return (
    <div className="flex flex-col gap-2">
      {fehlt && (
        <div role="status" className="flex items-start gap-2.5 rounded-lg border border-warnung/50 bg-warnung-weich px-3.5 py-3 text-sm font-medium text-warnung">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{fehlt}</span>
        </div>
      )}
      <p className="max-w-3xl text-xs text-gedaempft">
        Die Angaben des Betreibers – Name, Anschrift, vertreten durch, E-Mail und Telefon, nie die Bankverbindung –
        erscheinen als Betreiber auf den öffentlichen Seiten{" "}
        <Link href="/impressum" className={LINK}>Impressum</Link> und{" "}
        <Link href="/datenschutz" className={LINK}>Datenschutz</Link> (dazu{" "}
        <Link href="/nutzungsbedingungen" className={LINK}>Nutzungsbedingungen</Link>). Die Texte beschreiben, was diese
        Installation tut; sie sind keine Rechtsberatung.
      </p>
    </div>
  );
}

/** Für Bearbeiter und Betrachter: nur, ob Angaben vorhanden sind. */
export function VermieterZustand({ zustand }: { zustand: { standard: boolean } }) {
  return (
    <Meldung ton="hinweis">
      {zustand.standard
        ? "Die Angaben des Betreibers sind hinterlegt. Ändern können sie Administratoren."
        : "Es sind noch keine Angaben des Betreibers hinterlegt. Ein Administrator kann sie hier eintragen."}
    </Meldung>
  );
}

/** Für Administratoren: die Angaben des Betreibers mit Anlegen, Bearbeiten und Löschen. */
export function VermieterListe({ angaben }: { angaben: VermieterangabenAnsicht[] }) {
  const v = angaben[0];
  return (
    <div className="flex flex-col gap-3">
      {!v && (
        <Meldung ton="hinweis">
          Ohne Angaben des Betreibers bleiben Mietverträge für Objekte ohne Eigentümer unvorbelegt, und das Impressum
          nennt keinen Betreiber.
        </Meldung>
      )}
      {v && (
        <Karte>
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium break-words">{v.name}</span>
                <Abzeichen ton="akzent">Betreiber</Abzeichen>
              </div>
              <p className="mt-0.5 whitespace-pre-line text-gedaempft">{v.anschrift}</p>
              {v.vertretenDurch && <p className="text-gedaempft">vertreten durch {v.vertretenDurch}</p>}
              <p className="text-gedaempft">Person oder Gesellschaft: {personenartAnzeige(v)}</p>
              <p className="mt-1 text-gedaempft">
                {v.iban ? <span className="font-mono text-xs">{formatiereIban(v.iban)}</span> : "keine Bankverbindung"}
                {v.bank && ` · ${v.bank}`}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-start gap-1">
              <FormularDialog
                adresse={formularName("betreiber", v.id)}
                knopf="Bearbeiten"
                icon="stift"
                titel="Angaben des Betreibers"
                aktion={aendereVermieterangabenAktion}
                felder={felder(v.name)}
                werte={werte(v)}
                versteckt={{ id: v.id, baseVersion: String(v.version) }}
              />
              <LoeschenDialog
                titel="Angaben des Betreibers löschen?"
                was="Angaben"
                aktion={loescheVermieterangabenAktion}
                id={v.id}
                text="Bereits erzeugte Verträge und vorhandene Entwürfe behalten ihre Angaben. Eigentümer bleiben unverändert; Objekte ohne Eigentümer sind in neuen Entwürfen dann nicht mehr vorbelegt."
              />
            </div>
          </div>
        </Karte>
      )}
      {!v && (
        <div className="flex flex-wrap gap-2">
          <FormularDialog
            adresse="betreiber-neu"
            knopf="Betreiber eintragen"
            knopfVariante="primaer"
            icon="plus"
            titel="Angaben des Betreibers"
            beschreibung="Erscheint im Impressum und in der Datenschutzerklärung und als Vermieter in Dokumenten für Objekte ohne Eigentümer."
            aktion={legeVermieterangabenAnAktion}
            felder={felder()}
            absenden="Speichern"
          />
        </div>
      )}
    </div>
  );
}
