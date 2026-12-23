"use client";

// Eingaben des Kaufrechners: Kauf, Finanzierung (Darlehen), Vermietung bzw. Eigennutzung. Jede Änderung geht sofort
// an den Rechner (rechnet im Browser mit); gespeichert wird ausdrücklich über „Speichern“.

import { Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import {
  afaVorgabeBp,
  bundeslandZu,
  grunderwerbsteuerVorgabeBp,
  MAX_DARLEHEN,
  neuesDarlehen,
  type DarlehenEingabe,
  type Eingaben,
  type ObjektRahmen,
  type SzenarioNutzung,
} from "@/lib/kaufrechner";
import { MieteEingaben } from "./miete-vergleich";
import { Zahlfeld } from "./zahlfeld";

function Abschnitt({ titel, children, aktion }: { titel: string; children: ReactNode; aktion?: ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-rand bg-flaeche p-4 shadow-karte">
      <div className="mb-3 flex items-center justify-between gap-2">
        <legend className="text-sm font-semibold tracking-tight">{titel}</legend>
        {aktion}
      </div>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function RechnerEingaben({
  eingaben,
  setEingaben,
  nutzung,
  rahmen,
  nurLesen,
}: {
  eingaben: Eingaben;
  setEingaben: (e: Eingaben) => void;
  nutzung: SzenarioNutzung;
  rahmen: ObjektRahmen;
  nurLesen: boolean;
}) {
  const { kauf, finanzierung: fin, vermietung: verm, eigennutzung: eig } = eingaben;
  const setKauf = (teil: Partial<Eingaben["kauf"]>) => setEingaben({ ...eingaben, kauf: { ...kauf, ...teil } });
  const setFin = (teil: Partial<Eingaben["finanzierung"]>) => setEingaben({ ...eingaben, finanzierung: { ...fin, ...teil } });
  const setVerm = (teil: Partial<Eingaben["vermietung"]>) => setEingaben({ ...eingaben, vermietung: { ...verm, ...teil } });
  const setEig = (teil: Partial<Eingaben["eigennutzung"]>) => setEingaben({ ...eingaben, eigennutzung: { ...eig, ...teil } });
  const setDarlehen = (i: number, teil: Partial<DarlehenEingabe>) =>
    setFin({ darlehen: fin.darlehen.map((d, j) => (j === i ? { ...d, ...teil } : d)) });
  const land = bundeslandZu(rahmen.bundesland);
  const z = (v: number | null) => v ?? 0;

  return (
    <fieldset disabled={nurLesen} className="spalten-karte min-w-0 [--luecke:1rem]">
      <Abschnitt titel="Kauf">
        <Zahlfeld beschriftung="Kaufpreis" art="euro" wert={kauf.kaufpreisCent} onWert={(v) => setKauf({ kaufpreisCent: z(v) })} />
        <Zahlfeld
          beschriftung="Grunderwerbsteuer"
          art="prozent"
          max={2_000}
          wert={kauf.grunderwerbsteuerBp}
          vorgabe={grunderwerbsteuerVorgabeBp(rahmen.bundesland)}
          onWert={(v) => setKauf({ grunderwerbsteuerBp: v })}
          hinweis={land ? `Vorgabe ${land.name}${land.sicher ? "" : " (bitte prüfen)"}` : "Bundesland fehlt – Vorgabe 6,50 %"}
        />
        <Zahlfeld beschriftung="Notar und Grundbuch" art="prozent" max={2_000} wert={kauf.notarGrundbuchBp} onWert={(v) => setKauf({ notarGrundbuchBp: z(v) })} />
        <Zahlfeld beschriftung="Makler" art="prozent" max={2_000} wert={kauf.maklerBp} onWert={(v) => setKauf({ maklerBp: z(v) })} />
        <Zahlfeld beschriftung="Sonstige Kosten" art="euro" wert={kauf.sonstigeCent} onWert={(v) => setKauf({ sonstigeCent: z(v) })} />
        <Zahlfeld beschriftung="Renovierung / Investition" art="euro" wert={kauf.investitionCent} onWert={(v) => setKauf({ investitionCent: z(v) })} />
        {nutzung === "VERMIETUNG" && (
          <Zahlfeld beschriftung="Anteil Grund und Boden" art="prozent" wert={kauf.bodenanteilBp} onWert={(v) => setKauf({ bodenanteilBp: z(v) })} hinweis="für die Abschreibung" />
        )}
      </Abschnitt>

      <Abschnitt
        titel="Finanzierung"
        aktion={
          fin.darlehen.length < MAX_DARLEHEN && !nurLesen ? (
            <Button variante="geist" groesse="klein" onClick={() => setFin({ darlehen: [...fin.darlehen, neuesDarlehen({ name: `Darlehen ${fin.darlehen.length + 1}` })] })}>
              <Plus aria-hidden />
              Darlehen
            </Button>
          ) : null
        }
      >
        <Zahlfeld beschriftung="Eigenkapital" art="euro" wert={fin.eigenkapitalCent} onWert={(v) => setFin({ eigenkapitalCent: z(v) })} />
        <Formularfeld id="rechner-beginn" beschriftung="Beginn (Monat)" hinweis="leer = dieser Monat">
          <Eingabefeld type="month" className="h-11" value={fin.beginn ?? ""} onChange={(e) => setFin({ beginn: /^\d{4}-\d{2}$/.test(e.target.value) ? e.target.value : null })} />
        </Formularfeld>
        {fin.darlehen.map((d, i) => (
          <div key={i} className="col-span-full grid grid-cols-1 gap-3 rounded-lg border border-rand p-3 min-[420px]:grid-cols-2">
            <div className="col-span-full flex items-end gap-2">
              <Formularfeld id={`darlehen-${i}-name`} beschriftung={`Darlehen ${i + 1}`} className="min-w-0 flex-1">
                <Eingabefeld className="h-11" value={d.name} maxLength={100} onChange={(e) => setDarlehen(i, { name: e.target.value })} />
              </Formularfeld>
              {!nurLesen && (
                <Button variante="geist" groesse="icon" aria-label={`Darlehen ${i + 1} entfernen`} title="Entfernen" onClick={() => setFin({ darlehen: fin.darlehen.filter((_, j) => j !== i) })}>
                  <Trash2 aria-hidden />
                </Button>
              )}
            </div>
            <Zahlfeld beschriftung="Betrag" art="euro" wert={d.betragCent} onWert={(v) => setDarlehen(i, { betragCent: z(v) })} />
            <Zahlfeld beschriftung="Sollzins p. a." art="prozent" max={2_000} wert={d.sollzinsBp} onWert={(v) => setDarlehen(i, { sollzinsBp: z(v) })} />
            <Formularfeld id={`darlehen-${i}-art`} beschriftung="Rate aus">
              <Auswahl
                className="h-11"
                value={d.tilgungsart}
                onChange={(e) => setDarlehen(i, { tilgungsart: e.target.value === "rate" ? "rate" : "tilgung" })}
                optionen={[
                  { wert: "tilgung", text: "anfänglicher Tilgung" },
                  { wert: "rate", text: "fester Monatsrate" },
                ]}
              />
            </Formularfeld>
            {d.tilgungsart === "tilgung" ? (
              <Zahlfeld beschriftung="Anfängliche Tilgung p. a." art="prozent" max={2_000} wert={d.anfTilgungBp} onWert={(v) => setDarlehen(i, { anfTilgungBp: z(v) })} />
            ) : (
              <Zahlfeld beschriftung="Monatsrate" art="euro" wert={d.rateCent} onWert={(v) => setDarlehen(i, { rateCent: z(v) })} />
            )}
            <Zahlfeld beschriftung="Zinsbindung" art="ganz" einheit="Jahre" max={40} wert={d.zinsbindungJahre} onWert={(v) => setDarlehen(i, { zinsbindungJahre: Math.max(1, z(v)) })} />
            <Zahlfeld
              beschriftung="Anschlusszins"
              art="prozent"
              max={2_000}
              wert={d.anschlusszinsBp}
              vorgabe={d.sollzinsBp + 100}
              onWert={(v) => setDarlehen(i, { anschlusszinsBp: v })}
              hinweis="leer = Sollzins + 1 Prozentpunkt"
            />
            <Zahlfeld beschriftung="Sondertilgung im Jahr" art="euro" wert={d.sondertilgungJahrCent} onWert={(v) => setDarlehen(i, { sondertilgungJahrCent: z(v) })} />
            <Zahlfeld beschriftung="Tilgungsfrei" art="ganz" einheit="Monate" max={120} wert={d.tilgungsfreiMonate} onWert={(v) => setDarlehen(i, { tilgungsfreiMonate: z(v) })} />
          </div>
        ))}
      </Abschnitt>

      {nutzung === "VERMIETUNG" ? (
        <Abschnitt titel="Vermietung">
          <Zahlfeld beschriftung="Kaltmiete im Monat" art="euro" wert={verm.kaltmieteMonatCent} onWert={(v) => setVerm({ kaltmieteMonatCent: z(v) })} />
          <Zahlfeld
            beschriftung="Nicht umlagefähig im Monat"
            art="euro"
            wert={verm.nichtUmlagefaehigMonatCent}
            onWert={(v) => setVerm({ nichtUmlagefaehigMonatCent: z(v) })}
            hinweis="Hausgeld-Anteil, Verwaltung"
          />
          <Zahlfeld beschriftung="Instandhaltung je m² und Jahr" art="euro" wert={verm.ruecklageQmJahrCent} max={100_000} onWert={(v) => setVerm({ ruecklageQmJahrCent: z(v) })} />
          <Zahlfeld beschriftung="Mietausfallwagnis" art="prozent" wert={verm.mietausfallBp} onWert={(v) => setVerm({ mietausfallBp: z(v) })} />
          <Zahlfeld beschriftung="Steigerung Miete und Kosten p. a." art="prozent" max={1_000} wert={verm.steigerungBp} onWert={(v) => setVerm({ steigerungBp: z(v) })} />
          <Zahlfeld
            beschriftung="Persönlicher Grenzsteuersatz"
            art="prozent"
            max={6_000}
            wert={verm.grenzsteuersatzBp}
            onWert={(v) => setVerm({ grenzsteuersatzBp: z(v) })}
            hinweis="nur in diesem Szenario gespeichert"
          />
          <Zahlfeld
            beschriftung="Abschreibung (AfA)"
            art="prozent"
            max={1_000}
            wert={verm.afaBp}
            vorgabe={afaVorgabeBp(rahmen.baujahr)}
            onWert={(v) => setVerm({ afaBp: v })}
            hinweis={rahmen.baujahr ? `Vorgabe aus Baujahr ${rahmen.baujahr}` : "Baujahr fehlt – Vorgabe 2,00 %"}
          />
        </Abschnitt>
      ) : null}
      {nutzung === "VERMIETUNG" && <MieteEingaben eingaben={eingaben} setEingaben={setEingaben} rahmen={rahmen} />}
      {nutzung === "VERMIETUNG" ? null : (
        <Abschnitt titel="Eigennutzung">
          <Zahlfeld beschriftung="Bisherige Kaltmiete im Monat" art="euro" wert={eig.ersparteMieteMonatCent} onWert={(v) => setEig({ ersparteMieteMonatCent: z(v) })} hinweis="entfällt nach dem Kauf" />
          <Zahlfeld
            beschriftung="Laufende Kosten im Monat"
            art="euro"
            wert={eig.kostenMonatCent}
            onWert={(v) => setEig({ kostenMonatCent: z(v) })}
            hinweis="Hausgeld, Instandhaltung, Grundsteuer"
          />
        </Abschnitt>
      )}
    </fieldset>
  );
}
