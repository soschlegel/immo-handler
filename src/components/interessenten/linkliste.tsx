import { Link2 } from "lucide-react";
import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { KARTE_UNTEN, KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenLink } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { formularName, mitFormular } from "@/lib/formular/adresse";
import { PHASE_TEXT } from "@/lib/interessenten/arten";
import { ablaufText } from "@/lib/interessenten/link";
import { interessentName } from "@/lib/interessenten/regeln";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { LinkStatus, LinkZeile } from "@/server/dienste/interessenten-linkliste";
import { LinkAktionen, PinAbzeichen, pinText } from "./link-aktionen";

const STATUS: Record<Exclude<LinkStatus, "gueltig">, string> = { abgelaufen: "abgelaufen", widerrufen: "widerrufen", beendet: "gilt nicht mehr" };
const zeit = (d: Date) => `${formatiereZeitpunkt(d)} Uhr`;

/** Wo der Link entstanden ist: Dort lässt er sich neu erzeugen. */
const vorgang = (l: LinkZeile) => (l.neuvermietungId ? `/neuvermietungen/${l.neuvermietungId}` : einheitReiterHref(l.wohnungId, "vermietung"));
const herkunft = (l: LinkZeile) => (l.interessentId ? `/interessenten/${l.interessentId}` : vorgang(l));
const neuErzeugen = (l: LinkZeile) =>
  l.interessentId ? `/interessenten/${l.interessentId}${mitFormular("", formularName(`interessentenlink-${l.phase.toLowerCase()}`))}` : `/neuvermietungen/${l.neuvermietungId}${mitFormular("", "offenerlink-neu")}`;

function ablauf(l: LinkZeile, jetzt: Date): string {
  if (l.status === "widerrufen" && l.widerrufenAm) return `widerrufen am ${zeit(l.widerrufenAm)}`;
  if (l.status === "abgelaufen") return `abgelaufen am ${zeit(l.laeuftAbAm)}`;
  if (l.status === "beendet") return "passt nicht mehr zum Stand";
  return ablaufText(l.laeuftAbAm, jetzt);
}

function eingang(l: LinkZeile): string {
  const n = l.speicherungen;
  if (!l.interessentId) return n === 0 ? "noch keine Anfrage" : `${n} ${n === 1 ? "Anfrage" : "Anfragen"}`;
  const nachweise = l.nachweise > 0 ? ", Nachweise vorhanden" : "";
  return l.angabenAm ? `${zeit(l.angabenAm)} (${n}×)${nachweise}` : `noch nichts${nachweise}`;
}

/** Einladungslinks als Tabelle bzw. Karten; ohne `mitOrt` an der Einheit selbst. */
export function LinkListe({ links, jetzt, mitOrt = false, leerText, grenze }: { links: LinkZeile[]; jetzt: Date; mitOrt?: boolean; leerText: string; grenze?: number }) {
  if (links.length === 0) return <LeererZustand kompakt icon={Link2} titel={leerText} />;
  return (
    <KurzTabelle
      grenze={grenze}
      kopf={
        <tr>
          <KopfZelle>Für</KopfZelle>
          {mitOrt && <KopfZelle className={spalte("einladungslinks", "ort")}>Neuvermietung</KopfZelle>}
          <KopfZelle className={spalte("einladungslinks", "ablauf")}>Gültigkeit</KopfZelle>
          <KopfZelle className={spalte("einladungslinks", "geoeffnet")}>Zuletzt geöffnet</KopfZelle>
          <KopfZelle className={spalte("einladungslinks", "gespeichert")}>Eingegangen</KopfZelle>
          <KopfZelle className={spalte("einladungslinks", "erzeugt")}>Erzeugt</KopfZelle>
          <KopfZelle>
            <span className="sr-only">Aktionen</span>
          </KopfZelle>
        </tr>
      }
      zeilen={links.map((l) => {
          const ort = `${l.wohnung.wohnobjekt.name} · ${l.wohnung.bezeichnung}`;
          const seit = l.neuvermietung && (l.neuvermietung.abgeschlossenAm ? `abgeschlossen am ${formatiereDatum(l.neuvermietung.abgeschlossenAm)}` : `seit ${formatiereDatum(l.neuvermietung.begonnenAm)}`);
          const geoeffnet = l.zuletztGeoeffnetAm ? zeit(l.zuletztGeoeffnetAm) : "noch nie";
          const erzeugt = `${zeit(l.erstelltAm)}${l.erstelltVon ? ` von ${l.erstelltVon}` : ""}`;
          const klein = "mt-0.5 block text-xs break-words text-gedaempft";
          return (
            <Zeile key={l.id} data-link={l.id}>
              <Zelle className="w-full max-w-0 align-top @6xl:w-auto @6xl:max-w-none">
                <ZeilenLink href={herkunft(l)}>{l.interessentId ? interessentName(l.personen) : "Offener Link"}</ZeilenLink>
                <span className={klein}>{PHASE_TEXT[l.phase].titel}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 empty:hidden">
                  {l.status !== "gueltig" && <Abzeichen ton="neutral">{STATUS[l.status]}</Abzeichen>}
                  <PinAbzeichen l={l} />
                </span>
                {pinText(l) && <span className={klein}>{pinText(l)}</span>}
                {mitOrt && <span className={cn(stattSpalte("einladungslinks", "ort"), klein)}>{`${ort}${seit ? `, ${seit}` : ""}`}</span>}
                <span className={cn(stattSpalte("einladungslinks", "ablauf"), klein)}>{ablauf(l, jetzt)}</span>
                <span className={cn(stattSpalte("einladungslinks", "geoeffnet"), klein)}>Zuletzt geöffnet: {geoeffnet}</span>
                <span className={cn(stattSpalte("einladungslinks", "gespeichert"), klein)}>Eingegangen: {eingang(l)}</span>
                <span className={cn(stattSpalte("einladungslinks", "erzeugt"), klein)}>Erzeugt: {erzeugt}</span>
              </Zelle>
              {mitOrt && <Zelle className={cn(spalte("einladungslinks", "ort"), "min-w-40 align-top text-gedaempft")}>{ort}{seit && <span className="block text-xs">{seit}</span>}</Zelle>}
              <Zelle className={cn(spalte("einladungslinks", "ablauf"), "align-top whitespace-nowrap")}>
                {ablauf(l, jetzt)}
                {l.status === "gueltig" && <span className="block text-xs text-gedaempft">{zeit(l.laeuftAbAm)}</span>}
              </Zelle>
              <Zelle className={cn(spalte("einladungslinks", "geoeffnet"), "align-top text-gedaempft")}>{geoeffnet}</Zelle>
              <Zelle className={cn(spalte("einladungslinks", "gespeichert"), "align-top text-gedaempft")}>{eingang(l)}</Zelle>
              <Zelle className={cn(spalte("einladungslinks", "erzeugt"), "align-top text-gedaempft")}>{erzeugt}</Zelle>
              <Zelle className={cn(KARTE_UNTEN, "align-top @3xl:min-w-80")}>
                {l.darfAendern && (
                  <span className="flex flex-wrap items-center gap-1.5 @lg:justify-end">
                    {l.status === "gueltig" && <LinkAktionen l={l} offen={!l.interessentId} />}
                    {l.status !== "beendet" && !l.neuvermietung?.abgeschlossenAm && (
                      <Link href={neuErzeugen(l)} className={buttonKlassen("geist", "klein")}>
                        Neuen Link erzeugen
                      </Link>
                    )}
                  </span>
                )}
              </Zelle>
            </Zeile>
          );
        })}
    />
  );
}
