"use client";

// Aufgaben als Tabelle: Titel mit Abzeichen und Bezügen, Fälligkeit, Status (direkt änderbar ab Bearbeiter), Bearbeiten und Löschen. Im Browser
// gebaut aus schlanken Angaben (Paket „listen“, Muster `BuchungsTabelle`), damit nicht jede Zeile samt Dialogen doppelt in der Seite steht;
// `optionen` gibt es einmal für alle.

import { Mail } from "lucide-react";
import { aendereAufgabeAktion, loescheAufgabeAktion } from "@/app/(app)/aufgaben/aktionen";
import { ortTeile, ortText } from "@/components/finanzen/felder";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { OrtName } from "@/components/ui/ort-name";
import { AKTIONS_ZELLE, KARTE_UNTEN, KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis } from "@/components/ui/verweis";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { STATUS_BEZEICHNUNG } from "@/lib/aufgaben";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { vorgangHref } from "@/lib/vorgang/vorgang";
import { AufgabeDialog } from "./aufgabe-dialog";
import { AufgabenAbzeichen } from "./aufgaben-abzeichen";
import type { TabellenAufgabe } from "./aufgaben-zeile";
import { aufgabeWerte, ortHref, STATUS_TON, type AufgabenOptionen } from "./felder";
import { StatusAuswahl } from "./status-auswahl";

interface ZeilenProps {
  a: TabellenAufgabe;
  /** null: nichts zu bearbeiten */
  optionen: AufgabenOptionen | null;
  heute: Date;
  loeschen: boolean;
  mitOrt: boolean;
  aktionen: boolean;
}

function AufgabenTabellenZeile({ a, optionen, heute, loeschen, mitOrt, aktionen }: ZeilenProps) {
  const b = a.bearbeiten;
  const erledigt = a.status === "ERLEDIGT";
  const bezuege = [a.kategorie, a.zustaendig && `zuständig: ${a.zustaendig}`, a.mieter].filter(Boolean);
  return (
    <Zeile id={`aufgabe-${a.id}`} data-ziel className="scroll-mt-20">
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
        {a.mieter && <span className="mt-0.5 hidden text-xs break-words text-gedaempft @6xl:block">{a.mieter}</span>}
        {a.email && (
          <div className="mt-0.5 text-xs">
            <Verweis symbol={Mail} href={`/postfach/${a.email.id}`}>aus E-Mail: {a.email.betreff || "(ohne Betreff)"}</Verweis>
          </div>
        )}
        {a.zugeordnet && <span className="mt-0.5 block text-xs text-gedaempft">{a.zugeordnet} zugeordnet</span>}
        {a.beschreibung && <Klapptext text={a.beschreibung} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
      </Zelle>
      {mitOrt && (
        <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">
          <Verweis href={ortHref(a)}>{ortText(a)}</Verweis>
        </Zelle>
      )}
      <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">{a.kategorie || "–"}</Zelle>
      <Zelle className="hidden align-top text-gedaempft @6xl:table-cell">{a.zustaendig ?? "–"}</Zelle>
      <Zelle className={cn(spalte("aufgaben", "faellig"), "align-top whitespace-nowrap tabular-nums")}>
        {formatiereDatum(a.faelligAm) || "–"}
        {a.erledigtAm && <span className="block text-xs text-gedaempft">erledigt {formatiereDatum(a.erledigtAm)}</span>}
      </Zelle>
      <Zelle className={cn(KARTE_UNTEN, "align-top")}>
        {b ? (
          <StatusAuswahl key={`${a.id}-${b.version}`} id={a.id} version={b.version} status={a.status} titel={a.titel} />
        ) : (
          <Abzeichen ton={STATUS_TON[a.status]}>{STATUS_BEZEICHNUNG[a.status]}</Abzeichen>
        )}
      </Zelle>
      {aktionen && (
        <Zelle className={AKTIONS_ZELLE}>
          <ZeilenAktionen name={`Aufgabe „${a.titel}“`}>
            {b && optionen && (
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
                werte={aufgabeWerte({ ...a, ...b })}
                versteckt={{ id: a.id, baseVersion: String(b.version) }}
              />
            )}
            {loeschen && (
              <LoeschenDialog
                knopf={`Aufgabe „${a.titel}“ löschen`}
                nurIcon
                was="Aufgabe"
                aktion={loescheAufgabeAktion}
                id={a.id}
                text={`„${a.titel}“ wird gelöscht. Das lässt sich nicht rückgängig machen.${a.hinweis ?? ""}`}
              />
            )}
          </ZeilenAktionen>
        </Zelle>
      )}
    </Zeile>
  );
}

export function AufgabenTabelle({ aufgaben, optionen, heute, schreiben, loeschen, mitOrt, grenze }: { aufgaben: TabellenAufgabe[]; optionen: AufgabenOptionen | null; heute: Date; schreiben: boolean; loeschen: boolean; mitOrt: boolean; grenze?: number }) {
  const aktionen = schreiben || loeschen;
  return (
    <KurzTabelle
      className="karten-spaet"
      grenze={grenze}
      kopf={
        <tr>
          <KopfZelle>Aufgabe</KopfZelle>
          {mitOrt && <KopfZelle className={spalte("aufgaben", "ort")}>Ort</KopfZelle>}
          <KopfZelle className={spalte("aufgaben", "kategorie")}>Kategorie</KopfZelle>
          <KopfZelle className={spalte("aufgaben", "zustaendig")}>Zuständig</KopfZelle>
          <KopfZelle className={spalte("aufgaben", "faellig")}>Fällig</KopfZelle>
          <KopfZelle>Status</KopfZelle>
          {aktionen && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      }
      zeilen={aufgaben.map((a) => (
        <AufgabenTabellenZeile key={a.id} a={a} optionen={optionen} heute={heute} loeschen={loeschen} mitOrt={mitOrt} aktionen={aktionen} />
      ))}
    />
  );
}
