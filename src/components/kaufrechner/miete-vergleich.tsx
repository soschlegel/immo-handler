"use client";

// Kaufrechner, Paket „kauf2“: Eingaben „Miete im Vergleich“ (Ausnahmen der Mietpreisbremse, vermietet gekauft) und die
// Ergebnisgruppe dazu. Regeln in `src/lib/mietrecht/vergleichsmiete.ts`, Rechnung in `src/lib/kaufrechner/miete-vergleich.ts`.

import { AlertTriangle } from "lucide-react";
import type { Eingaben, MieteVergleich, ObjektRahmen } from "@/lib/kaufrechner";
import { formatiereCent } from "@/lib/kaufrechner/format";
import { BASIS_TEXT, BREMSE_GRUND_TEXT, EINORDNUNG_TEXT, type Erreichbar } from "@/lib/mietrecht/vergleichsmiete";
import { Gruppe, Wert } from "./ergebnis-bausteine";
import { Zahlfeld } from "./zahlfeld";

const qm = (cent: number) => `${formatiereCent(cent)}/m²`;

function Haken({ id, text, an, onAn, hinweis }: { id: string; text: string; an: boolean; onAn: (an: boolean) => void; hinweis?: string }) {
  return (
    <label htmlFor={id} className="col-span-full flex min-h-11 items-start gap-2 text-sm">
      <input id={id} type="checkbox" className="mt-1 size-4 accent-akzent" checked={an} onChange={(e) => onAn(e.target.checked)} />
      <span>
        {text}
        {hinweis && <span className="block text-xs text-gedaempft">{hinweis}</span>}
      </span>
    </label>
  );
}

/** Eingaben des Blocks `miete` (nur bei Vermietung). */
export function MieteEingaben({ eingaben, setEingaben, rahmen }: { eingaben: Eingaben; setEingaben: (e: Eingaben) => void; rahmen: ObjektRahmen }) {
  const m = eingaben.miete;
  const setM = (teil: Partial<Eingaben["miete"]>) => setEingaben({ ...eingaben, miete: { ...m, ...teil } });
  const s = rahmen.vergleichsmiete;
  return (
    <fieldset className="rounded-xl border border-rand bg-flaeche p-4 shadow-karte">
      <legend className="mb-3 text-sm font-semibold tracking-tight">Miete im Vergleich</legend>
      <p className="mb-3 text-xs text-gedaempft">
        {s
          ? `Vergleichsmiete ${qm(s.vonCent)} – ${qm(s.bisCent)}${s.mittelCent !== null ? `, Mittel ${qm(s.mittelCent)}` : ""}; Mietpreisbremse ${rahmen.mietpreisbremse ? "eingetragen" : "nicht eingetragen"} (am Objekt unter „Vergleichsmiete“).`
          : "Keine Vergleichsmiete eingetragen – am Objekt unter „Vergleichsmiete“ von Hand oder aus einem Mietspiegel ergänzen."}
      </p>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <Haken id="miete-erstbezug" text="Erstbezug nach dem 1.10.2014" hinweis="Mietpreisbremse gilt nicht (§ 556f Satz 1 BGB)" an={m.erstbezugNach2014} onAn={(an) => setM({ erstbezugNach2014: an })} />
        <Haken id="miete-modernisiert" text="Erste Vermietung nach umfassender Modernisierung" hinweis="Mietpreisbremse gilt nicht (§ 556f Satz 2 BGB)" an={m.umfassendModernisiert} onAn={(an) => setM({ umfassendModernisiert: an })} />
        <Zahlfeld beschriftung="Miete des Vormieters" art="euro" wert={m.vormieteMonatCent} vorgabe={0} onWert={(v) => setM({ vormieteMonatCent: v })} hinweis="leer = unbekannt; höher darf bleiben (§ 556e BGB)" />
        <Haken id="miete-vermietet" text="Beim Kauf vermietet" hinweis="Erhöhung nur mit Kappungsgrenze (§ 558 BGB)" an={m.vermietetBeiKauf} onAn={(an) => setM({ vermietetBeiKauf: an })} />
        {m.vermietetBeiKauf && (
          <Zahlfeld
            beschriftung="Aktuelle Kaltmiete"
            art="euro"
            wert={m.aktuelleKaltmieteMonatCent}
            vorgabe={rahmen.laufendeKaltmieteCent ?? 0}
            onWert={(v) => setM({ aktuelleKaltmieteMonatCent: v })}
            hinweis={rahmen.laufendeKaltmieteCent ? "leer = laufende Mietverhältnisse" : undefined}
          />
        )}
      </div>
    </fieldset>
  );
}

function erreichbarText(e: Erreichbar): string {
  if (e.art === "sofort") return "schon mit der heutigen Miete";
  if (e.art === "runde") return e.runde === 1 ? "nach der ersten Erhöhung (frühestens 15 Monate nach der letzten)" : `nach ${e.runde} Erhöhungsrunden (etwa ${3 * (e.runde - 1)} Jahre nach der ersten)`;
  return e.grund === "vergleichsmiete" ? "nicht – sie liegt über der Vergleichsmiete" : "nicht in fünf Erhöhungsrunden";
}

/** Abstand der nötigen Miete zur zulässigen als Zusatz der Umkehrfrage. */
export function noetigZusatz(m: MieteVergleich | null): string | null {
  const n = m?.noetigNachSteuern;
  if (!n) return null;
  return n.abstandCent > 0 ? `liegt ${formatiereCent(n.abstandCent)} über der zulässigen Miete` : "innerhalb der zulässigen Miete";
}

/** Ergebnisgruppe „Miete im Vergleich“. */
export function MieteVergleichGruppe({ m, annahme }: { m: MieteVergleich; annahme: string }) {
  const b = m.bremse;
  return (
    <Gruppe titel="Miete im Vergleich" annahme={annahme}>
      <Wert name="Vergleichsmiete" wert={`${qm(m.spanne.vonCent)} – ${qm(m.spanne.bisCent)}`} erklaerung={`gerechnet mit ${BASIS_TEXT[m.basisArt]}: ${qm(m.basisQmCent)}`} />
      {m.geplantQmCent !== null && (
        <Wert name="Geplante Kaltmiete je m²" wert={qm(m.geplantQmCent)} erklaerung={m.einordnung ? EINORDNUNG_TEXT[m.einordnung] : undefined} ton={m.einordnung === "ueber" ? "schlecht" : undefined} />
      )}
      {m.vergleichMonatCent !== null && <Wert name="Vergleichsmiete im Monat" wert={formatiereCent(m.vergleichMonatCent)} />}
      {b && !b.gilt && <Wert name="Mietpreisbremse" wert="gilt nicht" erklaerung={BREMSE_GRUND_TEXT[b.grund]} />}
      {b?.gilt && (
        <Wert
          name="Zulässig bei Neuvermietung"
          wert={formatiereCent(b.zulaessigCent)}
          stark
          erklaerung={b.vormieteMassgeblich ? "Miete des Vormieters (§ 556e BGB)" : "Vergleichsmiete + 10 % (§ 556d BGB)"}
        />
      )}
      {m.ueberZulaessigCent !== null && (
        <div role="alert" className="my-1.5 flex items-start gap-2 rounded-lg border border-warnung/40 bg-warnung-weich p-3 font-medium text-warnung">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          Die geplante Kaltmiete liegt {formatiereCent(m.ueberZulaessigCent)} über der zulässigen Miete.
        </div>
      )}
      {m.kappung && (
        <>
          <Wert name="Heutige Miete" wert={formatiereCent(m.kappung.aktuellCent)} erklaerung="laufendes Mietverhältnis" />
          {m.kappung.runden.map((r, i) => (
            <Wert key={i} name={`Nach ${i + 1}. Erhöhung (höchstens + ${m.kappung!.grenzeBp / 100} %)`} wert={formatiereCent(r)} />
          ))}
          <Wert name="Höchstens auf Dauer" wert={formatiereCent(m.kappung.hoechstCent)} erklaerung="nie über die Vergleichsmiete (§ 558 BGB)" />
          {m.erreichbarNachSteuern && <Wert name="Nötige Miete erreichbar" wert={erreichbarText(m.erreichbarNachSteuern)} />}
        </>
      )}
    </Gruppe>
  );
}
