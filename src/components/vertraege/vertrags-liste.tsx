import { FileSignature, Paperclip } from "lucide-react";
import Link from "next/link";
import { aendereVertragAktion, loescheVertragAktion } from "@/app/(app)/vertraege/aktionen";
import { ortTeile, type BuchungsOptionen } from "@/components/finanzen/felder";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { AKTIONS_ZELLE, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { OrtName } from "@/components/ui/ort-name";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { VERTRAGS_KATEGORIE_BEZEICHNUNG, type VertragsKategorie, type VertragsStand } from "@/lib/vertraege";
import { monateText, vertragsOrtHref, vertragsOrtText, vertragWerte } from "./felder";
import { VertragDialog } from "./vertrag-dialog";
import { LeererZustand } from "@/components/ui/leerer-zustand";

export interface VertragZeile {
  id: string;
  version: number;
  kategorie: VertragsKategorie;
  name: string;
  anbieter: string | null;
  vertragsnummer: string | null;
  beginn: Date | null;
  ende: Date | null;
  kuendigungsfristMonate: number | null;
  verlaengerungMonate: number | null;
  jahreskostenCent: number | null;
  umlagefaehig: boolean;
  notiz: string | null;
  dokumentId: string | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
  dokument: { id: string; titel: string } | null;
  stand: VertragsStand;
}

/** Abzeichen „Kündigung bis …“ bei Handlungsbedarf (90 Tage) bzw. „beendet“. */
export function VertragsAbzeichen({ stand }: { stand: VertragsStand }) {
  if (stand.handeln && stand.kuendigungBis) return <Abzeichen ton="warnung">Kündigung bis {formatiereDatum(stand.kuendigungBis)}</Abzeichen>;
  if (stand.beendet) return <Abzeichen>beendet</Abzeichen>;
  return null;
}

function laufzeitText(v: VertragZeile): string {
  const teile: string[] = [];
  if (v.beginn || v.stand.naechstesEnde) {
    teile.push(`${formatiereDatum(v.beginn) || "…"} – ${formatiereDatum(v.stand.naechstesEnde) || "unbefristet"}`);
  }
  if (v.kuendigungsfristMonate !== null) teile.push(`Frist ${monateText(v.kuendigungsfristMonate)}`);
  if (v.verlaengerungMonate) teile.push(`verlängert sich um ${monateText(v.verlaengerungMonate)}`);
  return teile.join(" · ");
}

/**
 * Verträge als Tabelle mit Laufzeit, Kündigungstermin und Jahreskosten; mit `summeCent` eine Summenzeile.
 * `optionen` (Orte und Belege) braucht nur, wer bearbeiten darf.
 */
export function VertragsListe({
  vertraege,
  optionen,
  schreiben,
  loeschen,
  mitOrt = false,
  summeCent,
  leerText = "Keine Verträge.",
}: {
  vertraege: VertragZeile[];
  optionen: Pick<BuchungsOptionen, "orte" | "belege" | "weitereBelege"> | null;
  schreiben: boolean;
  loeschen: boolean;
  mitOrt?: boolean;
  summeCent?: number;
  leerText?: string;
}) {
  if (vertraege.length === 0) {
    return (
      <LeererZustand kompakt icon={FileSignature} titel={leerText} />
    );
  }
  const aktionen = schreiben || loeschen;
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Vertrag</KopfZelle>
          <KopfZelle className="hidden @6xl:table-cell">Art</KopfZelle>
          <KopfZelle className="hidden @6xl:table-cell">Anbieter</KopfZelle>
          {mitOrt && <KopfZelle className="hidden @6xl:table-cell">Ort</KopfZelle>}
          <KopfZelle className={spalte("vertraege", "laufzeit")}>Laufzeit</KopfZelle>
          <KopfZelle rechts className="px-2 sm:px-4">
            <span className="@lg:hidden">€/Jahr</span>
            <span className="hidden @lg:inline">Jahreskosten</span>
          </KopfZelle>
          {aktionen && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {vertraege.map((v) => {
          const href = vertragsOrtHref(v);
          const details = [VERTRAGS_KATEGORIE_BEZEICHNUNG[v.kategorie], v.anbieter, v.vertragsnummer && `Nr. ${v.vertragsnummer}`].filter(Boolean);
          const laufzeit = laufzeitText(v);
          const ortInhalt = v.wohnung || v.wohnobjekt ? <OrtName {...ortTeile(v)} /> : vertragsOrtText(v);
          const ort = href ? (
            <Link href={href} className="block underline-offset-4 hover:underline">
              {ortInhalt}
            </Link>
          ) : (
            ortInhalt
          );
          return (
            <Zeile key={v.id}>
              <Zelle className="w-full max-w-0 align-top @4xl:w-auto @4xl:max-w-none">
                <span className="block font-medium break-words">{v.name}</span>
                <span className="block text-xs break-words text-gedaempft @6xl:hidden">{details.join(" · ")}</span>
                {mitOrt && <span className="block text-xs text-gedaempft @6xl:hidden">{ort}</span>}
                {laufzeit && <span className={cn(stattSpalte("vertraege", "laufzeit"), "block text-xs text-gedaempft")}>{laufzeit}</span>}
                <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
                  <VertragsAbzeichen stand={v.stand} />
                  {v.umlagefaehig && <Abzeichen>umlagefähig</Abzeichen>}
                </span>
                {v.dokument && (
                  <Link
                    href={`/dokumente/${v.dokument.id}`}
                    className="mt-0.5 flex items-start gap-1 text-xs text-gedaempft underline-offset-4 hover:text-akzent hover:underline"
                  >
                    <Paperclip className="mt-0.5 size-3 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">{v.dokument.titel}</span>
                  </Link>
                )}
                {v.notiz && <Klapptext text={v.notiz} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
              </Zelle>
              <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">{VERTRAGS_KATEGORIE_BEZEICHNUNG[v.kategorie]}</Zelle>
              <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">
                {v.anbieter ?? "–"}
                {v.vertragsnummer && <span className="block text-xs">Nr. {v.vertragsnummer}</span>}
              </Zelle>
              {mitOrt && <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">{ort}</Zelle>}
              <Zelle className={cn(spalte("vertraege", "laufzeit"), "align-top text-gedaempft")}>
                <span className="block tabular-nums">{laufzeit || "–"}</span>
                {v.stand.kuendigungBis && !v.stand.handeln && !v.stand.beendet && (
                  <span className="block text-xs">kündbar bis {formatiereDatum(v.stand.kuendigungBis)}</span>
                )}
              </Zelle>
              <Zelle rechts className="px-2 align-top whitespace-nowrap sm:px-4">
                {v.jahreskostenCent === null ? "–" : formatiereEuro(v.jahreskostenCent)}
              </Zelle>
              {aktionen && (
                <Zelle className={AKTIONS_ZELLE}>
                  <ZeilenAktionen name={`Vertrag „${v.name}“`}>
                    {schreiben && optionen && (
                      <VertragDialog
                        knopf={`Vertrag „${v.name}“ bearbeiten`}
                        knopfVariante="geist"
                        icon="stift"
                        nurIcon
                        titel="Vertrag bearbeiten"
                        beschreibung={vertragsOrtText(v)}
                        aktion={aendereVertragAktion}
                        optionen={optionen}
                        ortFest={v.wohnungId ? `wohnung:${v.wohnungId}` : v.wohnobjektId ? `wohnobjekt:${v.wohnobjektId}` : ""}
                        werte={vertragWerte(v)}
                        versteckt={{ id: v.id, baseVersion: String(v.version) }}
                      />
                    )}
                    {loeschen && (
                      <LoeschenDialog
                        knopf={`Vertrag „${v.name}“ löschen`}
                        nurIcon
                        was="Vertrag"
                        aktion={loescheVertragAktion}
                        id={v.id}
                        text={`„${v.name}“ wird gelöscht. Das lässt sich nicht rückgängig machen.`}
                      />
                    )}
                  </ZeilenAktionen>
                </Zelle>
              )}
            </Zeile>
          );
        })}
      </TabellenRumpf>
      {summeCent !== undefined && (
        <tfoot className="border-t border-rand-stark bg-flaeche-2/60 text-sm">
          <tr>
            <td className={cn(stattSpalte("vertraege", "laufzeit"), "px-4 py-2 font-semibold")}>Summe Jahreskosten</td>
            <td colSpan={2} className={cn(spalte("vertraege", "laufzeit"), "px-4 py-2 font-semibold")}>
              Summe Jahreskosten
            </td>
            <td colSpan={mitOrt ? 3 : 2} className="hidden @6xl:table-cell" />
            <td className="px-4 py-2 text-right font-semibold whitespace-nowrap tabular-nums">{formatiereEuro(summeCent)}</td>
            {aktionen && <td />}
          </tr>
        </tfoot>
      )}
    </Tabelle>
  );
}
