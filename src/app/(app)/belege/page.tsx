// Belege nach Jahr („Jahresmappe“, Pakete „belege“ und „sichten“): Umschalter der Sicht (steuerlich als Vorgabe,
// angefallen), Wahl von Jahr, Bereich, Steuer-Filter und Art; Summen, Lücken, Einträge nach Art; Export als ZIP und
// Sammel-PDF über /api/belege/export (nur Web-Sitzung).

import { Download, FolderArchive } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { MappenAnsicht } from "@/components/belege/mappen-ansicht";
import { SichtUmschalter } from "@/components/belege/sicht-umschalter";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { ortsOptionen, type OrtsOption } from "@/lib/orts-optionen";
import { BELEG_ART_TITEL, BELEG_ARTEN, STEUER_FILTER, STEUER_FILTER_TITEL, type MappenBereich } from "@/lib/belege/typen";
import { leseMappenWahl, mappenParameter } from "@/lib/belege/wahl";
import { akteurFuerSeite } from "@/server/access/akteur";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { belegBereiche, belegJahre, exportUmfang, ladeJahresmappe } from "@/server/dienste/belege";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";

export const metadata: Metadata = { title: "Jahresmappe" };

function bereichWert(b: MappenBereich): string {
  return b.art === "gesamt" ? "gesamt" : `${b.art}:${b.id}`;
}

function Feld({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
      {titel}
      {children}
    </label>
  );
}

export default async function BelegeSeite({ searchParams }: PageProps<"/belege">) {
  const akteur = await akteurFuerSeite();
  const s = await searchParams;
  const roh = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 100) : ""]));
  const { wahl, fehler } = leseMappenWahl(roh);

  const [bereiche, eigentuemer, jahre] = await Promise.all([
    belegBereiche(akteur),
    listeEigentuemer(akteur),
    belegJahre(akteur, wahl.bereich, wahl.sicht).catch((f) => {
      if (f instanceof NichtGefundenFehler) notFound();
      throw f;
    }),
  ]);
  const jahr = wahl.jahr !== null && jahre.includes(wahl.jahr) ? wahl.jahr : (jahre[0] ?? null);
  // Paket „eigentuemer“: unbekannte Id → wie „alle“
  const eigentuemerWahl = eigentuemer.some((e) => e.id === wahl.eigentuemer) ? wahl.eigentuemer : null;
  const mappe = jahr !== null ? await ladeJahresmappe(akteur, { ...wahl, jahr, eigentuemer: eigentuemerWahl }) : null;

  const bereichOptionen: OrtsOption[] = [
    { wert: "gesamt", text: "Alle Objekte" },
    ...ortsOptionen(
      { objekte: bereiche, wohnungen: bereiche.flatMap((o) => o.wohnungen.map((w) => ({ ...w, wohnobjekt: { id: o.id, name: o.name } }))) },
      { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "Objekt mit allen Einheiten" },
    ),
  ];
  const parameter = mappenParameter({ ...wahl, jahr, eigentuemer: eigentuemerWahl });
  const exportLink = (format: "zip" | "pdf") => `/api/belege/export?format=${format}&${parameter.toString()}`;
  // Beim Umschalten bleiben Jahr, Bereich und Filter; gibt es das Jahr in der anderen Sicht nicht, nimmt die Seite das neueste.
  const sichtLink = (sicht: typeof wahl.sicht) => `/belege?${mappenParameter({ ...wahl, jahr, sicht, eigentuemer: eigentuemerWahl }).toString()}`;
  // Sicht, Jahr, Bereich und Eigentümer nennt die Seite selbst; die übrigen Filter stehen nur im (nicht gedruckten) Formular.
  const druckFilter = [
    ...(wahl.steuer !== "alle" ? [`Steuer: ${STEUER_FILTER_TITEL[wahl.steuer]}`] : []),
    ...(wahl.art ? [`Art: ${BELEG_ART_TITEL[wahl.art]}`] : []),
  ];
  const meldungen = Object.values(fehler);

  return (
    <>
      <Seitenkopf
        titel="Jahresmappe"
        erklaerung="Belege nach Jahr je Einheit, Objekt oder gesamt: Buchungen, Rechnungen, Abrechnungen und Bescheide eines Jahres – für die Steuererklärung oder den Steuerberater."
      />
      <SichtUmschalter sicht={wahl.sicht} link={sichtLink} />
      <form method="get" action="/belege" className={`mb-5 grid grid-cols-2 gap-3 sm:items-end ${eigentuemer.length > 0 ? "sm:grid-cols-[8rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]" : "sm:grid-cols-[8rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"}`}>
        <input type="hidden" name="sicht" value={wahl.sicht} />
        <Feld titel="Jahr">
          <Auswahl name="jahr" optionen={jahre.map((j) => ({ wert: String(j), text: String(j) }))} defaultValue={jahr !== null ? String(jahr) : undefined} />
        </Feld>
        <OrtsFeld beschriftung="Bereich" name="bereich" titel="Bereich wählen" optionen={bereichOptionen} defaultValue={bereichWert(wahl.bereich)} sofort className="-order-1 col-span-2 sm:order-none sm:col-span-1" />
        <Feld titel="Steuer">
          <Auswahl name="steuer" optionen={STEUER_FILTER.map((f) => ({ wert: f, text: STEUER_FILTER_TITEL[f] }))} defaultValue={wahl.steuer} />
        </Feld>
        {eigentuemer.length > 0 && (
          <div className="col-span-2 sm:col-span-1">
            <Feld titel="Eigentümer">
              <Auswahl name="eigentuemer" leer="alle" optionen={eigentuemer.map((e) => ({ wert: e.id, text: e.name }))} defaultValue={eigentuemerWahl ?? ""} />
            </Feld>
          </div>
        )}
        <div className="col-span-2 sm:col-span-1">
          <Feld titel="Art">
            <Auswahl name="art" leer="Alle Arten" optionen={BELEG_ARTEN.map((a) => ({ wert: a, text: BELEG_ART_TITEL[a] }))} defaultValue={wahl.art ?? ""} />
          </Feld>
        </div>
        <button type="submit" className={`${buttonKlassen("sekundaer", "normal")} col-span-2 sm:col-span-1`}>
          Anzeigen
        </button>
      </form>
      {druckFilter.length > 0 && <div className="mb-3" data-druck-text={`Filter: ${druckFilter.join(" · ")}`} />}
      {meldungen.length > 0 && <Meldung className="mb-4">Auswahl ungültig: {meldungen.join(" ")}</Meldung>}

      {!mappe ? (
        <LeererZustand icon={FolderArchive} titel="Noch keine Belege" text="In diesem Bereich gibt es noch keine Buchungen, Abrechnungen oder Dokumente." />
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="min-w-0 truncate text-lg font-semibold tracking-tight">
              {mappe.jahr} · {mappe.bereichTitel}
              {mappe.eigentuemer && <span className="block text-sm font-normal text-gedaempft">Eigentümer: {mappe.eigentuemer.name} – Summen mit seinem Anteil</span>}
            </h2>
            <ExportKnoepfe mappe={mappe} link={exportLink} />
          </div>
          <MappenAnsicht m={mappe} />
        </>
      )}
    </>
  );
}

function ExportKnoepfe({ mappe, link }: { mappe: Parameters<typeof exportUmfang>[0]; link: (f: "zip" | "pdf") => string }) {
  const zip = exportUmfang(mappe, "zip");
  const pdf = exportUmfang(mappe, "pdf");
  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="grid grid-cols-2 gap-2 sm:flex">
        {[
          { format: "zip" as const, text: "Als ZIP herunterladen", umfang: zip },
          { format: "pdf" as const, text: "Als PDF herunterladen", umfang: pdf },
        ].map((k) =>
          k.umfang.meldung ? (
            <span key={k.format} aria-disabled className={`${buttonKlassen("sekundaer", "normal")} pointer-events-none opacity-50`}>
              <Download aria-hidden />
              {k.text}
            </span>
          ) : (
            <a key={k.format} href={link(k.format)} className={buttonKlassen(k.format === "zip" ? "primaer" : "sekundaer", "normal")} download>
              <Download aria-hidden />
              {k.text}
            </a>
          ),
        )}
      </div>
      {(zip.meldung || pdf.meldung) && <p className="max-w-md text-xs text-fehler">{zip.meldung ?? pdf.meldung}</p>}
    </div>
  );
}
