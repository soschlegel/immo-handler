import { FileSignature, Paperclip } from "lucide-react";
import Link from "next/link";
import { aendereVertragAktion, loescheVertragAktion } from "@/app/(app)/vertraege/aktionen";
import type { BuchungsOptionen } from "@/components/finanzen/felder";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { VERTRAGS_KATEGORIE_BEZEICHNUNG, type VertragsKategorie, type VertragsStand } from "@/lib/vertraege";
import { monateText, vertragsOrtHref, vertragsOrtText, vertragWerte } from "./felder";
import { VertragDialog } from "./vertrag-dialog";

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
  optionen: Pick<BuchungsOptionen, "orte" | "belege"> | null;
  schreiben: boolean;
  loeschen: boolean;
  mitOrt?: boolean;
  summeCent?: number;
  leerText?: string;
}) {
  if (vertraege.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-rand-stark px-5 py-6 text-sm text-gedaempft">
        <FileSignature className="size-4 shrink-0" aria-hidden />
        <p>{leerText}</p>
      </div>
    );
  }
  const aktionen = schreiben || loeschen;
  return (
    <Tabelle>
      <TabellenKopf>
        <tr>
          <KopfZelle>Vertrag</KopfZelle>
          <KopfZelle className="hidden md:table-cell">Laufzeit</KopfZelle>
          <KopfZelle rechts className="px-2 sm:px-4">
            <span className="sm:hidden">€/Jahr</span>
            <span className="hidden sm:inline">Jahreskosten</span>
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
          return (
            <Zeile key={v.id}>
              <Zelle className="align-top">
                <span className="block font-medium break-words">{v.name}</span>
                <span className="block text-xs break-words text-gedaempft">{details.join(" · ")}</span>
                {mitOrt &&
                  (href ? (
                    <Link href={href} className="block text-xs text-gedaempft underline-offset-4 hover:underline">
                      {vertragsOrtText(v)}
                    </Link>
                  ) : (
                    <span className="block text-xs text-gedaempft">{vertragsOrtText(v)}</span>
                  ))}
                {laufzeit && <span className="block text-xs text-gedaempft md:hidden">{laufzeit}</span>}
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
              <Zelle className="hidden align-top text-gedaempft md:table-cell">
                <span className="block tabular-nums">{laufzeit || "–"}</span>
                {v.stand.kuendigungBis && !v.stand.handeln && !v.stand.beendet && (
                  <span className="block text-xs">kündbar bis {formatiereDatum(v.stand.kuendigungBis)}</span>
                )}
              </Zelle>
              <Zelle rechts className="px-2 align-top whitespace-nowrap sm:px-4">
                {v.jahreskostenCent === null ? "–" : formatiereEuro(v.jahreskostenCent)}
              </Zelle>
              {aktionen && (
                <Zelle className="pr-1 pl-0 align-top sm:px-2">
                  <div className="-my-1 flex flex-col items-end sm:flex-row sm:justify-end">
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
                      <FormularDialog
                        knopf={`Vertrag „${v.name}“ löschen`}
                        knopfVariante="geist"
                        icon="loeschen"
                        nurIcon
                        titel="Vertrag löschen?"
                        aktion={loescheVertragAktion}
                        felder={[]}
                        versteckt={{ id: v.id }}
                        absenden="Löschen"
                        absendenVariante="gefahr"
                        vorspann={<p className="text-gedaempft">„{v.name}“ wird entfernt. Das lässt sich nicht rückgängig machen.</p>}
                      />
                    )}
                  </div>
                </Zelle>
              )}
            </Zeile>
          );
        })}
      </TabellenRumpf>
      {summeCent !== undefined && (
        <tfoot className="border-t border-rand-stark bg-flaeche-2/60 text-sm">
          <tr>
            <td className="px-4 py-2 font-semibold md:hidden">Summe Jahreskosten</td>
            <td colSpan={2} className="hidden px-4 py-2 font-semibold md:table-cell">
              Summe Jahreskosten
            </td>
            <td className="px-4 py-2 text-right font-semibold whitespace-nowrap tabular-nums">{formatiereEuro(summeCent)}</td>
            {aktionen && <td />}
          </tr>
        </tfoot>
      )}
    </Tabelle>
  );
}
