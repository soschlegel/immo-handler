import { KeyRound } from "lucide-react";
import { besichtigungText } from "@/components/interessenten/felder";
import { Abzeichen } from "@/components/ui/abzeichen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KARTE_UNTEN, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenLink } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { STAND_TEXT } from "@/lib/interessenten/arten";
import { angebotKurz } from "@/lib/neuvermietung/angebot";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { NeuvermietungZeile } from "@/server/dienste/neuvermietungen";

/** „2 Anfrage · 1 will anmieten“; ohne Interessenten bzw. nach dem Löschen die Zahl der Anfragen */
export function staendeText(n: Pick<NeuvermietungZeile, "staende" | "anfragen">): string {
  if (n.staende.length) return n.staende.map((s) => `${s.anzahl} ${STAND_TEXT[s.stand]}`).join(" · ");
  return n.anfragen ? `${n.anfragen} ${n.anfragen === 1 ? "Anfrage" : "Anfragen"}, gelöscht` : "noch keine Interessenten";
}

export function NeuvermietungAbzeichen({ n }: { n: Pick<NeuvermietungZeile, "offen" | "abschluss"> }) {
  if (n.offen) return <Abzeichen ton="akzent">offen</Abzeichen>;
  return n.abschluss === "VERMIETET" ? <Abzeichen ton="erfolg">vermietet</Abzeichen> : <Abzeichen ton="neutral">ohne Vermietung beendet</Abzeichen>;
}

export const zeitraumNeuvermietung = (n: Pick<NeuvermietungZeile, "begonnenAm" | "abgeschlossenAm">) => (n.abgeschlossenAm ? `${formatiereDatum(n.begonnenAm)} – ${formatiereDatum(n.abgeschlossenAm)}` : `seit ${formatiereDatum(n.begonnenAm)}`);

/** Neuvermietungen als Tabelle bzw. Karten; die ganze Zeile führt zum Vorgang. */
export function NeuvermietungenListe({ neuvermietungen, leerText, leerHinweis }: { neuvermietungen: NeuvermietungZeile[]; leerText: string; leerHinweis?: string }) {
  if (neuvermietungen.length === 0) return <LeererZustand icon={KeyRound} titel={leerText} text={leerHinweis} />;
  const klein = "mt-0.5 block text-xs break-words text-gedaempft";
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Einheit</KopfZelle>
          <KopfZelle className={spalte("neuvermietungen", "angebot")}>Angebot</KopfZelle>
          <KopfZelle className={spalte("neuvermietungen", "interessenten")}>Interessenten</KopfZelle>
          <KopfZelle className={spalte("neuvermietungen", "besichtigung")}>Nächste Besichtigung</KopfZelle>
          <KopfZelle className={spalte("neuvermietungen", "zeitraum")}>Zeitraum</KopfZelle>
          <KopfZelle>Zustand</KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {neuvermietungen.map((n) => {
          const termin = n.naechsteBesichtigung ? besichtigungText(n.naechsteBesichtigung) : "";
          return (
            <Zeile key={n.id}>
              <Zelle className="w-full max-w-0 align-top @6xl:w-auto @6xl:max-w-none">
                <ZeilenLink href={`/neuvermietungen/${n.id}`}>{`${n.wohnung.wohnobjekt.name} · ${n.wohnung.bezeichnung}`}</ZeilenLink>
                <span className={cn(stattSpalte("neuvermietungen", "angebot"), klein)}>{angebotKurz(n)}</span>
                <span className={cn(stattSpalte("neuvermietungen", "interessenten"), klein)}>{staendeText(n)}</span>
                {termin && <span className={cn(stattSpalte("neuvermietungen", "besichtigung"), klein)}>Nächste Besichtigung {termin}</span>}
                <span className={cn(stattSpalte("neuvermietungen", "zeitraum"), klein)}>{zeitraumNeuvermietung(n)}</span>
              </Zelle>
              <Zelle className={cn(spalte("neuvermietungen", "angebot"), "min-w-64 align-top")}>{angebotKurz(n)}</Zelle>
              <Zelle className={cn(spalte("neuvermietungen", "interessenten"), "min-w-48 align-top text-gedaempft")}>{staendeText(n)}</Zelle>
              <Zelle className={cn(spalte("neuvermietungen", "besichtigung"), "align-top text-gedaempft tabular-nums")}>{termin || "–"}</Zelle>
              <Zelle className={cn(spalte("neuvermietungen", "zeitraum"), "align-top whitespace-nowrap text-gedaempft tabular-nums")}>{zeitraumNeuvermietung(n)}</Zelle>
              <Zelle className={cn(KARTE_UNTEN, "align-top")}>
                <NeuvermietungAbzeichen n={n} />
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
