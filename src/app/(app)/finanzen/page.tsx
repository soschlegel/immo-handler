import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EigentuemerFeld } from "@/components/eigentuemer/eigentuemer-feld";
import { BuchungDialog } from "@/components/finanzen/buchung-dialog";
import { BuchungsFilter, type FilterWerte } from "@/components/finanzen/buchungs-filter";
import { BuchungsListe, SummenLeiste } from "@/components/finanzen/buchungs-liste";
import { DarlehenListe } from "@/components/finanzen/darlehen-liste";
import { buchungsOptionen, darlehenFelder, grundsteuerFelder, ortOptionen } from "@/components/finanzen/felder";
import { GrundsteuerListe } from "@/components/finanzen/grundsteuer-liste";
import { SteuerReportAnsicht } from "@/components/finanzen/steuer-report-ansicht";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { Reiter } from "@/components/ui/reiter";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { heute as heuteBerechnen } from "@/lib/datum";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler } from "@/server/access/fehler";
import { darfSchreiben, darfUnterangabeLoeschen } from "@/server/access/regeln";
import { leseBuchungFilter, type BuchungFilter } from "@/server/dienste/buchung-filter";
import { listeBuchungen } from "@/server/dienste/buchungen";
import { listeDarlehen } from "@/server/dienste/darlehen";
import { eigentuemerFilter } from "@/server/dienste/eigentum";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
import { listeGrundsteuer } from "@/server/dienste/grundsteuer";
import { finanzJahre, ladeSteuerReport } from "@/server/dienste/steuer-report";
import { legeBuchungAnAktion, legeDarlehenAnAktion, legeGrundsteuerAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Finanzen" };

const REITER = ["buchungen", "darlehen", "grundsteuer", "report"];
type Suche = Record<string, string | string[] | undefined>;

function wert(s: Suche, name: string): string {
  const w = s[name];
  return typeof w === "string" ? w.slice(0, 100) : "";
}

export default async function FinanzenSeite({ searchParams }: PageProps<"/finanzen">) {
  const akteur = await akteurFuerSeite();
  const s = (await searchParams) as Suche;
  const heute = heuteBerechnen();
  const schreiben = darfSchreiben(akteur);
  const loeschen = darfUnterangabeLoeschen(akteur);

  const filterWerte: FilterWerte = {
    jahr: wert(s, "jahr"),
    ort: wert(s, "ort"),
    art: wert(s, "art"),
    kategorie: wert(s, "kategorie"),
    steuerrelevant: wert(s, "steuerrelevant"),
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

  const [buchungen, darlehenAlle, grundsteuerAlle, auswahl, report] = await Promise.all([
    listeBuchungen(akteur, filter),
    listeDarlehen(akteur),
    listeGrundsteuer(akteur),
    finanzAuswahl(akteur, undefined, { auchKandidaten: auchKandidaten(s) }),
    ladeSteuerReport(akteur, reportJahr, eigId || undefined),
  ]);
  const darlehen = darlehenAlle.filter(zumEigentuemer);
  const grundsteuer = grundsteuerAlle.filter(zumEigentuemer);
  const orte = ortOptionen(auswahl);
  const optionen = buchungsOptionen(auswahl);
  const wohnungOptionen = auswahl.wohnungen.map((w) => ({ wert: w.id, text: `${w.wohnobjekt.name} / ${w.bezeichnung}` }));

  const seitenLink = (seite: number) => {
    const p = new URLSearchParams({ reiter: "buchungen" });
    for (const [k, v] of Object.entries(filterWerte)) if (v) p.set(k, v);
    if (eigId) p.set("eigentuemer", eigId);
    if (seite > 1) p.set("seite", String(seite));
    return `/finanzen?${p.toString()}`;
  };

  const buchungenInhalt = (
    <div className="max-w-5xl">
      <BuchungsFilter werte={filterWerte} jahre={jahre} orte={orte} basis="/finanzen" eigentuemer={eigId} />
      {filterFehler && <Meldung className="mb-4">{filterFehler}</Meldung>}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gedaempft">
          {buchungen.gesamt} {buchungen.gesamt === 1 ? "Buchung" : "Buchungen"}
          {(Object.values(filterWerte).some(Boolean) || eigFilter) && " (gefiltert)"}
        </p>
        {schreiben && (
          <BuchungDialog
            knopf="Buchung anlegen"
            knopfVariante="primaer"
            icon="plus"
            titel="Buchung anlegen"
            aktion={legeBuchungAnAktion}
            optionen={optionen}
            werte={{ datum: "" }}
            absenden="Anlegen"
          />
        )}
      </div>
      <SummenLeiste summen={buchungen.summen} className="mb-4" />
      <BuchungsListe buchungen={buchungen.eintraege} optionen={optionen} schreiben={schreiben} loeschen={loeschen} mitOrt />
      {buchungen.seiten > 1 && (
        <nav aria-label="Seiten" className="mt-4 flex items-center justify-between gap-3 text-sm">
          {buchungen.seite > 1 ? (
            <Link href={seitenLink(buchungen.seite - 1)} className={buttonKlassen("sekundaer", "klein")}>
              Neuere
            </Link>
          ) : (
            <span />
          )}
          <span className="text-gedaempft">
            Seite {buchungen.seite} von {buchungen.seiten}
          </span>
          {buchungen.seite < buchungen.seiten ? (
            <Link href={seitenLink(buchungen.seite + 1)} className={buttonKlassen("sekundaer", "klein")}>
              Ältere
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );

  const darlehenInhalt = (
    <div className="max-w-5xl">
      {schreiben && (
        <div className="mb-4 flex justify-end">
          <FormularDialog
            knopf="Darlehen anlegen"
            knopfVariante="primaer"
            icon="plus"
            titel="Darlehen anlegen"
            aktion={legeDarlehenAnAktion}
            felder={darlehenFelder(orte)}
            absenden="Anlegen"
          />
        </div>
      )}
      <DarlehenListe darlehen={darlehen} heute={heute} schreiben={schreiben} loeschen={loeschen} mitOrt />
    </div>
  );

  const grundsteuerInhalt = (
    <div className="max-w-4xl">
      {schreiben && (
        <div className="mb-4 flex justify-end">
          <FormularDialog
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
        </div>
      )}
      <GrundsteuerListe eintraege={grundsteuer} schreiben={schreiben} loeschen={loeschen} mitWohnung />
    </div>
  );

  const reportInhalt = (
    <div className="max-w-6xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <form method="get" action="/finanzen" className="flex items-end gap-2">
          <input type="hidden" name="reiter" value="report" />
          {eigId && <input type="hidden" name="eigentuemer" value={eigId} />}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Jahr
            <Auswahl name="rjahr" optionen={jahre.map((j) => ({ wert: String(j), text: String(j) }))} defaultValue={String(reportJahr)} />
          </label>
          <button type="submit" className={buttonKlassen("sekundaer", "normal")}>
            Anzeigen
          </button>
        </form>
        <a href={`/api/finanzen/steuer-report?jahr=${reportJahr}${eigId ? `&eigentuemer=${encodeURIComponent(eigId)}` : ""}`} className={buttonKlassen("primaer", "normal")} download>
          <Download aria-hidden />
          CSV herunterladen
        </a>
      </div>
      <SteuerReportAnsicht report={report} />
    </div>
  );

  return (
    <>
      <Seitenkopf
        titel="Finanzen"
        beschreibung="Buchungen, Darlehen und Grundsteuer je Einheit oder Wohnobjekt; Steuer-Report je Jahr."
      />
      <KandidatenUmschalter pfad="/finanzen" suche={s as Record<string, string | string[] | undefined>} className="-mt-2 mb-4" />
      {eigentuemer.length > 0 && (
        <form method="get" action="/finanzen" className="mb-4 flex flex-wrap items-end gap-3" data-testid="finanzen-eigentuemer">
          {REITER.includes(wert(s, "reiter")) && <input type="hidden" name="reiter" value={wert(s, "reiter")} />}
          {wert(s, "rjahr") && <input type="hidden" name="rjahr" value={wert(s, "rjahr")} />}
          <EigentuemerFeld eigentuemer={eigentuemer} wert={eigId} className="flex min-w-48 flex-col gap-1.5 text-sm font-medium" />
          <button type="submit" className={buttonKlassen("sekundaer", "normal")}>
            Anwenden
          </button>
          {eigFilter && (
            <span className="text-sm text-gedaempft">Buchungen, Darlehen, Grundsteuer und Steuer-Report für {eigFilter.eigentuemer.name}</span>
          )}
        </form>
      )}
      <Reiter
        start={REITER.includes(wert(s, "reiter")) ? wert(s, "reiter") : undefined}
        reiter={[
          { id: "buchungen", titel: "Buchungen", inhalt: buchungenInhalt },
          { id: "darlehen", titel: `Darlehen${darlehen.length ? ` (${darlehen.length})` : ""}`, inhalt: darlehenInhalt },
          { id: "grundsteuer", titel: "Grundsteuer", inhalt: grundsteuerInhalt },
          { id: "report", titel: "Steuer-Report", inhalt: reportInhalt },
        ]}
      />
    </>
  );
}
