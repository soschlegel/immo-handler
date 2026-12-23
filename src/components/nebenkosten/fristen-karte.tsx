// Offene Nebenkostenabrechnungen des abgelaufenen Jahres mit Frist (Paket „nebenkosten“): nur Anzeige, keine
// Benachrichtigung. „Erstellen“ führt in den geführten Weg. Paket „navigation“: eine Zeile je Wohnobjekt mit Anzahl
// (aufklappbar), Knopf „Erstellen“ bzw. „Weiter“ nach `nebenkostenKnopf`.

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { erstelleNebenkostenAktion } from "@/app/(app)/abrechnungen/nebenkosten-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereDatum } from "@/lib/datum";
import { buendleFristen, nebenkostenKnopf } from "@/lib/fristen-buendel";
import type { NebenkostenFrist } from "@/server/dienste/nebenkosten-fristen";

const TON = { gruen: "neutral", gelb: "warnung", rot: "fehler" } as const;

function Frist({ f }: { f: Pick<NebenkostenFrist, "tageBis" | "ampel"> }) {
  return <Abzeichen ton={TON[f.ampel]}>{f.tageBis >= 0 ? `noch ${f.tageBis} Tage` : "abgelaufen"}</Abzeichen>;
}

function Knopf({ f, schreiben }: { f: NebenkostenFrist; schreiben: boolean }) {
  const k = nebenkostenKnopf(f.abrechnungId);
  if (k.art === "weiter") {
    return (
      <Link className="text-xs font-medium text-akzent underline-offset-4 hover:underline" href={k.href}>
        {k.text}
      </Link>
    );
  }
  if (!schreiben) return null;
  return (
    <FormularDialog
      knopf={k.text}
      titel={`Nebenkostenabrechnung ${f.jahr} erstellen`}
      beschreibung={`für ${f.mieter.join(", ")} (${f.wohnung.bezeichnung})`}
      aktion={erstelleNebenkostenAktion}
      felder={[]}
      versteckt={{ mietverhaeltnisId: f.mietverhaeltnisId, jahr: String(f.jahr) }}
      absenden="Erstellen"
    />
  );
}

function Zeile({ f, schreiben, mitObjekt }: { f: NebenkostenFrist; schreiben: boolean; mitObjekt: boolean }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="min-w-0">
        Abrechnung {f.jahr} für{" "}
        <Link className="text-akzent underline-offset-4 hover:underline" href={`/mietverhaeltnisse/${f.mietverhaeltnisId}`}>
          {f.mieter.join(", ") || "Mieter"}
        </Link>{" "}
        <span className="text-gedaempft">({mitObjekt ? `${f.wohnung.wohnobjekt} · ${f.wohnung.bezeichnung}` : f.wohnung.bezeichnung})</span>
        {mitObjekt && " noch nicht versendet"} – Frist {formatiereDatum(f.frist)}
      </span>
      <span className="flex items-center gap-2">
        <Frist f={f} />
        <Knopf f={f} schreiben={schreiben} />
      </span>
    </li>
  );
}

export function FristenKarte({ fristen, schreiben, className }: { fristen: NebenkostenFrist[]; schreiben: boolean; className?: string }) {
  if (fristen.length === 0) return null;
  const gruppen = buendleFristen(fristen);
  return (
    <Karte className={className}>
      <KarteKopf
        titel="Nebenkostenabrechnungen offen"
        beschreibung="Noch nicht versendet; danach ist eine Nachforderung in der Regel ausgeschlossen (§ 556 Abs. 3 BGB)."
      />
      <KarteInhalt className="py-2">
        <ul className="tabellenbreite flex flex-col divide-y divide-rand text-sm" data-testid="fristen-liste">
          {gruppen.map((g) =>
            g.eintraege.length === 1 ? (
              <Zeile key={g.wohnobjektId} f={g.naechste} schreiben={schreiben} mitObjekt />
            ) : (
              <li key={g.wohnobjektId} className="py-1">
                <details className="group" suppressHydrationWarning>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 py-1 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <ChevronRight className="size-4 shrink-0 text-gedaempft transition-transform group-open:rotate-90" aria-hidden />
                      <span className="min-w-0">
                        <span className="font-medium">{g.wohnobjekt}</span>: {g.eintraege.length} Abrechnungen {g.naechste.jahr} noch nicht versendet
                        {g.entwuerfe > 0 && <span className="text-gedaempft"> ({g.entwuerfe} im Entwurf)</span>} – nächste Frist{" "}
                        {formatiereDatum(g.naechste.frist)}
                      </span>
                    </span>
                    <Frist f={g.naechste} />
                  </summary>
                  <ul className="ml-5 flex flex-col divide-y divide-rand border-t border-rand">
                    {g.eintraege.map((f) => (
                      <Zeile key={f.mietverhaeltnisId} f={f} schreiben={schreiben} mitObjekt={false} />
                    ))}
                  </ul>
                </details>
              </li>
            ),
          )}
        </ul>
      </KarteInhalt>
    </Karte>
  );
}
