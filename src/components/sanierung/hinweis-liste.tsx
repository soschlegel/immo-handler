// Hinweise aus den Unterlagen (Paket „kauf3“): je Fund Art, Jahr, Betrag, Text, Zitat mit Dokument; abhaken
// („gelesen“, „in die Notiz“) und Betrag ins Szenario übernehmen. Server-Komponente, Knöpfe mit einfachen Werten.

import Link from "next/link";
import { setzeHinweisStatusAktion, uebernimmHinweisAktion } from "@/app/(app)/kaufkandidaten/sanierung-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { AktionsKnopf } from "@/components/kaufrechner/aktions-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { formatiereCent } from "@/lib/kaufrechner/format";
import type { UnterlagenHinweisAusgabe } from "@/server/dienste/unterlagen-hinweise";

const STATUS = { NEU: { text: "neu", ton: "warnung" }, GELESEN: { text: "gelesen", ton: "neutral" }, IN_NOTIZ: { text: "in der Notiz", ton: "erfolg" } } as const;

export function HinweisListe({ hinweise, szenarien, schreiben }: { hinweise: UnterlagenHinweisAusgabe[]; szenarien: { id: string; name: string; version: number }[]; schreiben: boolean }) {
  if (hinweise.length === 0) {
    return <p className="text-sm text-gedaempft">Noch keine Hinweise. „Auf Warnzeichen prüfen“ an einem Protokoll, Wirtschaftsplan oder einer Hausgeldabrechnung legt einen Vorschlag an; übernommene Funde stehen dann hier.</p>;
  }
  return (
    <ul className="flex flex-col divide-y divide-rand">
      {hinweise.map((h) => (
        <li key={h.id} className="flex flex-col gap-2 py-3" data-hinweis={h.art}>
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {h.artText}
            {h.jahr && <span className="font-normal text-gedaempft">{h.jahr}</span>}
            {h.betragCent !== null && <span className="tabular-nums">{formatiereCent(h.betragCent)}</span>}
            <Abzeichen ton={STATUS[h.status].ton}>{STATUS[h.status].text}</Abzeichen>
            {h.szenarioIds.length > 0 && <Abzeichen ton="akzent">im Szenario</Abzeichen>}
          </p>
          <Klapptext text={h.text} className="text-sm" />
          {h.zitat && <Klapptext text={`„${h.zitat}“`} className="text-xs text-gedaempft italic" />}
          <p className="text-xs text-gedaempft">
            {h.stelle && `${h.stelle} · `}
            {h.dokument ? (
              <Link href={`/dokumente/${h.dokument.id}`} className="text-akzent underline-offset-4 hover:underline">
                {h.dokument.titel}
              </Link>
            ) : (
              "Dokument nicht mehr vorhanden"
            )}
          </p>
          {schreiben && (
            <div className="flex flex-wrap gap-2">
              {h.status === "NEU" && <AktionsKnopf aktion={setzeHinweisStatusAktion} versteckt={{ id: h.id, baseVersion: String(h.version), status: "GELESEN" }} text="Gelesen" laeuftText="…" variante="geist" />}
              {h.status !== "IN_NOTIZ" && <AktionsKnopf aktion={setzeHinweisStatusAktion} versteckt={{ id: h.id, baseVersion: String(h.version), status: "IN_NOTIZ" }} text="In die Notiz übernehmen" laeuftText="…" variante="geist" />}
              {h.betragCent !== null && h.betragCent > 0 && szenarien.some((s) => !h.szenarioIds.includes(s.id)) && (
                <FormularDialog
                  knopf="Ins Szenario übernehmen"
                  titel="Betrag ins Szenario übernehmen"
                  beschreibung={`${formatiereCent(h.betragCent)} kommen als eigene Zeile zur Investition bzw. zu den sonstigen Kosten – je Szenario einmal.`}
                  aktion={uebernimmHinweisAktion}
                  felder={[
                    { name: "szenario", beschriftung: "Szenario", typ: "auswahl", pflicht: true, optionen: szenarien.filter((s) => !h.szenarioIds.includes(s.id)).map((s) => ({ wert: `${s.id}:${s.version}`, text: s.name })) },
                    { name: "ziel", beschriftung: "Als", typ: "auswahl", optionen: [{ wert: "investition", text: "Investition" }, { wert: "sonstige", text: "sonstige Kosten" }] },
                  ]}
                  werte={{ ziel: "investition" }}
                  versteckt={{ id: h.id }}
                  absenden="Übernehmen"
                />
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
