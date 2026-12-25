import { UserRoundSearch } from "lucide-react";
import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KARTE_UNTEN, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { STAND_TEXT } from "@/lib/interessenten/arten";
import { interessentName } from "@/lib/interessenten/regeln";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { InteressentZeile } from "@/server/dienste/interessenten";
import { besichtigungText, STAND_TON } from "./felder";

const ortText = (i: InteressentZeile) => `${i.wohnung.wohnobjekt.name} · ${i.wohnung.bezeichnung}`;

/** Kennzeichen: neue Eingaben, fällige Löschung. */
export function InteressentAbzeichen({ i, heute }: { i: Pick<InteressentZeile, "neueAngaben" | "loeschen" | "stand">; heute: Date }) {
  return (
    <>
      {i.neueAngaben && <Abzeichen ton="warnung">neue Angaben</Abzeichen>}
      {i.loeschen && i.loeschen.ab.getTime() <= heute.getTime() && <Abzeichen ton="fehler">Löschen fällig</Abzeichen>}
    </>
  );
}

export function InteressentenListe({ interessenten, heute, mitOrt = false, leerText }: { interessenten: InteressentZeile[]; heute: Date; mitOrt?: boolean; leerText: string }) {
  if (interessenten.length === 0) return <LeererZustand kompakt icon={UserRoundSearch} titel={leerText} />;
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Interessent</KopfZelle>
          {mitOrt && <KopfZelle className={spalte("interessenten", "ort")}>Einheit</KopfZelle>}
          <KopfZelle className={spalte("interessenten", "kontakt")}>Kontakt</KopfZelle>
          <KopfZelle className={spalte("interessenten", "besichtigung")}>Besichtigung</KopfZelle>
          <KopfZelle className={spalte("interessenten", "seit")}>Seit</KopfZelle>
          <KopfZelle>Stand</KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {interessenten.map((i) => {
          const p = i.personen[0];
          const kontakt = [p?.telefon, p?.email].filter(Boolean).join(" · ");
          const termin = besichtigungText(i);
          return (
            <Zeile key={i.id}>
              <Zelle className="w-full max-w-0 align-top @6xl:w-auto @6xl:max-w-none">
                <Link href={`/interessenten/${i.id}`} className="block font-medium break-words underline-offset-4 hover:text-akzent hover:underline">
                  {interessentName(i.personen)}
                </Link>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
                  <InteressentAbzeichen i={i} heute={heute} />
                </span>
                {mitOrt && <span className={cn(stattSpalte("interessenten", "ort"), "mt-0.5 block text-xs break-words text-gedaempft")}>{ortText(i)}</span>}
                {kontakt && <span className={cn(stattSpalte("interessenten", "kontakt"), "mt-0.5 block text-xs break-words text-gedaempft")}>{kontakt}</span>}
                {termin && <span className={cn(stattSpalte("interessenten", "besichtigung"), "mt-0.5 block text-xs text-gedaempft")}>Besichtigung {termin}</span>}
                <span className={cn(stattSpalte("interessenten", "seit"), "mt-0.5 block text-xs text-gedaempft tabular-nums")}>seit {formatiereDatum(i.standSeit)}</span>
              </Zelle>
              {mitOrt && <Zelle className={cn(spalte("interessenten", "ort"), "min-w-44 align-top text-gedaempft")}>{ortText(i)}</Zelle>}
              <Zelle className={cn(spalte("interessenten", "kontakt"), "align-top break-words text-gedaempft")}>{kontakt || "–"}</Zelle>
              <Zelle className={cn(spalte("interessenten", "besichtigung"), "align-top text-gedaempft tabular-nums")}>{termin || "–"}</Zelle>
              <Zelle className={cn(spalte("interessenten", "seit"), "align-top whitespace-nowrap tabular-nums")}>{formatiereDatum(i.standSeit)}</Zelle>
              <Zelle className={cn(KARTE_UNTEN, "align-top")}>
                <Abzeichen ton={STAND_TON[i.stand]}>{STAND_TEXT[i.stand]}</Abzeichen>
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
