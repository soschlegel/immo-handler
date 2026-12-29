// „Bitte prüfen“ oben im Steuer-Report (Paket „steuer“): Hinweise mit Fundstelle; je nach Art ein Feld für die
// geplante Zuführung laut Wirtschaftsplan oder „Rest in diesem Jahr ansetzen“ (Entscheidung beim Anwender).
// Paket „hinweise“: gleichartige Hinweise je Art gebündelt (`buendleHinweise`, src/lib/steuer/hinweise.ts); die
// Überschrift zählt Fälle, nicht Zeilen. Bei „keine Abschreibung erfasst“ je Einheit „Bewusst ohne“.
// Server-Komponente; die Dialoge sind Client-Komponenten mit Server Actions.

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { TriangleAlert } from "lucide-react";
import { setzeRuecklagenplanAktion, setzeVerteilungsRestAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Verweis } from "@/components/ui/verweis";
import { verteilungsRueckfrageText } from "@/lib/buchung-sperre";
import { heute } from "@/lib/datum";
import { centZuEingabe, euroText } from "@/lib/geld";
import { buendleHinweise, pruefenUeberschrift, type HinweisZeile } from "@/lib/steuer/hinweise";
import type { PruefPunkt } from "@/lib/steuer/pruefen";
import { BewusstOhneKnopf, linkZurAbschreibung } from "./ohne-abschreibung";

function ortHref(p: PruefPunkt): string | null {
  if (p.wohnungId) return p.art === "afaFehlt" ? linkZurAbschreibung(p.wohnungId) : einheitReiterHref(p.wohnungId, "geld");
  if (p.wohnobjektId) return objektAbschnittHref(p.wohnobjektId, "buchungen");
  return null;
}

function OrtTitel({ p }: { p: PruefPunkt }) {
  const href = ortHref(p);
  return href ? (
    <Verweis href={href}>{p.titel}</Verweis>
  ) : (
    <span className="font-medium">{p.titel}</span>
  );
}

/** Aktionen eines Hinweises (je Einheit, auch in einer gebündelten Zeile). */
function Aktionen({ p, jahr, schreiben }: { p: PruefPunkt; jahr: number; schreiben: boolean }) {
  if (!schreiben) return null;
  if (p.wohnungId && (p.art === "ruecklageUnbekannt" || p.art === "ruecklageVorlaeufig")) {
    return (
      <div className="flex flex-wrap gap-2">
        <FormularDialog
          knopf={p.art === "ruecklageUnbekannt" ? "Zuführung laut Wirtschaftsplan eintragen" : "Wirtschaftsplan ändern"}
          titel={`Geplante Zuführung zur Erhaltungsrücklage ${jahr}`}
          beschreibung="Anteil der Einheit laut Wirtschaftsplan der Gemeinschaft. Der Report zieht ihn vorläufig vom Hausgeld ab, bis die Hausgeld-Abrechnung des Jahres eine Zuführung nennt. Leer lassen entfernt den Wert. Überschlag, keine Steuerberatung."
          aktion={setzeRuecklagenplanAktion}
          felder={[{ name: "betrag", beschriftung: "Zuführung im Jahr (€)", typ: "euro", platzhalter: "z. B. 780,00" }]}
          versteckt={{ wohnungId: p.wohnungId, jahr: String(jahr), baseVersion: p.plan ? String(p.plan.version) : "" }}
          werte={p.plan ? { betrag: centZuEingabe(p.plan.cent) } : {}}
          absenden="Eintragen"
        />
      </div>
    );
  }
  if (p.rest) {
    // Paket „sperre2“: Das Jahr der Zahlung kann schon erklärt sein – dann nur mit Haken (prüft der Dienst)
    const abgelaufen = p.rest.zahlJahr < heute().getUTCFullYear();
    return (
      <div className="flex flex-wrap gap-2">
        <FormularDialog
          knopf="Rest in diesem Jahr ansetzen"
          titel={`Rest von ${euroText(p.rest.offenCent)} in ${jahr} ansetzen?`}
          beschreibung={`Der noch nicht abgezogene Teil der verteilten Instandhaltung zählt dann vollständig in ${jahr}, in späteren Jahren nichts mehr (§ 82b EStDV). Zurücknehmen lässt es sich an der Buchung (Haken „Rest … angesetzt“). Überschlag, keine Steuerberatung.`}
          aktion={setzeVerteilungsRestAktion}
          felder={abgelaufen ? [{ name: "verteilungBestaetigt", beschriftung: "Rest trotzdem ansetzen", typ: "schalter", breit: true }] : []}
          vorspann={abgelaufen ? <p className="text-warnung">{verteilungsRueckfrageText(p.rest.zahlJahr, false)}</p> : undefined}
          versteckt={{ id: p.rest.buchungId, baseVersion: String(p.rest.version), jahr: String(jahr) }}
          absenden="Ansetzen"
          rueckmeldung="Angesetzt"
        />
      </div>
    );
  }
  if (p.art === "afaFehlt" && p.wohnungId && p.einheitVersion !== undefined) {
    return <BewusstOhneKnopf wohnungId={p.wohnungId} titel={p.titel} version={p.einheitVersion} />;
  }
  return null;
}

function schluessel(p: PruefPunkt, i: number): string {
  return `${p.art}-${p.wohnungId ?? p.wohnobjektId}-${p.rest?.buchungId ?? i}`;
}

function HinweisEintrag({ z, jahr, schreiben }: { z: HinweisZeile; jahr: number; schreiben: boolean }) {
  if (z.typ === "einzeln") {
    const p = z.punkt;
    return (
      <li className="flex flex-col gap-1.5" data-art={p.art}>
        <p>
          <OrtTitel p={p} />: {p.text}
          {p.fundstelle && <span className="text-gedaempft"> ({p.fundstelle})</span>}
        </p>
        <Aktionen p={p} jahr={jahr} schreiben={schreiben} />
      </li>
    );
  }
  return (
    <li className="flex flex-col gap-1.5" data-art={z.art} data-gruppe="" data-faelle={z.punkte.length}>
      <p>
        <span className="font-medium">{z.titel}</span>
        {z.text && <>: {z.text}</>}
        {z.fundstelle && <span className="text-gedaempft"> ({z.fundstelle})</span>}
      </p>
      {z.art === "afaFehlt" && (
        <p className="lesebreite text-xs text-gedaempft">
          Ohne Gebäudeanteil (z. B. Stellplatz) oder bereits voll abgeschrieben? Dann je Einheit „Bewusst ohne“ – der Vermerk steht an der Einheit.
        </p>
      )}
      {/* Aufklappen vor der Hydrierung setzt ein Attribut (Projektregel) */}
      <details suppressHydrationWarning>
        <summary className="w-fit cursor-pointer text-sm font-medium text-akzent underline-offset-4 hover:underline">
          {z.punkte.length} {z.art === "afaFehlt" ? "Einheiten" : "Fälle"} zeigen
        </summary>
        <ul className="mt-2 flex flex-col gap-1.5 border-l-2 border-warnung/30 pl-3">
          {z.punkte.map((p, j) => (
            <li key={schluessel(p, j)} className="flex flex-wrap items-center gap-x-3 gap-y-1" data-art={p.art} data-einheit={p.wohnungId ?? undefined}>
              <span>
                <OrtTitel p={p} />
                {!z.text && <>: {p.text}</>}
                {!z.fundstelle && p.fundstelle && <span className="text-gedaempft"> ({p.fundstelle})</span>}
              </span>
              <Aktionen p={p} jahr={jahr} schreiben={schreiben} />
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

export function BittePruefen({ punkte, jahr, schreiben }: { punkte: PruefPunkt[]; jahr: number; schreiben: boolean }) {
  if (punkte.length === 0) return null;
  const { zeilen, faelle } = buendleHinweise(punkte);
  return (
    <section aria-labelledby="report-pruefen" className="druck-offen tabellenbreite rounded-xl border border-warnung/40 bg-warnung-weich/60 p-4" data-testid="bitte-pruefen">
      <h2 id="report-pruefen" className="mb-2 scroll-mt-20 flex items-center gap-2 text-base font-semibold tracking-tight text-warnung">
        <TriangleAlert className="size-4" aria-hidden />
        {pruefenUeberschrift(faelle)}
      </h2>
      <ul className="flex flex-col gap-3 text-sm">
        {zeilen.map((z, i) => (
          <HinweisEintrag key={z.typ === "einzeln" ? schluessel(z.punkt, i) : `gruppe-${z.art}`} z={z} jahr={jahr} schreiben={schreiben} />
        ))}
      </ul>
    </section>
  );
}
