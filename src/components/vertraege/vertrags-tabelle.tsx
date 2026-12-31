"use client";

// Verträge als Tabelle mit Laufzeit, Kündigungstermin und Jahreskosten; mit `summeCent` eine Summenzeile. Im Browser gebaut aus schlanken
// Angaben (Paket „listen“, Muster `BuchungsTabelle`): Je Zeile stehen bis zu zwei Dialoge und drei Knöpfe zum Termin, die der Server sonst je
// Zeile samt Werten doppelt schickte. `optionen` (Orte und Belege) gibt es einmal für alle und nur, wenn jemand bearbeiten darf.

import { Paperclip } from "lucide-react";
import { aendereVertragAktion, loescheVertragAktion } from "@/app/(app)/vertraege/aktionen";
import { ortTeile, type BuchungsOptionen } from "@/components/finanzen/felder";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { OrtName } from "@/components/ui/ort-name";
import { AKTIONS_ZELLE, KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis } from "@/components/ui/verweis";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { cn } from "@/lib/cn";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { VERTRAGS_KATEGORIE_BEZEICHNUNG } from "@/lib/vertraege";
import { EntscheidungKnopf } from "./entscheidung-knopf";
import { vertragsOrtHref, vertragsOrtText } from "./felder";
import { VertragDialog } from "./vertrag-dialog";
import { VertragsAbzeichen } from "./vertrags-abzeichen";
import { vertragDialogWerte, type TabellenVertrag } from "./vertrags-zeile";

export type VertragsOptionen = Pick<BuchungsOptionen, "orte" | "belege" | "weitereBelege">;

interface ZeilenProps {
  v: TabellenVertrag;
  optionen: VertragsOptionen | null;
  loeschen: boolean;
  mitOrt: boolean;
  aktionen: boolean;
}

function VertragsTabellenZeile({ v, optionen, loeschen, mitOrt, aktionen }: ZeilenProps) {
  const b = v.bearbeiten;
  const href = vertragsOrtHref(v);
  const details = [VERTRAGS_KATEGORIE_BEZEICHNUNG[v.kategorie], v.anbieter, v.vertragsnummer && `Nr. ${v.vertragsnummer}`].filter(Boolean);
  // Entscheidung zum geltenden Termin: breit neben der Marke, schmal im Menü der Zeile.
  const zumTermin = !b ? null : v.stand.handeln ? "diesmal" : v.stand.entscheidung === "termin" ? "diesmal-aufheben" : null;
  const termin = datumZuEingabe(v.stand.kuendigungBis);
  const kurz = { id: v.id, version: b?.version ?? 0, name: v.name };
  const ortInhalt = v.wohnung || v.wohnobjekt ? <OrtName {...ortTeile(v)} /> : vertragsOrtText(v);
  const ort = href ? (
    <Verweis kurz href={href}>
      {ortInhalt}
    </Verweis>
  ) : (
    ortInhalt
  );
  return (
    <Zeile id={`vertrag-${v.id}`} data-ziel className="scroll-mt-20">
      <Zelle className="w-full max-w-0 align-top @4xl:w-auto @4xl:max-w-none">
        <span className="block font-medium break-words">{v.name}</span>
        <span className="block text-xs break-words text-gedaempft @6xl:hidden">{details.join(" · ")}</span>
        {mitOrt && <span className="block text-xs text-gedaempft @6xl:hidden">{ort}</span>}
        {v.laufzeit && <span className={cn(stattSpalte("vertraege", "laufzeit"), "block text-xs text-gedaempft")}>{v.laufzeit}</span>}
        <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
          <VertragsAbzeichen stand={v.stand} />
          {zumTermin && (
            <span className="hidden @lg:inline-flex">
              <EntscheidungKnopf vertrag={kurz} art={zumTermin} termin={termin} klein />
            </span>
          )}
          {v.umlagefaehig && <Abzeichen>umlagefähig</Abzeichen>}
        </span>
        {v.dokument && (
          <Verweis symbol={Paperclip} href={`/dokumente/${v.dokument.id}`} className="mt-0.5 text-xs">{v.dokument.titel}</Verweis>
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
        <span className="block tabular-nums">{v.laufzeit || "–"}</span>
        {v.stand.kuendigungBis && !v.stand.handeln && !v.stand.entscheidung && !v.stand.beendet && (
          <span className="block text-xs">kündbar bis {formatiereDatum(v.stand.kuendigungBis)}</span>
        )}
      </Zelle>
      <Zelle rechts className="px-2 align-top whitespace-nowrap sm:px-4">
        {v.jahreskostenCent === null ? "–" : formatiereEuro(v.jahreskostenCent)}
      </Zelle>
      {aktionen && (
        <Zelle className={AKTIONS_ZELLE}>
          <ZeilenAktionen name={`Vertrag „${v.name}“`}>
            {zumTermin && <EntscheidungKnopf vertrag={kurz} art={zumTermin} termin={termin} nurIcon className="@lg:hidden" />}
            {b && (b.sollWeiterlaufen || !v.stand.beendet) && (
              <EntscheidungKnopf vertrag={kurz} art={b.sollWeiterlaufen ? "weiterlaufen-aufheben" : "weiterlaufen"} nurIcon />
            )}
            {b && optionen && (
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
                werte={vertragDialogWerte(v)}
                versteckt={{ id: v.id, baseVersion: String(b.version) }}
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
}

export function VertragsTabelle({ vertraege, optionen, schreiben, loeschen, mitOrt, summeCent, grenze }: { vertraege: TabellenVertrag[]; optionen: VertragsOptionen | null; schreiben: boolean; loeschen: boolean; mitOrt: boolean; summeCent?: number; grenze?: number }) {
  const aktionen = schreiben || loeschen;
  return (
    <KurzTabelle
      className="karten-spaet"
      grenze={grenze}
      kopf={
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
      }
      zeilen={vertraege.map((v) => (
        <VertragsTabellenZeile key={v.id} v={v} optionen={optionen} loeschen={loeschen} mitOrt={mitOrt} aktionen={aktionen} />
      ))}
      fuss={summeCent !== undefined && (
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
    />
  );
}
