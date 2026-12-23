import { BellOff, Settings } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HinweisListe } from "@/components/erinnerungen/hinweis-liste";
import { ListenKnoepfe } from "@/components/erinnerungen/listen-knoepfe";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { aktualisiereMeineErinnerungenErstmals, GRUPPEN, listeMeineErinnerungen, type ErinnerungsGruppe } from "@/server/dienste/erinnerungen";

export const metadata: Metadata = { title: "Was steht an" };

const GRUPPEN_TITEL: Record<ErinnerungsGruppe, { titel: string; beschreibung?: string }> = {
  neu: { titel: "Neu", beschreibung: "Wochenübersicht und ausgeglichene Rückstände – verschwinden, sobald sie gelesen sind." },
  ueberfaellig: { titel: "Überfällig" },
  woche: { titel: "Diese Woche", beschreibung: "Bis Sonntag." },
  spaeter: { titel: "Später" },
};

/** „Was steht an“ (Paket „erinnerungen“): eigene Hinweise nach Gruppen, mit Sprung zum Ziel. */
export default async function WasStehtAnSeite() {
  const akteur = await akteurFuerSeite();
  // Paket „einstieg2“: Beim ersten Aufruf (noch nie ein Hinweis) einmal sofort abgleichen, statt bis zum nächsten Lauf
  // des Workers leer zu bleiben. Nur in der eigenen Web-Sitzung; ohne Mitteilung ans Gerät.
  const geradeGeprueft = akteur.art === "sitzung" ? await aktualisiereMeineErinnerungenErstmals(akteur) : false;
  const liste = await listeMeineErinnerungen(akteur);
  const ungelesen = liste.filter((h) => !h.gelesen).length;
  return (
    <>
      <Seitenkopf
        titel="Was steht an"
        beschreibung="Fällige Aufgaben, Fristen, Kündigungstermine und Mietrückstände in Ihren Objekten. Die App prüft alle 15 Minuten; einstellen, woran sie erinnert und ob sie sich am Gerät meldet, unter Einstellungen › Erinnerungen."
        aktionen={
          <>
            <ListenKnoepfe ungelesen={ungelesen} />
            <Link href="/einstellungen/erinnerungen" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm text-gedaempft hover:bg-flaeche-2 hover:text-text">
              <Settings className="size-4" aria-hidden />
              Einstellungen
            </Link>
          </>
        }
      />
      {liste.length === 0 ? (
        <LeererZustand
          icon={BellOff}
          titel="Nichts steht an"
          text={
            <>
              Sobald eine Aufgabe fällig wird, eine Frist näher rückt oder eine Miete ausbleibt, erscheint es hier.{" "}
              {geradeGeprueft
                ? "Eben für Ihre Objekte geprüft; danach prüft die App alle 15 Minuten, sofort mit „Jetzt prüfen“."
                : "Die App prüft alle 15 Minuten; sofort mit „Jetzt prüfen“ – etwa nachdem Ihnen ein Administrator neue Objekte zugeordnet hat."}
            </>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {GRUPPEN.map((g) => {
            const hinweise = liste.filter((h) => h.gruppe === g);
            if (hinweise.length === 0) return null;
            return (
              <Karte key={g}>
                <KarteKopf titel={`${GRUPPEN_TITEL[g].titel} (${hinweise.length})`} beschreibung={GRUPPEN_TITEL[g].beschreibung} />
                <HinweisListe hinweise={hinweise.map(({ id, anlass, titel, text, ziel, gelesen }) => ({ id, anlass, titel, text, ziel, gelesen }))} />
              </Karte>
            );
          })}
        </div>
      )}
    </>
  );
}
