import { ClipboardCheck, Mail } from "lucide-react";
import { aendereAufgabeAktion, loescheAufgabeAktion } from "@/app/(app)/aufgaben/aktionen";
import { ortTeile, ortText } from "@/components/finanzen/felder";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { AKTIONS_ZELLE, KARTE_UNTEN, KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { istBaldFaellig, istUeberfaellig, PRIORITAET_BEZEICHNUNG, STATUS_BEZEICHNUNG, type AufgabenPrioritaet, type AufgabenStatus } from "@/lib/aufgaben";
import { OrtName } from "@/components/ui/ort-name";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { AufgabeDialog } from "./aufgabe-dialog";
import { aufgabeWerte, ortHref, PRIORITAET_TON, STATUS_TON, type AufgabenOptionen } from "./felder";
import { StatusAuswahl } from "./status-auswahl";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Verweis } from "@/components/ui/verweis";
import { postBleibtText, postText } from "@/components/vorgang/felder";
import { vorgangHref } from "@/lib/vorgang/vorgang";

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
  /** Paket „vorgang“: zugeordnete E-Mails und Dokumente */
  _count?: { emails: number; dokumente: number };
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
  grenze,
}: {
  aufgaben: AufgabeZeile[];
  optionen: AufgabenOptionen | null;
  heute: Date;
  schreiben: boolean;
  loeschen: boolean;
  mitOrt?: boolean;
  leerText?: string;
  /** nur so viele Zeilen offen, der Rest klappt auf (Detailseiten) */
  grenze?: number;
}) {
  if (aufgaben.length === 0) {
    return (
      <LeererZustand kompakt icon={ClipboardCheck} titel={leerText} />
    );
  }
  return (
    <KurzTabelle
      grenze={grenze}
      kopf={
        <tr>
          <KopfZelle>Aufgabe</KopfZelle>
          {mitOrt && <KopfZelle className={spalte("aufgaben", "ort")}>Ort</KopfZelle>}
          <KopfZelle className={spalte("aufgaben", "kategorie")}>Kategorie</KopfZelle>
          <KopfZelle className={spalte("aufgaben", "zustaendig")}>Zuständig</KopfZelle>
          <KopfZelle className={spalte("aufgaben", "faellig")}>Fällig</KopfZelle>
          <KopfZelle>Status</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      }
      zeilen={aufgaben.map((a) => {
          const erledigt = a.status === "ERLEDIGT";
          const mieter = a.mietverhaeltnis && `Mietverhältnis ${a.mietverhaeltnis.mieter.map((m) => m.name).join(", ")}`;
          // Die E-Mail, aus der die Aufgabe entstand, steht schon mit Betreff da.
          const zugeordnet = a._count && postText({ ...a._count, emails: Math.max(0, a._count.emails - (a.email ? 1 : 0)) });
          const bezuege = [
            a.kategorie,
            a.kontakt && `zuständig: ${kontaktAnzeigeName(a.kontakt)}`,
            mieter,
          ].filter(Boolean);
          return (
            <Zeile key={a.id} id={`aufgabe-${a.id}`} data-ziel className="scroll-mt-20">
              <Zelle className="w-full max-w-0 align-top @6xl:w-auto @6xl:max-w-none">
                <div className={cn("font-medium break-words", erledigt && "line-through decoration-rand-stark")}>
                  <Verweis href={vorgangHref({ art: "aufgabe", id: a.id })} className={cn(erledigt && "text-gedaempft")}>{a.titel}</Verweis>
                </div>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
                  <AufgabenAbzeichen a={a} heute={heute} />
                  {a.faelligAm && (
                    <span className={cn(stattSpalte("aufgaben", "faellig"), "text-xs text-gedaempft tabular-nums")}>fällig {formatiereDatum(a.faelligAm)}</span>
                  )}
                </span>
                {mitOrt && (
                  <Verweis kurz href={ortHref(a)} className={cn(stattSpalte("aufgaben", "ort"), "mt-1 text-xs")}>
                    <OrtName {...ortTeile(a)} />
                  </Verweis>
                )}
                {bezuege.length > 0 && <span className="mt-0.5 block text-xs break-words text-gedaempft @6xl:hidden">{bezuege.join(" · ")}</span>}
                {mieter && <span className="mt-0.5 hidden text-xs break-words text-gedaempft @6xl:block">{mieter}</span>}
                {a.email && (
                  <div className="mt-0.5 text-xs">
                    <Verweis symbol={Mail} href={`/postfach/${a.email.id}`}>aus E-Mail: {a.email.betreff || "(ohne Betreff)"}</Verweis>
                  </div>
                )}
                {zugeordnet && <span className="mt-0.5 block text-xs text-gedaempft">{zugeordnet} zugeordnet</span>}
                {a.beschreibung && <Klapptext text={a.beschreibung} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
              </Zelle>
              {mitOrt && (
                <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">
                  <Verweis href={ortHref(a)}>{ortText(a)}</Verweis>
                </Zelle>
              )}
              <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">{a.kategorie || "–"}</Zelle>
              <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">{a.kontakt ? kontaktAnzeigeName(a.kontakt) : "–"}</Zelle>
              <Zelle className={cn(spalte("aufgaben", "faellig"), "align-top whitespace-nowrap tabular-nums")}>
                {formatiereDatum(a.faelligAm) || "–"}
                {erledigt && a.erledigtAm && <span className="block text-xs text-gedaempft">erledigt {formatiereDatum(a.erledigtAm)}</span>}
              </Zelle>
              <Zelle className={cn(KARTE_UNTEN, "align-top")}>
                {schreiben ? (
                  <StatusAuswahl key={`${a.id}-${a.version}`} id={a.id} version={a.version} status={a.status} titel={a.titel} />
                ) : (
                  <Abzeichen ton={STATUS_TON[a.status]}>{STATUS_BEZEICHNUNG[a.status]}</Abzeichen>
                )}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className={AKTIONS_ZELLE}>
                  <ZeilenAktionen name={`Aufgabe „${a.titel}“`}>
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
                      <LoeschenDialog
                        knopf={`Aufgabe „${a.titel}“ löschen`}
                        nurIcon
                        was="Aufgabe"
                        aktion={loescheAufgabeAktion}
                        id={a.id}
                        text={`„${a.titel}“ wird gelöscht. Das lässt sich nicht rückgängig machen.${postBleibtText(a._count ?? { emails: 0, dokumente: 0 })}`}
                      />
                    )}
                  </ZeilenAktionen>
                </Zelle>
              )}
            </Zeile>
          );
        })}
    />
  );
}
