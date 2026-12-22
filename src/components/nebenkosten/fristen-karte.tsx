// Offene Nebenkostenabrechnungen des abgelaufenen Jahres mit Frist (Paket „nebenkosten“): nur Anzeige, keine
// Benachrichtigung. „Erstellen“ führt in den geführten Weg.

import Link from "next/link";
import { erstelleNebenkostenAktion } from "@/app/(app)/abrechnungen/nebenkosten-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereDatum } from "@/lib/datum";
import type { NebenkostenFrist } from "@/server/dienste/nebenkosten-fristen";

const TON = { gruen: "neutral", gelb: "warnung", rot: "fehler" } as const;

export function FristenKarte({ fristen, schreiben, className }: { fristen: NebenkostenFrist[]; schreiben: boolean; className?: string }) {
  if (fristen.length === 0) return null;
  return (
    <Karte className={className}>
      <KarteKopf titel="Nebenkostenabrechnungen offen" beschreibung="Noch nicht versendet; danach ist eine Nachforderung in der Regel ausgeschlossen (§ 556 Abs. 3 BGB)." />
      <KarteInhalt className="py-2">
        <ul className="flex flex-col divide-y divide-rand text-sm">
          {fristen.map((f) => (
            <li key={f.mietverhaeltnisId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                Abrechnung {f.jahr} für{" "}
                <Link className="text-akzent underline-offset-4 hover:underline" href={`/mietverhaeltnisse/${f.mietverhaeltnisId}`}>
                  {f.mieter.join(", ") || "Mieter"}
                </Link>{" "}
                <span className="text-gedaempft">
                  ({f.wohnung.wohnobjekt} · {f.wohnung.bezeichnung})
                </span>{" "}
                noch nicht versendet – Frist {formatiereDatum(f.frist)}
              </span>
              <span className="flex items-center gap-2">
                <Abzeichen ton={TON[f.ampel]}>{f.tageBis >= 0 ? `noch ${f.tageBis} Tage` : "abgelaufen"}</Abzeichen>
                {f.abrechnungId ? (
                  <Link className="text-xs font-medium text-akzent underline-offset-4 hover:underline" href={`/abrechnungen/${f.abrechnungId}/nebenkosten`}>
                    Weiter
                  </Link>
                ) : (
                  schreiben && (
                    <FormularDialog
                      knopf="Erstellen"
                      titel={`Nebenkostenabrechnung ${f.jahr} erstellen`}
                      beschreibung={`für ${f.mieter.join(", ")} (${f.wohnung.bezeichnung})`}
                      aktion={erstelleNebenkostenAktion}
                      felder={[]}
                      versteckt={{ mietverhaeltnisId: f.mietverhaeltnisId, jahr: String(f.jahr) }}
                      absenden="Erstellen"
                    />
                  )
                )}
              </span>
            </li>
          ))}
        </ul>
      </KarteInhalt>
    </Karte>
  );
}
