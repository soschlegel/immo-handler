"use client";

// Aufgaben zum Auszug anlegen (Paket „kuendigung“): Vorschläge einzeln abwählbar, Fälligkeit änderbar; schon vorhandene
// stehen als solche da und lassen sich nicht noch einmal anlegen.

import Link from "next/link";
import { useState } from "react";
import { legeAuszugAufgabenAnAktion } from "@/app/(app)/mietverhaeltnisse/kuendigung-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";

export interface AuszugVorschlag {
  schritt: string;
  titel: string;
  beschreibung: string;
  /** JJJJ-MM-TT */
  faelligAm: string;
  /** freiwilliger Schritt: nicht vorausgewählt */
  freiwillig?: boolean;
  /** Id der Aufgabe, die den Schritt schon abdeckt */
  vorhandenId: string | null;
}

function Zeile({ v, i }: { v: AuszugVorschlag; i: number }) {
  const [an, setAn] = useState(!v.freiwillig);
  return (
    <li className="flex flex-col gap-2 px-3 py-2.5 @md:flex-row @md:items-start" data-schritt={v.schritt}>
      <label className="flex min-w-0 flex-1 items-start gap-2.5">
        {v.vorhandenId ? (
          <span className="mt-0.5 size-4 shrink-0 text-center text-erfolg" aria-hidden>
            ✓
          </span>
        ) : (
          <>
            <input type="hidden" name={`aufgaben.${i}.schritt`} value={v.schritt} />
            <input type="checkbox" name={`aufgaben.${i}.an`} value="ja" checked={an} onChange={(e) => setAn(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
          </>
        )}
        <span className="min-w-0">
          <span className="font-medium">{v.titel}</span>
          <span className="block text-xs text-gedaempft">{v.beschreibung}</span>
        </span>
      </label>
      {v.vorhandenId ? (
        <Link href={`/aufgaben?formular=aufgabe:${v.vorhandenId}`} className="shrink-0 text-xs text-akzent underline-offset-4 hover:underline">
          schon angelegt
        </Link>
      ) : (
        <span className="shrink-0 pl-6.5 @md:pl-0">
          <Eingabefeld type="date" name={`aufgaben.${i}.faelligAm`} defaultValue={v.faelligAm} disabled={!an} aria-label={`Fällig: ${v.titel}`} />
        </span>
      )}
    </li>
  );
}

export function AuszugAufgabenDialog({ mietverhaeltnisId, ende, vorschlaege, primaer = false }: { mietverhaeltnisId: string; ende: string; vorschlaege: AuszugVorschlag[]; primaer?: boolean }) {
  return (
    <FormularDialog
      adresse="auszug-aufgaben"
      mindestens="mittel"
      knopf="Aufgaben zum Auszug"
      knopfVariante={primaer ? "primaer" : "sekundaer"}
      icon="plus"
      titel="Aufgaben zum Auszug anlegen"
      beschreibung={`Vorschläge zum Mietende am ${ende}. Die Fälligkeiten sind Vorgaben der App; nur bei den Nebenkosten ist es das Ende der gesetzlichen Abrechnungsfrist.`}
      aktion={legeAuszugAufgabenAnAktion}
      felder={[]}
      versteckt={{ mietverhaeltnisId }}
      absenden="Anlegen"
      zusatz={() => (
        <ul className="@container divide-y divide-rand rounded-lg border border-rand text-sm" aria-label="Vorgeschlagene Aufgaben">
          {vorschlaege.map((v, i) => (
            <Zeile key={v.schritt} v={v} i={i} />
          ))}
        </ul>
      )}
    />
  );
}
