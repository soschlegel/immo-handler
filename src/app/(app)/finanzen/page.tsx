import { ortsOptionen } from "@/lib/orts-optionen";
import { auchKandidaten, KandidatenFeld, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Download } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EigentuemerFeld } from "@/components/eigentuemer/eigentuemer-feld";
import { BuchungDialog } from "@/components/finanzen/buchung-dialog";
import { BuchungsFilter, type FilterWerte } from "@/components/finanzen/buchungs-filter";
import { BuchungsListe, SummenLeiste } from "@/components/finanzen/buchungs-liste";
import { DarlehenListe } from "@/components/finanzen/darlehen-liste";
import { buchungsOptionen, darlehenFelder, grundsteuerFelder, ortOptionen } from "@/components/finanzen/felder";
import { GrundsteuerListe } from "@/components/finanzen/grundsteuer-liste";
import { SteuerberaterDialog } from "@/components/finanzen/steuerberater-dialog";
import { SteuerReportAnsicht } from "@/components/finanzen/steuer-report-ansicht";
import { SteuerUeberleitung } from "@/components/finanzen/steuer-ueberleitung";
import { ladeUeberleitung } from "@/server/dienste/steuerberater";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { Meldung } from "@/components/ui/meldung";
import { reiterAusSuche } from "@/components/ui/reiter-stil";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { buchungsJahr } from "@/lib/buchungs-jahr";
import { heute as heuteBerechnen } from "@/lib/datum";
import { cn } from "@/lib/cn";
import { filterMarken } from "@/lib/filter-marken";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { darfSchreiben, darfUnterangabeLoeschen } from "@/server/access/regeln";
import { leseBuchungFilter, type BuchungFilter } from "@/server/dienste/buchung-filter";
import { belegBereiche } from "@/server/dienste/belege";
import { kontoStandZuBuchungen, listeBuchungen } from "@/server/dienste/buchungen";
import { buchungsSperrenFuer, herkunftHinweiseFuer } from "@/server/dienste/buchung-sperre";
import { listeDarlehen } from "@/server/dienste/darlehen";
import { eigentuemerFilter } from "@/server/dienste/eigentum";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
import { grundsteuerSperrenFuer, listeGrundsteuer } from "@/server/dienste/grundsteuer";
import { finanzJahre, ladeSteuerReport } from "@/server/dienste/steuer-report";
import { legeBuchungAnAktion, legeDarlehenAnAktion, legeGrundsteuerAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Finanzen" };

// Paket „navigation“: Die Reiter stehen in der Reiterleiste der Hauptnavigation (Buchungen | Darlehen | Grundsteuer |
// Kontoabgleich bzw. Steuer-Report | Jahresmappe); die Adressen `?reiter=` bleiben.
const REITER = ["buchungen", "darlehen", "grundsteuer", "report"] as const;
const KOPF: Record<(typeof REITER)[number], { titel: string; beschreibung: string }> = {
  buchungen: { titel: "Buchungen", beschreibung: "Einnahmen und Ausgaben je Einheit oder Wohnobjekt." },
  darlehen: { titel: "Darlehen", beschreibung: "Darlehen je Einheit oder Wohnobjekt mit Zinsen und Tilgung." },
  grundsteuer: { titel: "Grundsteuer", beschreibung: "Jahresbetrag laut Bescheid je Einheit und Jahr." },
  report: { titel: "Steuer-Report", beschreibung: "Einnahmen und Werbungskosten je Jahr, Objekt und Einheit (Anlage V)." },
};
type Suche = Record<string, string | string[] | undefined>;

function wert(s: Suche, name: string): string {
  const w = s[name];
  return typeof w === "string" ? w.slice(0, 100) : "";
}

export default async function FinanzenSeite({ searchParams }: PageProps<"/finanzen">) {
  const akteur = await akteurFuerSeite();
  const s = (await searchParams) as Suche;
  const heute = heuteBerechnen();
  const reiter = reiterAusSuche(s.reiter, REITER);
  const kandidaten = auchKandidaten(s);
  const schreiben = darfSchreiben(akteur);
  const loeschen = darfUnterangabeLoeschen(akteur);
  const sichtbar = sichtbarFuer(akteur);

  // Paket „navigation“: ohne Angabe im laufenden Jahr, „alle“ bleibt wählbar.
  const jahrWahl = buchungsJahr(
    Object.fromEntries(Object.keys(s).map((k) => [k, wert(s, k)])),
    heute,
  );
  const standardJahr = String(heute.getUTCFullYear());
  const filterWerte: FilterWerte = {
    jahr: jahrWahl,
    ort: wert(s, "ort"),
    art: wert(s, "art"),
    kategorie: wert(s, "kategorie"),
    steuerrelevant: wert(s, "steuerrelevant"),
    beleg: wert(s, "beleg"),
  };
  let filter: BuchungFilter = {};
  let filterFehler: string | null = null;
  try {
    filter = leseBuchungFilter({ ...filterWerte, seite: wert(s, "seite") });
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    filterFehler = `Filter ungültig: ${fehler.message}`;
  }
  const [jahre, eigentuemer, eigFilter] = await Promise.all([
    finanzJahre(akteur, heute),
    listeEigentuemer(akteur),
    eigentuemerFilter(akteur, wert(s, "eigentuemer")),
  ]);
  const reportJahr = jahre.includes(Number(wert(s, "rjahr"))) ? Number(wert(s, "rjahr")) : heute.getUTCFullYear();
  // Filter „Eigentümer“ (Paket „eigentuemer“) für alle Reiter: Orte mit seinem wirksamen Anteil.
  const eigId = eigFilter?.eigentuemer.id ?? "";
  if (eigFilter) filter = { ...filter, eigentum: { wohnungIds: [...eigFilter.wohnungIds], wohnobjektIds: [...eigFilter.objektEintraegeIds] } };
  const zumEigentuemer = (x: { wohnungId: string | null; wohnobjektId?: string | null }) =>
    !eigFilter || (x.wohnungId ? eigFilter.wohnungIds.has(x.wohnungId) : !!x.wohnobjektId && eigFilter.objektEintraegeIds.has(x.wohnobjektId));

  // Nur der geöffnete Reiter wird geladen.
  const leer = Promise.resolve(null);
  const [buchungen, darlehenAlle, grundsteuerAlle, auswahl, report, bereiche] = await Promise.all([
    reiter === "buchungen" ? listeBuchungen(akteur, filter) : leer,
    reiter === "darlehen" ? listeDarlehen(akteur) : Promise.resolve([]),
    reiter === "grundsteuer" ? listeGrundsteuer(akteur) : leer,
    reiter !== "report" ? finanzAuswahl(akteur, undefined, { auchKandidaten: kandidaten }) : leer,
    reiter === "report" ? ladeSteuerReport(akteur, reportJahr, eigId || undefined) : leer,
    // Paket „steuer2“: Objekte für das PDF für den Steuerberater
    reiter === "report" ? belegBereiche(akteur) : leer,
  ]);
  // Paket „sperre“: gebündelt je Seite, nur wenn geändert oder gelöscht werden darf
  const buchungIds = (buchungen?.eintraege ?? []).map((b) => b.id);
  const [sperren, hinweise, grundsteuerSperren] = await Promise.all([
    schreiben || loeschen ? buchungsSperrenFuer(akteur, buchungIds) : {},
    loeschen ? herkunftHinweiseFuer(akteur, buchungIds) : {},
    schreiben || loeschen ? grundsteuerSperrenFuer(akteur, (grundsteuerAlle ?? []).map((g) => g.id)) : {},
  ]);
  const kontoStand = buchungen ? await kontoStandZuBuchungen(akteur, buchungen.eintraege) : undefined;
  // Paket „kaution2“: dieselbe Überleitung wie im PDF für den Steuerberater
  const ueberleitung = report ? await ladeUeberleitung(akteur, { jahr: reportJahr, eigentuemerId: eigId || null }, report) : null;
  const darlehen = darlehenAlle.filter(zumEigentuemer);
  const grundsteuer = (grundsteuerAlle ?? []).filter(zumEigentuemer);
  const orte = auswahl ? ortOptionen(auswahl) : [];
  const optionen = auswahl ? buchungsOptionen(auswahl) : null;
  const wohnungOptionen = ortsOptionen({ objekte: [], wohnungen: auswahl?.wohnungen ?? [] }, { einheitWert: (id) => id });

  const seitenLink = (seite: number) => {
    const p = new URLSearchParams({ reiter: "buchungen" });
    for (const [k, v] of Object.entries(filterWerte)) if (v) p.set(k, v);
    if (!filterWerte.jahr) p.set("jahr", "alle");
    if (eigId) p.set("eigentuemer", eigId);
    if (kandidaten) p.set("kandidaten", "1");
    if (seite > 1) p.set("seite", String(seite));
    return `/finanzen?${p.toString()}`;
  };

  const anlegen = {
    buchungen: optionen && (
      <BuchungDialog
        knopf="Buchung anlegen"
        knopfVariante="primaer"
        icon="plus"
        titel="Buchung anlegen"
        aktion={legeBuchungAnAktion}
        optionen={optionen}
        werte={{}}
        absenden="Anlegen"
      />
    ),
    darlehen: (
      <FormularDialog
        adresse="darlehen-neu"
        knopf="Darlehen anlegen"
        knopfVariante="primaer"
        icon="plus"
        titel="Darlehen anlegen"
        aktion={legeDarlehenAnAktion}
        felder={darlehenFelder(orte)}
        absenden="Anlegen"
      />
    ),
    grundsteuer: (
      <FormularDialog
        adresse="grundsteuer-neu" mindestens="mittel"
        knopf="Grundsteuer anlegen"
        knopfVariante="primaer"
        icon="plus"
        titel="Grundsteuer anlegen"
        beschreibung="Jahresbetrag laut Bescheid, je Einheit und Jahr einmal."
        aktion={legeGrundsteuerAnAktion}
        felder={grundsteuerFelder(wohnungOptionen)}
        werte={{ jahr: String(heute.getUTCFullYear()) }}
        absenden="Anlegen"
      />
    ),
    report: null,
  }[reiter];

  // Filter, die für alle Reiter gelten; am Handy hinter demselben Knopf wie die Filter der Liste (Paket „verdichten“).
  const filterVorweg = (
    <>
      <KandidatenUmschalter pfad="/finanzen" suche={s as Record<string, string | string[] | undefined>} className={cn("self-start sm:-mt-2", reiter === "report" && "mb-4")} />
      {eigentuemer.length > 0 && (
        <form method="get" action="/finanzen" className={cn("flex flex-wrap items-end gap-3", reiter === "report" && "mb-4")} data-testid="finanzen-eigentuemer">
          <input type="hidden" name="reiter" value={reiter} />
          {wert(s, "rjahr") && <input type="hidden" name="rjahr" value={wert(s, "rjahr")} />}
          <KandidatenFeld aktiv={kandidaten} />
          <EigentuemerFeld eigentuemer={eigentuemer} wert={eigId} className="flex min-w-48 flex-col gap-1.5 text-sm font-medium" />
          <button type="submit" className={buttonKlassen("sekundaer", "normal")}>
            Anwenden
          </button>
          {eigFilter && (
            <span className="text-sm text-gedaempft">Buchungen, Darlehen, Grundsteuer und Steuer-Report für {eigFilter.eigentuemer.name}</span>
          )}
        </form>
      )}
    </>
  );
  const vorwegMarken = filterMarken("/finanzen", { reiter, eigentuemer: eigId, kandidaten: kandidaten ? "1" : "" }, [
    !!eigFilter && { name: "eigentuemer", text: `Eigentümer: ${eigFilter.eigentuemer.name}` },
    kandidaten && { name: "kandidaten", text: "auch Kaufkandidaten" },
  ]);

  const buchungenInhalt = buchungen && optionen && (
    <div>
      <BuchungsFilter werte={filterWerte} jahre={jahre} orte={orte} basis="/finanzen" eigentuemer={eigFilter ? { id: eigId, name: eigFilter.eigentuemer.name } : null} kandidaten={kandidaten} standardJahr={standardJahr} vorweg={filterVorweg} />
      {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gedaempft">
          {buchungen.gesamt} {buchungen.gesamt === 1 ? "Buchung" : "Buchungen"}
          {filterWerte.jahr && ` im Jahr ${filterWerte.jahr}`}
          {(Object.entries(filterWerte).some(([k, v]) => k !== "jahr" && v) || eigFilter) && " (gefiltert)"}
        </p>
      </div>
      <SummenLeiste summen={buchungen.summen} className="mb-4" />
      {/* Eigene Grenze (Paket „klicks“): React macht erst Kopf und Filter bereit und danach die 50 Zeilen; ohne sie wartete „Buchung anlegen“ auf
          alle. Die Daten sind schon da, der Ersatz erscheint nicht. */}
      <Suspense fallback={null}>
        <BuchungsListe buchungen={buchungen.eintraege} optionen={optionen} schreiben={schreiben} loeschen={loeschen} sperren={sperren} hinweise={hinweise} kontoStand={kontoStand} mitOrt />
      </Suspense>
      <Seitenwahl seite={buchungen.seite} seiten={buchungen.seiten} href={seitenLink} zeitlich />
    </div>
  );

  const darlehenInhalt = (
    <div>
      <DarlehenListe darlehen={darlehen} heute={heute} schreiben={schreiben} loeschen={loeschen} mitOrt />
    </div>
  );

  const grundsteuerInhalt = (
    <div className="tabellenbreite">
      <GrundsteuerListe eintraege={grundsteuer} schreiben={schreiben} loeschen={loeschen} mitWohnung sperren={grundsteuerSperren} />
    </div>
  );

  const reportInhalt = report && (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <form method="get" action="/finanzen" className="flex items-end gap-2">
          <input type="hidden" name="reiter" value="report" />
          {eigId && <input type="hidden" name="eigentuemer" value={eigId} />}
          <KandidatenFeld aktiv={kandidaten} />
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Jahr
            <Auswahl name="rjahr" optionen={jahre.map((j) => ({ wert: String(j), text: String(j) }))} defaultValue={String(reportJahr)} />
          </label>
          <button type="submit" className={buttonKlassen("sekundaer", "normal")}>
            Anzeigen
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
        <SteuerberaterDialog
          key={`${reportJahr}:${eigId}`}
          jahr={reportJahr}
          eigentuemer={eigFilter ? { id: eigFilter.eigentuemer.id, name: eigFilter.eigentuemer.name } : null}
          objekte={(bereiche ?? []).map((o) => ({ wert: o.id, text: o.name }))}
          ablegen={schreiben}
        />
        <a href={`/api/finanzen/steuer-report?jahr=${reportJahr}${eigId ? `&eigentuemer=${encodeURIComponent(eigId)}` : ""}`} className={buttonKlassen("primaer", "normal")} download>
          <Download aria-hidden />
          CSV herunterladen
        </a>
        </div>
      </div>
      <SteuerReportAnsicht report={report} schreiben={schreiben} vermietung={sichtbar("steuerVermietung")} selbst={sichtbar("steuerSelbst")} mitUeberleitung={Boolean(ueberleitung) && sichtbar("steuerVermietung")} />
      {ueberleitung && sichtbar("steuerVermietung") && <SteuerUeberleitung zeilen={ueberleitung} />}
    </div>
  );

  return (
    <>
      <Seitenkopf titel={KOPF[reiter].titel} erklaerung={reiter === "report" && !sichtbar("steuerVermietung") ? "Beträge nach § 35a EStG je selbst genutzter Einheit." : KOPF[reiter].beschreibung} aktionen={schreiben && anlegen} />
      {reiter === "report" ? filterVorweg : reiter !== "buchungen" && <FilterKlappe marken={vorwegMarken} vorweg={filterVorweg} />}
      {{ buchungen: buchungenInhalt, darlehen: darlehenInhalt, grundsteuer: grundsteuerInhalt, report: reportInhalt }[reiter]}
    </>
  );
}
