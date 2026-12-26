import { KurzListe } from "@/components/ui/kurz-liste";
import { formatiereZeitpunkt } from "@/lib/datum";
import { SCHADEN_STATUS_TEXT, type SchadenStatus } from "@/lib/schaeden/arten";
import type { SchadenAnsicht } from "@/server/dienste/schaeden";

type Eintrag = SchadenAnsicht["verlauf"][number];

function wer(v: Eintrag): string {
  if (!v.nutzer) return "gelöschtes Konto";
  const name = v.nutzer.name || v.nutzer.email;
  return v.nutzer.rolle === "MIETER" ? `${name} (Mieter)` : v.ueberKey ? `${name} (Schnittstelle)` : name;
}

function statusSatz(v: { vonStatus: SchadenStatus | null; nachStatus: SchadenStatus | null }): string | null {
  if (!v.nachStatus) return null;
  return v.vonStatus ? `${SCHADEN_STATUS_TEXT[v.vonStatus]} → ${SCHADEN_STATUS_TEXT[v.nachStatus]}` : "Schaden erfasst";
}

/** Verlauf für die Verwaltung, neueste zuerst: interne Notiz, Mitteilung an den Mieter und seine Ergänzung klar getrennt. */
export function SchadenVerlauf({ verlauf }: { verlauf: Eintrag[] }) {
  return (
    <KurzListe als="ol" data-testid="schaden-verlauf">
      {verlauf.map((v) => (
        <li key={v.id} className="flex flex-col gap-2 px-5 py-3.5 text-sm">
          <p className="text-xs text-gedaempft">
            <span className="tabular-nums">{formatiereZeitpunkt(v.erstelltAm)}</span> · {wer(v)}
          </p>
          {statusSatz(v) && <p className="font-medium">{statusSatz(v)}</p>}
          {v.ergaenzung && <Block titel="Ergänzung des Mieters" text={v.ergaenzung} className="border-akzent" />}
          {v.fotos > 0 && <p className="text-gedaempft">{v.fotos === 1 ? "1 Foto" : `${v.fotos} Fotos`} vom Mieter</p>}
          {v.mitteilung && <Block titel="Mitteilung an den Mieter" text={v.mitteilung} className="border-erfolg" />}
          {v.notiz && <Block titel="Interne Notiz" text={v.notiz} className="border-rand-stark" />}
        </li>
      ))}
    </KurzListe>
  );
}

function Block({ titel, text, className }: { titel: string; text: string; className: string }) {
  return (
    <div className={`border-l-2 pl-3 ${className}`}>
      <p className="text-xs font-medium text-gedaempft">{titel}</p>
      <p className="lesebreite break-words whitespace-pre-line">{text}</p>
    </div>
  );
}
