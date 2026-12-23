import { CheckCircle2, ChevronRight, ListChecks } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { AktionsKnopf } from "@/components/einrichtung/aktions-knopf";
import { ErsteSchritteListe } from "@/components/einrichtung/erste-schritte";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { ausgewogeneSpalten } from "@/lib/ausgewogene-spalten";
import { fortschrittText, type PruefungsStand } from "@/lib/einrichtung/auswertung";
import { WICHTIGKEIT_TEXT } from "@/lib/einrichtung/pruefungen";
import type { Fund, Wichtigkeit } from "@/lib/einrichtung/typen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { holeEinrichtung, ladeErsteSchritte } from "@/server/dienste/einrichtung";
import { ohneAnlegenText } from "@/lib/einrichtung/leere-seite";
import { blendePruefungAusAktion, blendePruefungEinAktion } from "./aktionen";

export const metadata: Metadata = { title: "Einrichten" };

const TON: Record<Wichtigkeit, AbzeichenTon> = { noetig: "warnung", empfohlen: "akzent", moeglich: "neutral" };
/** So viele Einträge stehen offen da; der Rest (vollständig) unter „Alle … anzeigen“. */
const SICHTBAR = 3;

function EintragZeile({ f }: { f: Fund }) {
  return (
    <li>
      <Link href={f.eintrag.href} className="group flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-flaeche-2/50 sm:px-5">
        <span className="min-w-0">
          <span className="block font-medium break-words group-hover:underline group-hover:underline-offset-4">{f.eintrag.titel}</span>
          {f.eintrag.zusatz && <span className="block text-xs text-gedaempft">{f.eintrag.zusatz}</span>}
        </span>
        <ChevronRight className="size-4 shrink-0 text-gedaempft" aria-hidden />
      </Link>
    </li>
  );
}

function PruefungBlock({ p, schreiben }: { p: PruefungsStand; schreiben: boolean }) {
  const offen = p.funde.length > 0;
  return (
    <li data-pruefung={p.id} data-offen={offen ? "ja" : "nein"} className="py-1">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-4 pt-3 sm:px-5">
        <div className="min-w-0 flex-[1_1_14rem]">
          <p className={offen ? "flex flex-wrap items-center gap-2 text-sm font-semibold" : "flex items-start gap-2 text-sm"}>
            {offen ? null : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-erfolg" aria-hidden />}
            <span className={offen ? undefined : "font-medium text-gedaempft"}>
              {offen ? `${p.titel} (${p.funde.length})` : p.erledigt}
            </span>
            {offen && <Abzeichen ton={TON[p.wichtigkeit]}>{WICHTIGKEIT_TEXT[p.wichtigkeit]}</Abzeichen>}
            {!offen && <span className="sr-only">erledigt</span>}
          </p>
          {offen && <p className="mt-0.5 text-xs text-gedaempft">{p.nutzen}</p>}
        </div>
        {schreiben && offen && (
          <AktionsKnopf aktion={blendePruefungAusAktion} felder={{ pruefung: p.id }} text="Brauche ich nicht" label={`„${p.titel}“ ausblenden`} symbol="aus" rueckmeldung="Ausgeblendet" />
        )}
      </div>
      {offen && (
        <>
          <ul className="mt-1 divide-y divide-rand">
            {p.funde.slice(0, SICHTBAR).map((f) => (
              <EintragZeile key={f.schluessel} f={f} />
            ))}
          </ul>
          {p.funde.length > SICHTBAR && (
            <details suppressHydrationWarning className="group/alle">
              <summary className="cursor-pointer list-none px-4 py-2 text-sm font-medium text-akzent hover:underline sm:px-5 [&::-webkit-details-marker]:hidden">
                <span className="group-open/alle:hidden">Alle {p.funde.length} anzeigen</span>
                <span className="hidden group-open/alle:inline">Weniger anzeigen</span>
              </summary>
              <ul className="divide-y divide-rand border-t border-rand">
                {p.funde.slice(SICHTBAR).map((f) => (
                  <EintragZeile key={f.schluessel} f={f} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </li>
  );
}

/** Geschätzte Höhe einer Karte (px): erledigte Prüfung eine Zeile, offene mit Erklärung und den ersten Einträgen. */
function kartenHoehe(pruefungen: PruefungsStand[]): number {
  return pruefungen.reduce((summe, p) => summe + (p.funde.length === 0 ? 44 : 110 + Math.min(p.funde.length, SICHTBAR) * 44 + (p.funde.length > SICHTBAR ? 36 : 0)), 80);
}

/** Einrichten (Paket „einstieg“): Fortschritt, erster Tag und die Liste „Was noch fehlt“ nach Bereichen. */
export default async function EinrichtenSeite() {
  const akteur = await akteurFuerSeite();
  const [e, start] = await Promise.all([holeEinrichtung(akteur), ladeErsteSchritte(akteur)]);
  // Paket „einstieg2“: ohne Wohnobjekt nicht „7 von 7 erledigt“ melden; ohne Recht zum Anlegen erklären statt der Schritte.
  const ohneObjekt = e.ersteSchritte.schritte.find((x) => x.id === "objekt")?.stand !== "erledigt";
  const ohneAnlegen = ohneAnlegenText(start);
  // Ausblenden ist der eigene Stand der Person (Web-Sitzung, jede Rolle der Verwaltung)
  const ausblenden = akteur.art === "sitzung";
  const anteil = e.fortschritt.gesamt > 0 ? Math.round((e.fortschritt.erledigt / e.fortschritt.gesamt) * 100) : 100;

  // Paket „breitbild2“: auf sehr breiten Monitoren nicht mehr Spalten, als sich gut füllen lassen.
  const spalten = ausgewogeneSpalten([
    ...e.bereiche.map((b) => kartenHoehe(b.pruefungen)),
    ...(e.ausgeblendet.length > 0 ? [100 + e.ausgeblendet.length * 50] : []),
  ]);

  return (
    <>
      <Seitenkopf
        titel="Einrichten"
        beschreibung={
          <>
            Was noch fehlt, damit Abrechnungen, Mietkonto und Steuer-Report stimmen – mit Link direkt zur Stelle, an der
            Sie es nachtragen. Fristen und Termine stehen unter{" "}
            <Link href="/was-steht-an" className="underline underline-offset-4 hover:text-akzent">
              Was steht an
            </Link>
            .
          </>
        }
      />

      <Karte className="mb-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-base font-semibold" data-fortschritt={`${e.fortschritt.erledigt}/${e.fortschritt.gesamt}`} data-ohne-objekt={ohneObjekt ? "ja" : undefined}>
            {ohneObjekt ? "Noch kein Wohnobjekt in Ihrer Sicht" : fortschrittText(e.fortschritt)}
          </p>
          <p className="text-sm text-gedaempft">{e.offen.length === 1 ? "1 offener Eintrag" : `${e.offen.length} offene Einträge`}</p>
        </div>
        {!ohneObjekt && (
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-flaeche-2"
            role="progressbar"
            aria-label="Nötige Punkte erledigt"
            aria-valuemin={0}
            aria-valuemax={e.fortschritt.gesamt}
            aria-valuenow={e.fortschritt.erledigt}
          >
            <div className="h-full rounded-full bg-akzent" style={{ width: `${anteil}%` }} />
          </div>
        )}
        {ohneObjekt && (
          <p className="mt-2 text-sm text-gedaempft">
            Die meisten Prüfungen beginnen mit dem ersten Wohnobjekt – bis dahin ist hier wenig zu prüfen ({fortschrittText(e.fortschritt)}).
          </p>
        )}
      </Karte>

      {!e.ersteSchritte.fertig && ohneAnlegen && ohneObjekt ? (
        <Karte className="mb-6" data-einrichten-ohne-anlegen>
          <KarteKopf titel="Erste Schritte" beschreibung="Bevor es losgeht, fehlt Ihrem Zugang noch etwas." />
          <p className="px-5 py-4 text-sm">{ohneAnlegen}</p>
        </Karte>
      ) : !e.ersteSchritte.fertig && (
        <Karte className="mb-6">
          <KarteKopf titel="Erste Schritte" beschreibung="Der Weg zum ersten Mietkonto – jeder Schritt führt zum passenden Knopf und zurück hierher über „Einrichten“." />
          <div className="p-2 sm:p-3">
            <ErsteSchritteListe schritte={e.ersteSchritte.schritte} naechster={e.ersteSchritte.naechster} />
          </div>
        </Karte>
      )}

      <div className="spalten-breit" style={{ "--anzahl": spalten } as CSSProperties}>
        {e.bereiche.map((b) => (
          <Karte key={b.id} data-bereich={b.id}>
            <KarteKopf titel={b.titel} />
            <ul className="divide-y divide-rand pb-2">
              {b.pruefungen.map((p) => (
                <PruefungBlock key={p.id} p={p} schreiben={ausblenden} />
              ))}
            </ul>
          </Karte>
        ))}

        {e.ausgeblendet.length > 0 && (
          <Karte data-bereich="ausgeblendet">
            <KarteKopf titel="Ausgeblendet" beschreibung="Prüfungen, die Sie nicht brauchen. Sie zählen nicht im Fortschritt und nicht für die Übersicht." />
            <ul className="divide-y divide-rand">
              {e.ausgeblendet.map((p) => (
                <li key={p.id} data-pruefung={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm sm:px-5">
                  <span className="min-w-0">
                    {p.titel}
                    {p.funde.length > 0 && <span className="text-gedaempft"> ({p.funde.length})</span>}
                  </span>
                  {ausblenden && (
                    <AktionsKnopf aktion={blendePruefungEinAktion} felder={{ pruefung: p.id }} text="Wieder einblenden" label={`„${p.titel}“ wieder einblenden`} symbol="ein" rueckmeldung="Wieder eingeblendet" />
                  )}
                </li>
              ))}
            </ul>
          </Karte>
        )}
      </div>

      <p className="mt-8 flex items-center gap-2 text-sm text-gedaempft">
        <ListChecks className="size-4 shrink-0" aria-hidden />
        <span>
          Die Seite erreichen Sie jederzeit über{" "}
          <Link href="/hilfe#erste-schritte" className="font-medium text-akzent underline-offset-4 hover:underline">
            Hilfe › Erste Schritte
          </Link>{" "}
          und Einstellungen › Allgemein.
        </span>
      </p>
    </>
  );
}
