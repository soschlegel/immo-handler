"use client";

// Knöpfe zum Kündigungstermin eines Vertrags (Paket „weiterlaufen“): „Diesmal nicht kündigen“ (nur dieser Termin) und „Soll weiterlaufen“ (dauerhaft),
// je mit „Rückgängig machen“ direkt danach. Ein Knopf je Aufruf und ohne Hülle, damit `ZeilenAktionen` ihn ins Menü der Zeile übernimmt.

import { BellRing, CalendarX, Repeat, type LucideIcon } from "lucide-react";
import { useTransition } from "react";
import { setzeVertragsEntscheidungAktion } from "@/app/(app)/vertraege/aktionen";
import { START, type AktionsErgebnis } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { formatiereDatum } from "@/lib/datum";

export interface EntscheidungsVertrag {
  id: string;
  version: number;
  name: string;
}

type Art = "diesmal" | "diesmal-aufheben" | "weiterlaufen" | "weiterlaufen-aufheben";

const KNOPF: Record<Art, { text: string; icon: LucideIcon; name: (vertrag: string) => string }> = {
  diesmal: { text: "Diesmal nicht kündigen", icon: CalendarX, name: (v) => `Vertrag „${v}“ diesmal nicht kündigen` },
  "diesmal-aufheben": { text: "Wieder erinnern", icon: BellRing, name: (v) => `Vertrag „${v}“: wieder an den Kündigungstermin erinnern` },
  weiterlaufen: { text: "Soll weiterlaufen", icon: Repeat, name: (v) => `Vertrag „${v}“ soll weiterlaufen` },
  "weiterlaufen-aufheben": { text: "„Soll weiterlaufen“ aufheben", icon: BellRing, name: (v) => `Vertrag „${v}“: „Soll weiterlaufen“ aufheben` },
};
const GEGENTEIL: Record<Art, Art> = { diesmal: "diesmal-aufheben", "diesmal-aufheben": "diesmal", weiterlaufen: "weiterlaufen-aufheben", "weiterlaufen-aufheben": "weiterlaufen" };

function meldung(art: Art, termin: string): string {
  if (art === "diesmal") return `Kein Hinweis mehr zum ${formatiereDatum(new Date(`${termin}T00:00:00Z`))}, erst zum nächsten Kündigungstermin`;
  if (art === "weiterlaufen") return "Läuft weiter – keine Hinweise auf Kündigungstermine";
  if (art === "diesmal-aufheben") return "Hinweis auf den Kündigungstermin ist wieder an";
  return "„Soll weiterlaufen“ aufgehoben";
}

function sende(art: Art, id: string, version: number, termin: string): Promise<AktionsErgebnis> {
  const f = new FormData();
  f.set("id", id);
  f.set("baseVersion", String(version));
  if (art === "diesmal" || art === "diesmal-aufheben") f.set("nichtKuendigenTermin", art === "diesmal" ? termin : "");
  else f.set("sollWeiterlaufen", art === "weiterlaufen" ? "ja" : "nein");
  return setzeVertragsEntscheidungAktion(START, f);
}

const fehlertext = (e: AktionsErgebnis) => (e.status === "fehler" ? e.meldung : "Das hat nicht geklappt. Bitte erneut versuchen.");

export function EntscheidungKnopf({
  vertrag,
  art,
  termin = "",
  nurIcon = false,
  klein = false,
  className,
}: {
  vertrag: EntscheidungsVertrag;
  art: Art;
  /** geltender Kündigungstermin (JJJJ-MM-TT), für „diesmal“ */
  termin?: string;
  nurIcon?: boolean;
  klein?: boolean;
  className?: string;
}) {
  const [laeuft, starte] = useTransition();
  const { text, icon: Icon, name } = KNOPF[art];
  const ausloesen = () =>
    starte(async () => {
      const e = await sende(art, vertrag.id, vertrag.version, termin);
      if (e.status !== "ok") {
        zeigeRueckmeldung(fehlertext(e));
        return;
      }
      zeigeRueckmeldung(meldung(art, termin), {
        aktion: {
          text: "Rückgängig machen",
          ausfuehren: async () => {
            // Die Änderung hat die Version um eins erhöht; hat inzwischen jemand anderes geändert, lehnt der Dienst ab.
            const z = await sende(GEGENTEIL[art], vertrag.id, vertrag.version + 1, termin);
            zeigeRueckmeldung(z.status === "ok" ? "Rückgängig gemacht" : fehlertext(z));
          },
        },
      });
    });
  return (
    <Button
      variante={nurIcon ? "geist" : "sekundaer"}
      groesse={nurIcon ? "icon" : klein ? "klein" : "normal"}
      disabled={laeuft}
      aria-label={name(vertrag.name)}
      title={nurIcon ? text : undefined}
      data-menue={text}
      onClick={ausloesen}
      className={className}
    >
      <Icon aria-hidden />
      {!nurIcon && text}
    </Button>
  );
}
