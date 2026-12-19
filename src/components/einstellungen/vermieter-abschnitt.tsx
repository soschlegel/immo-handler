// Abschnitt „Vermieter“ in den Einstellungen: Angaben für erzeugte Mietverträge. Nur ADMIN sieht und ändert die
// Angaben; alle anderen sehen nur, ob sie vorhanden sind.

import {
  aendereVermieterangabenAktion,
  legeVermieterangabenAnAktion,
  loescheVermieterangabenAktion,
} from "@/app/(app)/einstellungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { formatiereIban } from "@/lib/iban";
import type { VermieterangabenAnsicht } from "@/server/dienste/vermieterangaben";

const FELDER: FeldDefinition[] = [
  { name: "name", beschriftung: "Name oder Firma", pflicht: true, breit: true },
  { name: "anschrift", beschriftung: "Anschrift", typ: "textbereich", pflicht: true, breit: true, platzhalter: "Straße Nr., PLZ Ort" },
  { name: "vertretenDurch", beschriftung: "Vertreten durch", hinweis: "z. B. Geschäftsführer oder Hausverwaltung", breit: true },
  { name: "email", beschriftung: "E-Mail", typ: "email" },
  { name: "telefon", beschriftung: "Telefon", typ: "tel" },
  { name: "iban", beschriftung: "IBAN", hinweis: "für die Mietzahlung; die Prüfziffer wird geprüft" },
  { name: "kontoinhaber", beschriftung: "Kontoinhaber" },
  { name: "bank", beschriftung: "Bank", breit: true },
];

function werte(v: VermieterangabenAnsicht): Record<string, string> {
  return {
    name: v.name,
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
  const fehlt = admin && !standard ? "Für das Impressum sind noch keine Angaben hinterlegt – Besucher sehen dort nur den Hinweis „Die Angaben zum Betreiber wurden noch nicht hinterlegt“." : admin && standard && !standard.email ? "Für das Impressum fehlt eine Kontakt-E-Mail-Adresse. Bitte bei den Angaben für alle Wohnobjekte eintragen." : null;
  return (
    <div className="flex flex-col gap-2">
      {fehlt && (
        <div role="status" className="flex items-start gap-2.5 rounded-lg border border-warnung/50 bg-warnung-weich px-3.5 py-3 text-sm font-medium text-warnung">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{fehlt}</span>
        </div>
      )}
      <p className="max-w-3xl text-xs text-gedaempft">
        Die Angaben für alle Wohnobjekte – Name, Anschrift, vertreten durch, E-Mail und Telefon, nie die Bankverbindung –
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
export function VermieterZustand({ zustand }: { zustand: { standard: boolean; abweichend: number } }) {
  if (!zustand.standard && zustand.abweichend === 0) {
    return <Meldung ton="hinweis">Es sind noch keine Vermieter-Angaben hinterlegt. Ein Administrator kann sie hier eintragen.</Meldung>;
  }
  return (
    <Meldung ton="hinweis">
      Vermieter-Angaben sind hinterlegt
      {zustand.standard ? " (für alle Wohnobjekte" : " (nur"}
      {zustand.abweichend > 0 ? `${zustand.standard ? ", " : " "}abweichend für ${zustand.abweichend} Wohnobjekt${zustand.abweichend === 1 ? "" : "e"}` : ""}).
      Ändern können sie Administratoren.
    </Meldung>
  );
}

/** Für Administratoren: Liste mit Anlegen, Bearbeiten und Löschen. */
export function VermieterListe({
  angaben,
  wohnobjekte,
}: {
  angaben: VermieterangabenAnsicht[];
  wohnobjekte: { id: string; name: string }[];
}) {
  const standard = angaben.find((a) => a.wohnobjektId === null);
  const belegt = new Set(angaben.map((a) => a.wohnobjektId));
  const frei = wohnobjekte.filter((w) => !belegt.has(w.id));
  return (
    <div className="flex flex-col gap-3">
      {!standard && (
        <Meldung ton="hinweis">
          Ohne Vermieter-Angaben fehlen sie in neuen Mietverträgen und müssen dort jedes Mal eingetragen werden.
        </Meldung>
      )}
      {angaben.length > 0 && (
        <Karte>
          <ul className="divide-y divide-rand">
            {angaben.map((v) => (
              <li key={v.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium break-words">{v.name}</span>
                    <Abzeichen ton={v.wohnobjekt ? "neutral" : "akzent"}>
                      {v.wohnobjekt ? `nur ${v.wohnobjekt.name}` : "alle Wohnobjekte"}
                    </Abzeichen>
                  </div>
                  <p className="mt-0.5 whitespace-pre-line text-gedaempft">{v.anschrift}</p>
                  {v.vertretenDurch && <p className="text-gedaempft">vertreten durch {v.vertretenDurch}</p>}
                  <p className="mt-1 text-gedaempft">
                    {v.iban ? (
                      <span className="font-mono text-xs">{formatiereIban(v.iban)}</span>
                    ) : (
                      "keine Bankverbindung"
                    )}
                    {v.bank && ` · ${v.bank}`}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-start gap-1">
                  <FormularDialog
                    knopf="Bearbeiten"
                    icon="stift"
                    titel={v.wohnobjekt ? `Vermieter für ${v.wohnobjekt.name}` : "Vermieter für alle Wohnobjekte"}
                    aktion={aendereVermieterangabenAktion}
                    felder={FELDER}
                    werte={werte(v)}
                    versteckt={{ id: v.id, baseVersion: String(v.version) }}
                  />
                  <FormularDialog
                    knopf="Löschen"
                    knopfVariante="geist"
                    icon="loeschen"
                    titel="Vermieter-Angaben löschen?"
                    aktion={loescheVermieterangabenAktion}
                    felder={[]}
                    versteckt={{ id: v.id }}
                    absenden="Löschen"
                    absendenVariante="gefahr"
                    vorspann={
                      <p className="text-gedaempft">
                        Bereits erzeugte Verträge und vorhandene Entwürfe behalten ihre Angaben. Neue Entwürfe
                        {v.wohnobjekt ? " für dieses Wohnobjekt nutzen dann die Angaben für alle Wohnobjekte." : " sind dann nicht mehr vorbelegt."}
                      </p>
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
        </Karte>
      )}
      <div className="flex flex-wrap gap-2">
        {!standard && (
          <FormularDialog
            knopf="Vermieter eintragen"
            knopfVariante="primaer"
            icon="plus"
            titel="Vermieter für alle Wohnobjekte"
            beschreibung="Erscheint als Vermieter in neuen Mietverträgen. Die Bankverbindung wird für die Mietzahlung eingesetzt."
            aktion={legeVermieterangabenAnAktion}
            felder={FELDER}
            absenden="Speichern"
          />
        )}
        {frei.length > 0 && (
          <FormularDialog
            knopf="Abweichend für ein Wohnobjekt"
            icon="plus"
            titel="Abweichende Vermieter-Angaben"
            beschreibung="Gilt nur für Mietverträge in diesem Wohnobjekt, z. B. wenn es einer anderen Person oder Gesellschaft gehört."
            aktion={legeVermieterangabenAnAktion}
            felder={[
              {
                name: "wohnobjektId",
                beschriftung: "Wohnobjekt",
                typ: "auswahl",
                pflicht: true,
                leer: "Bitte wählen",
                optionen: frei.map((w) => ({ wert: w.id, text: w.name })),
                breit: true,
              },
              ...FELDER,
            ]}
            versteckt={{ abweichend: "ja" }}
            absenden="Speichern"
          />
        )}
      </div>
    </div>
  );
}
