// Karte „Offene Abrechnungen“ der Übersicht (Paket „startseite“): Nebenkostenabrechnungen mit laufender Frist (je Wohnobjekt eine Zeile) und darunter
// die übrigen im Entwurf, erhalten oder versendet. Bis 0.2.123 waren das zwei Karten zum selben Thema. Entfällt ohne Einträge.

import { FristenListe } from "@/components/nebenkosten/fristen-karte";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { ZeilenLink } from "@/components/ui/verweis";
import { AlleLink, KARTEN_ZEILEN, KURZE_KARTE } from "@/components/uebersicht/kurze-karte";
import { cn } from "@/lib/cn";
import type { listeOffeneAbrechnungen } from "@/server/dienste/abrechnungen";
import type { NebenkostenFrist } from "@/server/dienste/nebenkosten-fristen";
import { abrechnungTitel, STATUS } from "./felder";

export function OffeneAbrechnungenKarte({ fristen, uebrige, schreiben, href }: { fristen: NebenkostenFrist[]; uebrige: Awaited<ReturnType<typeof listeOffeneAbrechnungen>>; schreiben: boolean; href: string }) {
  if (fristen.length === 0 && uebrige.liste.length === 0) return null;
  const teile = [fristen.length > 0 && `${fristen.length} mit Frist, noch nicht versendet`, uebrige.gesamt > 0 && `${uebrige.gesamt} im Entwurf, erhalten oder versendet`];
  return (
    <Karte>
      <KarteKopf titel="Offene Abrechnungen" beschreibung={teile.filter(Boolean).join(" · ")} aktionen={<AlleLink href={href} />} />
      {fristen.length > 0 && <FristenListe fristen={fristen} schreiben={schreiben} hoechstens={KARTEN_ZEILEN} className="px-5 py-2 [&_button]:min-h-10 max-lg:[&>li:nth-child(n+4)]:hidden" />}
      {uebrige.liste.length > 0 && (
        <ul className={cn(KURZE_KARTE, fristen.length > 0 && "border-t border-rand")}>
          {uebrige.liste.map((a) => (
            <li key={a.id}>
              <ZeilenLink art="zeile" href={`/abrechnungen/${a.id}`}>
                <span className="min-w-0">
                  <span className="block font-medium">{abrechnungTitel(a)}</span>
                  <span className="block truncate text-xs text-gedaempft">
                    {a.wohnung.wohnobjekt.name} · {a.wohnung.bezeichnung}
                    {a.mietverhaeltnis && ` · an ${a.mietverhaeltnis.mieter.map((m) => m.name).join(", ")}`}
                  </span>
                </span>
                <Abzeichen ton={STATUS[a.status].ton}>{STATUS[a.status].text}</Abzeichen>
              </ZeilenLink>
            </li>
          ))}
        </ul>
      )}
    </Karte>
  );
}
