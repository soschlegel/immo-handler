import { ClipboardCheck, Mail } from "lucide-react";
import Link from "next/link";
import { aendereAufgabeAktion, loescheAufgabeAktion } from "@/app/(app)/aufgaben/aktionen";
import { ortText } from "@/components/finanzen/felder";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { istBaldFaellig, istUeberfaellig, PRIORITAET_BEZEICHNUNG, STATUS_BEZEICHNUNG, type AufgabenPrioritaet, type AufgabenStatus } from "@/lib/aufgaben";
import { formatiereDatum } from "@/lib/datum";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { AufgabeDialog } from "./aufgabe-dialog";
import { aufgabeWerte, ortHref, PRIORITAET_TON, STATUS_TON, type AufgabenOptionen } from "./felder";
import { StatusAuswahl } from "./status-auswahl";

export interface AufgabeZeile {
  id: string;
  version: number;
  titel: string;
  beschreibung: string | null;
  status: AufgabenStatus;
  prioritaet: AufgabenPrioritaet;
  kategorie: string | null;
  faelligAm: Date | null;
  erledigtAm: Date | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  kontaktId: string | null;
  emailId: string | null;
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
  mietverhaeltnis: { mieter: { name: string }[] } | null;
  kontakt: { name: string; firma: string | null } | null;
  email: { id: string; betreff: string } | null;
}

/** Abzeichen zu Priorität und Fälligkeit (Priorität „Mittel“ ohne Abzeichen, um die Liste ruhig zu halten). */
export function AufgabenAbzeichen({ a, heute }: { a: Pick<AufgabeZeile, "status" | "prioritaet" | "faelligAm">; heute: Date }) {
  return (
    <>
      {a.prioritaet !== "MITTEL" && <Abzeichen ton={PRIORITAET_TON[a.prioritaet]}>{PRIORITAET_BEZEICHNUNG[a.prioritaet]}</Abzeichen>}
      {istUeberfaellig(a, heute) && <Abzeichen ton="fehler">überfällig</Abzeichen>}
      {istBaldFaellig(a, heute) && <Abzeichen ton="warnung">bald fällig</Abzeichen>}
    </>
  );
}

/**
 * Aufgaben als Tabelle: Titel mit Abzeichen und Bezügen, Fälligkeit, Status (direkt änderbar ab Bearbeiter),
 * Bearbeiten und Löschen. `mitOrt` zeigt den Ort (Liste über alle Orte).
 */
export function AufgabenListe({
  aufgaben,
  optionen,
  heute,
  schreiben,
  loeschen,
  mitOrt = false,
  leerText = "Keine Aufgaben.",
}: {
  aufgaben: AufgabeZeile[];
  optionen: AufgabenOptionen | null;
  heute: Date;
  schreiben: boolean;
  loeschen: boolean;
  mitOrt?: boolean;
  leerText?: string;
}) {
  if (aufgaben.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-rand-stark px-5 py-6 text-sm text-gedaempft">
        <ClipboardCheck className="size-4 shrink-0" aria-hidden />
        <p>{leerText}</p>
      </div>
    );
  }
  return (
    <Tabelle>
      <TabellenKopf>
        <tr>
          <KopfZelle>Aufgabe</KopfZelle>
          <KopfZelle className="hidden md:table-cell">Fällig</KopfZelle>
          <KopfZelle>Status</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {aufgaben.map((a) => {
          const erledigt = a.status === "ERLEDIGT";
          const bezuege = [
            a.kategorie,
            a.kontakt && `zuständig: ${kontaktAnzeigeName(a.kontakt)}`,
            a.mietverhaeltnis && `Mietverhältnis ${a.mietverhaeltnis.mieter.map((m) => m.name).join(", ")}`,
          ].filter(Boolean);
          return (
            <Zeile key={a.id}>
              <Zelle className="align-top">
                <span className={`block font-medium break-words ${erledigt ? "text-gedaempft line-through decoration-rand-stark" : ""}`}>{a.titel}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
                  <AufgabenAbzeichen a={a} heute={heute} />
                  {a.faelligAm && (
                    <span className="text-xs text-gedaempft tabular-nums md:hidden">fällig {formatiereDatum(a.faelligAm)}</span>
                  )}
                </span>
                {mitOrt && (
                  <Link href={ortHref(a)} className="mt-1 block text-xs text-gedaempft underline-offset-4 hover:underline">
                    {ortText(a)}
                  </Link>
                )}
                {bezuege.length > 0 && <span className="mt-0.5 block text-xs break-words text-gedaempft">{bezuege.join(" · ")}</span>}
                {a.email && (
                  <Link
                    href={`/postfach/${a.email.id}`}
                    className="mt-0.5 flex items-start gap-1 text-xs text-gedaempft underline-offset-4 hover:text-akzent hover:underline"
                  >
                    <Mail className="mt-0.5 size-3 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">aus E-Mail: {a.email.betreff || "(ohne Betreff)"}</span>
                  </Link>
                )}
                {a.beschreibung && <Klapptext text={a.beschreibung} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
              </Zelle>
              <Zelle className="hidden align-top whitespace-nowrap tabular-nums md:table-cell">
                {formatiereDatum(a.faelligAm) || "–"}
                {erledigt && a.erledigtAm && <span className="block text-xs text-gedaempft">erledigt {formatiereDatum(a.erledigtAm)}</span>}
              </Zelle>
              <Zelle className="align-top">
                {schreiben ? (
                  <StatusAuswahl key={`${a.id}-${a.version}`} id={a.id} version={a.version} status={a.status} titel={a.titel} />
                ) : (
                  <Abzeichen ton={STATUS_TON[a.status]}>{STATUS_BEZEICHNUNG[a.status]}</Abzeichen>
                )}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className="pr-1 pl-0 align-top sm:px-2">
                  <div className="-my-1 flex flex-col items-end sm:flex-row sm:justify-end">
                    {schreiben && optionen && (
                      <AufgabeDialog
                        knopf={`Aufgabe „${a.titel}“ bearbeiten`}
                        knopfVariante="geist"
                        icon="stift"
                        nurIcon
                        titel="Aufgabe bearbeiten"
                        beschreibung={ortText(a)}
                        aktion={aendereAufgabeAktion}
                        optionen={optionen}
                        ortFest={a.wohnungId ? `wohnung:${a.wohnungId}` : `wohnobjekt:${a.wohnobjektId}`}
                        werte={aufgabeWerte(a)}
                        versteckt={{ id: a.id, baseVersion: String(a.version) }}
                      />
                    )}
                    {loeschen && (
                      <FormularDialog
                        knopf={`Aufgabe „${a.titel}“ löschen`}
                        knopfVariante="geist"
                        icon="loeschen"
                        nurIcon
                        titel="Aufgabe löschen?"
                        aktion={loescheAufgabeAktion}
                        felder={[]}
                        versteckt={{ id: a.id }}
                        absenden="Löschen"
                        absendenVariante="gefahr"
                        vorspann={<p className="text-gedaempft">„{a.titel}“ wird entfernt. Das lässt sich nicht rückgängig machen.</p>}
                      />
                    )}
                  </div>
                </Zelle>
              )}
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
