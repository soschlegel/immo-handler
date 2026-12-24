import { Wrench } from "lucide-react";
import Link from "next/link";
import { ortTeile, ortText } from "@/components/finanzen/felder";
import { Abzeichen } from "@/components/ui/abzeichen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { OrtName } from "@/components/ui/ort-name";
import { KARTE_UNTEN, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { DRINGLICHKEIT_TEXT, SCHADEN_KATEGORIE_TEXT, SCHADEN_STATUS_TEXT } from "@/lib/schaeden/arten";
import { istAbgeschlossen, istMietermeldung, terminText } from "@/lib/schaeden/regeln";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { SchadenZeile } from "@/server/dienste/schaeden";
import { DRINGLICHKEIT_TON, STATUS_TON } from "./felder";

/** Dringlichkeit („normal“ ohne Abzeichen, um die Liste ruhig zu halten; an Abgeschlossenem ohne Farbe) und Herkunft. */
export function SchadenAbzeichen({ s }: { s: Pick<SchadenZeile, "dringlichkeit" | "status" | "gemeldetVon"> }) {
  return (
    <>
      {s.dringlichkeit !== "NORMAL" && <Abzeichen ton={istAbgeschlossen(s.status) ? "neutral" : DRINGLICHKEIT_TON[s.dringlichkeit]}>{DRINGLICHKEIT_TEXT[s.dringlichkeit]}</Abzeichen>}
      {istMietermeldung(s) && <Abzeichen>vom Mieter</Abzeichen>}
    </>
  );
}

export function SchaedenListe({ schaeden, mitOrt = false, leerText }: { schaeden: SchadenZeile[]; mitOrt?: boolean; leerText: string }) {
  if (schaeden.length === 0) return <LeererZustand kompakt icon={Wrench} titel={leerText} />;
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Schaden</KopfZelle>
          {mitOrt && <KopfZelle className={spalte("schaeden", "ort")}>Ort</KopfZelle>}
          <KopfZelle className={spalte("schaeden", "handwerker")}>Handwerker</KopfZelle>
          <KopfZelle className={spalte("schaeden", "termin")}>Termin</KopfZelle>
          <KopfZelle className={spalte("schaeden", "gemeldet")}>Gemeldet</KopfZelle>
          <KopfZelle>Status</KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {schaeden.map((s) => {
          const handwerker = s.kontakt && (s.kontakt.firma || kontaktAnzeigeName(s.kontakt));
          return (
            <Zeile key={s.id}>
              <Zelle className="w-full max-w-0 align-top @6xl:w-auto @6xl:max-w-none">
                <Link href={`/schaeden/${s.id}`} className="block font-medium break-words underline-offset-4 hover:text-akzent hover:underline">
                  {s.titel}
                </Link>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
                  <SchadenAbzeichen s={s} />
                </span>
                <span className="mt-0.5 block text-xs break-words text-gedaempft">{[SCHADEN_KATEGORIE_TEXT[s.kategorie], s.raum].filter(Boolean).join(" · ")}</span>
                {mitOrt && (
                  <span className={cn(stattSpalte("schaeden", "ort"), "mt-0.5 block text-xs text-gedaempft")}>
                    <OrtName {...ortTeile(s)} />
                  </span>
                )}
                {(handwerker || s.terminAm) && (
                  <span className={cn(stattSpalte("schaeden", "handwerker"), "mt-0.5 block text-xs break-words text-gedaempft")}>{[handwerker, s.terminAm && `Termin ${terminText(s)}`].filter(Boolean).join(" · ")}</span>
                )}
                <span className={cn(stattSpalte("schaeden", "gemeldet"), "mt-0.5 block text-xs text-gedaempft tabular-nums")}>gemeldet {formatiereDatum(s.gemeldetAm)}</span>
              </Zelle>
              {mitOrt && <Zelle className={cn(spalte("schaeden", "ort"), "min-w-44 align-top text-gedaempft")}>{ortText(s)}</Zelle>}
              <Zelle className={cn(spalte("schaeden", "handwerker"), "align-top text-gedaempft")}>{handwerker || "–"}</Zelle>
              <Zelle className={cn(spalte("schaeden", "termin"), "align-top text-gedaempft tabular-nums")}>{terminText(s) || "–"}</Zelle>
              <Zelle className={cn(spalte("schaeden", "gemeldet"), "align-top whitespace-nowrap tabular-nums")}>{formatiereDatum(s.gemeldetAm)}</Zelle>
              <Zelle className={cn(KARTE_UNTEN, "align-top")}>
                <Abzeichen ton={STATUS_TON[s.status]}>{SCHADEN_STATUS_TEXT[s.status]}</Abzeichen>
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
