// Auswertungen (Paket „auswertungen“): vier Themen als Reiter der Hauptnavigation (`?reiter=`), Filter in der Adresse. Seite und PDF zeigen
// dieselben Bausteine aus `src/lib/auswertungen/darstellung.ts`; Daten über `src/server/dienste/auswertungen.ts`.

import { ChevronRight, FileText } from "lucide-react";
import type { Metadata } from "next";
import { AuswertungsBaustein } from "@/components/auswertungen/bausteine";
import { AuswertungsFilter } from "@/components/auswertungen/filter";
import { buttonKlassen } from "@/components/ui/button";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { HINWEIS_KEINE_BERATUNG, stelleDar } from "@/lib/auswertungen/darstellung";
import { istThema, leseWahl, pdfHref, THEMA_TITEL, zeitraumText } from "@/lib/auswertungen/wahl";
import { formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { ortsOptionen } from "@/lib/orts-optionen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { darfSchreiben } from "@/server/access/regeln";
import { auswertungsJahre, auswertungsOrte, ladeAuswertung, ladeUmfang } from "@/server/dienste/auswertungen";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";

type Suche = Record<string, string | string[] | undefined>;

export async function generateMetadata({ searchParams }: PageProps<"/auswertungen">): Promise<Metadata> {
  const { reiter } = (await searchParams) as Suche;
  return { title: `Auswertungen: ${THEMA_TITEL[istThema(reiter) ? reiter : "ueberschuss"]}` };
}

export default async function AuswertungenSeite({ searchParams }: PageProps<"/auswertungen">) {
  const akteur = await akteurFuerSeite();
  const roh = (await searchParams) as Suche;
  const suche = Object.fromEntries(Object.entries(roh).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 100) : undefined]));
  const heute = heuteBerechnen();
  const kandidaten = auchKandidaten(roh);
  const [{ jahre, datenAb }, objekte, eigentuemer] = await Promise.all([auswertungsJahre(akteur, heute), auswertungsOrte(akteur, kandidaten), listeEigentuemer(akteur)]);
  const gelesen = leseWahl(suche, datenAb, heute.getUTCFullYear());
  const hinweise = [...gelesen.hinweise];
  let wahl = gelesen.wahl;
  // Ort oder Eigentümer aus einer alten Adresse gelöscht oder außerhalb des Bereichs: sichtbar auf alles zurück, nichts verraten
  try {
    await ladeUmfang(akteur, wahl);
  } catch (fehler) {
    if (!(fehler instanceof NichtGefundenFehler)) throw fehler;
    hinweise.push(`${fehler.message} Gezeigt werden alle Objekte.`);
    wahl = { ...wahl, ort: null, eigentuemerId: null };
  }
  const a = await ladeAuswertung(akteur, wahl, heute);
  const d = stelleDar(a);
  const orte = ortsOptionen(
    { objekte, wohnungen: objekte.flatMap((o) => o.wohnungen.map((w) => ({ ...w, wohnobjektId: o.id, wohnobjekt: { id: o.id, name: o.name } }))) },
    { objektWert: (id) => `wohnobjekt:${id}`, zusatz: "mit allen Einheiten" },
  );
  return (
    <>
      <Seitenkopf
        titel={d.titel}
        beschreibung={d.sicht}
        aktionen={
          <DateiVerweis href={pdfHref(wahl)} art="schlicht" className={buttonKlassen("sekundaer", "normal")}>
            <FileText aria-hidden />
            PDF erzeugen
          </DateiVerweis>
        }
      />
      <KandidatenUmschalter pfad="/auswertungen" suche={roh} className="-mt-2 mb-4" />
      <AuswertungsFilter wahl={wahl} jahre={jahre} orte={orte} eigentuemer={eigentuemer.map((e) => ({ id: e.id, name: e.name }))} kandidaten={kandidaten} />
      {[...hinweise, ...a.hinweise].map((h) => (
        <Meldung key={h} ton="hinweis" className="mb-4">
          {h}
        </Meldung>
      ))}
      <p className="mb-4 text-sm text-gedaempft" data-testid="auswertung-umfang">
        {a.bereichTitel}
        {a.eigentuemer && ` · Anteil von ${a.eigentuemer.name}`} · {zeitraumText(wahl)} · Stand {formatiereDatum(a.stand)}
      </p>
      <div className="flex flex-col gap-6">
        {d.bausteine.map((b, i) => (
          <AuswertungsBaustein key={"id" in b ? b.id : `${b.art}-${i}`} b={b} bearbeiten={darfSchreiben(akteur)} />
        ))}
        {wahl.thema === "steuer" && (
          <p className="text-sm">
            Einzelne Buchungen, Rechenwege und das PDF für den Steuerberater: <Verweis imText href={`/finanzen?reiter=report&rjahr=${wahl.bis}`}>Steuer-Report {wahl.bis}</Verweis>. Belege:{" "}
            <Verweis imText href={`/belege?jahr=${wahl.bis}`}>Jahresmappe {wahl.bis}</Verweis>.
          </p>
        )}
        <details className="group rounded-xl border border-rand bg-flaeche px-4" data-testid="so-gerechnet" suppressHydrationWarning>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 py-2 text-base font-semibold tracking-tight [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 shrink-0 text-gedaempft transition-transform group-open:rotate-90" aria-hidden />
            So gerechnet
          </summary>
          <ul className="lesebreite flex list-disc flex-col gap-1.5 pb-4 pl-5 text-sm text-gedaempft">
            {d.erklaerungen.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </details>
        <p className="text-xs text-gedaempft">{HINWEIS_KEINE_BERATUNG}</p>
      </div>
    </>
  );
}
