import { ChevronLeft, ChevronRight, History } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { cn } from "@/lib/cn";
import { auditAdresse } from "@/server/dienste/audit-filter";
import type { AuditSeite, AuditZeile } from "@/server/dienste/audit-ansicht";

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "medium" });

const AKTIONEN: Record<string, { text: string; ton: AbzeichenTon }> = {
  anlegen: { text: "Angelegt", ton: "erfolg" },
  aendern: { text: "Geändert", ton: "akzent" },
  beenden: { text: "Beendet", ton: "akzent" },
  loeschen: { text: "Gelöscht", ton: "fehler" },
  widerrufen: { text: "Widerrufen", ton: "warnung" },
  einladen: { text: "Eingeladen", ton: "erfolg" },
  "rolle-aendern": { text: "Rolle geändert", ton: "akzent" },
  aussperren: { text: "Ausgesperrt", ton: "fehler" },
  "test-anmeldung": { text: "Test-Anmeldung", ton: "neutral" },
  abrufen: { text: "Abgerufen", ton: "neutral" },
  "eingang-aufraeumen": { text: "Eingang aufgeräumt", ton: "neutral" },
};

const OBJEKTARTEN: Record<string, string> = {
  Mietverhaeltnis: "Mietverhältnis",
  ApiKey: "API-Key",
  User: "Person",
  Email: "E-Mail",
  EmailRegel: "E-Mail-Regel",
  EingangsDatei: "Eingang",
  GmailVerbindung: "Gmail-Verbindung",
  KiEndpunkt: "KI-Endpunkt",
};

const KANAL_TEXT = { WEB: "Web", KEY: "API-Key", SYSTEM: "System" } as const;

const aktionText = (a: string) => AKTIONEN[a]?.text ?? a;
const artText = (a: string) => OBJEKTARTEN[a] ?? a;

const BESCHRIFTUNG = "mb-1 block text-xs font-medium text-gedaempft";

function Filter({ seite }: { seite: AuditSeite }) {
  const f = seite.filter;
  const o = seite.optionen;
  return (
    <form method="get" action="/einstellungen/audit" className="rounded-xl border border-rand bg-flaeche p-4 shadow-karte">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <div>
          <label htmlFor="audit-von" className={BESCHRIFTUNG}>
            Von
          </label>
          <Eingabefeld id="audit-von" type="date" name="von" defaultValue={f.von ?? ""} />
        </div>
        <div>
          <label htmlFor="audit-bis" className={BESCHRIFTUNG}>
            Bis
          </label>
          <Eingabefeld id="audit-bis" type="date" name="bis" defaultValue={f.bis ?? ""} />
        </div>
        <div className="col-span-2 md:col-span-1">
          <label htmlFor="audit-person" className={BESCHRIFTUNG}>
            Person
          </label>
          <Auswahl
            id="audit-person"
            name="person"
            leer="Alle"
            defaultValue={f.nutzerId ?? ""}
            optionen={o.personen.map((p) => ({ wert: p.id, text: p.anzeige }))}
          />
        </div>
        <div>
          <label htmlFor="audit-kanal" className={BESCHRIFTUNG}>
            Kanal
          </label>
          <Auswahl
            id="audit-kanal"
            name="kanal"
            leer="Alle"
            defaultValue={f.kanal ?? ""}
            optionen={[
              { wert: "WEB", text: KANAL_TEXT.WEB },
              { wert: "KEY", text: KANAL_TEXT.KEY },
              { wert: "SYSTEM", text: KANAL_TEXT.SYSTEM },
            ]}
          />
        </div>
        <div>
          <label htmlFor="audit-art" className={BESCHRIFTUNG}>
            Objektart
          </label>
          <Auswahl
            id="audit-art"
            name="objektArt"
            leer="Alle"
            defaultValue={f.objektArt ?? ""}
            optionen={o.objektArten.map((a) => ({ wert: a, text: artText(a) }))}
          />
        </div>
        <div className="col-span-2 md:col-span-1">
          <label htmlFor="audit-aktion" className={BESCHRIFTUNG}>
            Aktion
          </label>
          <Auswahl
            id="audit-aktion"
            name="aktion"
            leer="Alle"
            defaultValue={f.aktion ?? ""}
            optionen={o.aktionen.map((a) => ({ wert: a, text: aktionText(a) }))}
          />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <Link href="/einstellungen/audit" className={buttonKlassen("geist", "klein")}>
          Filter zurücksetzen
        </Link>
        <Button type="submit" groesse="klein">
          Anwenden
        </Button>
      </div>
    </form>
  );
}

function Eintrag({ e }: { e: AuditZeile }) {
  const aktion = AKTIONEN[e.aktion];
  const objekt = `${artText(e.objektArt)} ${e.objektId}`;
  return (
    <li className="grid gap-x-4 gap-y-1.5 px-4 py-3 text-sm lg:grid-cols-[12rem_15rem_minmax(0,1fr)]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 lg:flex-col lg:items-start">
        <time dateTime={e.zeitpunkt.toISOString()} className="tabular-nums text-gedaempft">
          {ZEIT.format(e.zeitpunkt)}
        </time>
        <Abzeichen ton={e.kanal === "KEY" ? "akzent" : "neutral"}>
          {e.kanal === "KEY" ? `API-Key ${e.keyPraefix ?? ""}…` : KANAL_TEXT[e.kanal]}
        </Abzeichen>
      </div>
      <div className="min-w-0 break-words">{e.person ? (
          e.person.anzeige
        ) : (
          <span className="text-gedaempft">{e.kanal === "SYSTEM" ? "Hintergrundjob" : "ohne Person"}</span>
        )}</div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Abzeichen ton={aktion?.ton ?? "neutral"}>{aktionText(e.aktion)}</Abzeichen>
          {e.link ? (
            <Link href={e.link} className="min-w-0 break-all underline underline-offset-4 hover:text-akzent">
              {objekt}
            </Link>
          ) : (
            <span className="min-w-0 break-all text-gedaempft">{objekt}</span>
          )}
        </div>
        {e.details.length > 0 && (
          <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
            {e.details.map((d) => (
              <div key={d.schluessel} className="contents">
                <dt className="text-gedaempft">{d.schluessel}</dt>
                <dd className="break-words">{d.wert}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  );
}

function Blaettern({ seite }: { seite: AuditSeite }) {
  const { filter, seiten } = seite;
  if (seiten <= 1) return null;
  const knopf = (ziel: number, inhalt: ReactNode, label: string) => {
    const aus = ziel < 1 || ziel > seiten;
    return aus ? (
      <span aria-disabled className={cn(buttonKlassen("sekundaer", "klein"), "pointer-events-none opacity-50")}>
        {inhalt}
      </span>
    ) : (
      <Link href={`/einstellungen/audit${auditAdresse(filter, ziel)}`} aria-label={label} className={buttonKlassen("sekundaer", "klein")}>
        {inhalt}
      </Link>
    );
  };
  return (
    <nav aria-label="Seiten" className="flex items-center justify-between gap-2">
      {knopf(filter.seite - 1, <><ChevronLeft aria-hidden /> Neuere</>, "Vorherige Seite (neuere Einträge)")}
      <span className="text-sm text-gedaempft tabular-nums">
        Seite {filter.seite} von {seiten}
      </span>
      {knopf(filter.seite + 1, <>Ältere <ChevronRight aria-hidden /></>, "Nächste Seite (ältere Einträge)")}
    </nav>
  );
}

/** Filter, Einträge (neueste zuerst) und Blättern. */
export function AuditListe({ seite }: { seite: AuditSeite }) {
  const gefiltert = Object.keys(seite.filter).some((k) => k !== "seite");
  return (
    <div className="flex flex-col gap-4">
      <Filter seite={seite} />
      <p className="text-sm text-gedaempft" aria-live="polite">
        {seite.gesamt === 1 ? "1 Eintrag" : `${seite.gesamt.toLocaleString("de-DE")} Einträge`}
        {gefiltert ? " mit diesen Filtern" : ""}
      </p>
      {seite.eintraege.length === 0 ? (
        <LeererZustand
          icon={History}
          titel="Keine Einträge"
          text={gefiltert ? "Mit diesen Filtern gibt es keine Einträge." : "Noch wurde nichts geändert."}
        />
      ) : (
        <ol className="divide-y divide-rand overflow-hidden rounded-xl border border-rand bg-flaeche shadow-karte">
          {seite.eintraege.map((e) => (
            <Eintrag key={e.id} e={e} />
          ))}
        </ol>
      )}
      <Blaettern seite={seite} />
    </div>
  );
}
