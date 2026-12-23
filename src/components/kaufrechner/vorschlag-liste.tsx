// Liste der Vorschläge aus Exposé bzw. Mietspiegel an einem Wohnobjekt (Paket „kauf2“). Server-Komponente; Knöpfe
// als Client-Komponenten mit einfachen Werten.

import Link from "next/link";
import { verwerfeVorschlagAktion } from "@/app/(app)/kaufkandidaten/expose-aktionen";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { formatiereDatum } from "@/lib/datum";
import type { AuslesevorschlagAusgabe } from "@/server/dienste/auslesevorschlaege";
import { AktionsKnopf } from "./aktions-knopf";

const STATUS: Record<string, { text: string; ton: AbzeichenTon }> = {
  LAEUFT: { text: "KI liest …", ton: "akzent" },
  OFFEN: { text: "offen – bitte prüfen", ton: "warnung" },
  FEHLER: { text: "gescheitert", ton: "fehler" },
  UEBERNOMMEN: { text: "übernommen", ton: "erfolg" },
  VERWORFEN: { text: "verworfen", ton: "neutral" },
};

const ART_TEXT: Record<string, string> = { EXPOSE: "Exposé", VERGLEICHSMIETE: "Vergleichsmiete", SANIERUNG: "Zustand der Bauteile", WEG_PRUEFUNG: "Warnzeichen aus Unterlagen" };

export function herkunftText(v: Pick<AuslesevorschlagAusgabe, "quelle" | "auswerter" | "keyPraefix" | "erstelltVon">): string {
  if (v.quelle === "ASSISTENT") {
    return `von Assistent oder Programm eingetragen${v.keyPraefix ? ` (Key ${v.keyPraefix}…)` : ""} – bitte prüfen`;
  }
  return `von der KI${v.auswerter ? ` (${v.auswerter})` : ""}${v.erstelltVon ? `, angestoßen von ${v.erstelltVon}` : ""}`;
}

export function VorschlagListe({ vorschlaege, wohnobjektId, schreiben }: { vorschlaege: AuslesevorschlagAusgabe[]; wohnobjektId: string; schreiben: boolean }) {
  if (vorschlaege.length === 0) {
    return <p className="text-sm text-gedaempft">Noch keine Vorschläge. „Exposé auslesen“ bzw. „Vergleichsmiete vorschlagen“ an einem Dokument legt einen an; ein Assistent kann über MCP einen eintragen.</p>;
  }
  return (
    <ul className="tabellenbreite flex flex-col divide-y divide-rand">
      {vorschlaege.map((v) => {
        const s = STATUS[v.status];
        const offen = v.status === "OFFEN";
        return (
          <li key={v.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {ART_TEXT[v.art] ?? v.art}
                {v.anzahlAngaben !== null && v.status !== "LAEUFT" && v.status !== "FEHLER" && <span className="font-normal text-gedaempft">· {v.anzahlAngaben} {v.art === "WEG_PRUEFUNG" ? "Funde" : v.art === "SANIERUNG" ? "Bauteile" : "Angaben"}</span>}
                <Abzeichen ton={s.ton}>{s.text}</Abzeichen>
              </p>
              <p className="text-xs text-gedaempft">
                {formatiereDatum(new Date(v.erstelltAm))} · {herkunftText(v)}
                {v.dokument && (
                  <>
                    {" · "}
                    <Link href={`/dokumente/${v.dokument.id}`} className="text-akzent underline-offset-4 hover:underline">
                      {v.dokument.titel}
                    </Link>
                  </>
                )}
                {v.erledigtAm && ` · erledigt am ${formatiereDatum(new Date(v.erledigtAm))}${v.erledigtVon ? ` von ${v.erledigtVon}` : ""}`}
              </p>
              {v.status === "FEHLER" && v.fehler && (
                <p role="alert" className="mt-1 text-xs font-medium text-fehler">
                  {v.fehler}
                </p>
              )}
              {v.status === "LAEUFT" && <p className="mt-1 text-xs text-gedaempft">Die KI liest im Hintergrund. Seite in einer Minute neu laden.</p>}
            </div>
            <div className="flex shrink-0 flex-wrap items-start gap-2">
              {(offen || v.status === "UEBERNOMMEN") && (
                <Link href={`/wohnobjekte/${wohnobjektId}/vorschlaege/${v.id}`} className={buttonKlassen(offen ? "primaer" : "sekundaer", "klein")}>
                  {offen ? "Prüfen und übernehmen" : "Ansehen"}
                </Link>
              )}
              {schreiben && ["OFFEN", "FEHLER", "LAEUFT"].includes(v.status) && (
                <AktionsKnopf aktion={verwerfeVorschlagAktion} versteckt={{ id: v.id, baseVersion: String(v.version) }} text="Verwerfen" laeuftText="Verwirft …" icon="verwerfen" variante="geist" />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
