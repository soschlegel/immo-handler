import { BellOff, Settings } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HinweisListe } from "@/components/erinnerungen/hinweis-liste";
import { ListenKnoepfe } from "@/components/erinnerungen/listen-knoepfe";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { NaechstesZeilen } from "@/components/uebersicht/naechstes-zeilen";
import { ladeWasStehtAn, type HinweisMitAufgabe } from "@/server/dienste/als-naechstes";
import { aktualisiereMeineErinnerungenVorgemerkt, type ErinnerungsGruppe } from "@/server/dienste/erinnerungen";

export const metadata: Metadata = { title: "Was steht an" };

const GRUPPEN_TITEL: Record<ErinnerungsGruppe, { titel: string; beschreibung?: string }> = {
  neu: { titel: "Neu", beschreibung: "Wochenübersicht und ausgeglichene Rückstände – verschwinden, sobald sie gelesen sind." },
  ueberfaellig: { titel: "Überfällig" },
  woche: { titel: "Diese Woche", beschreibung: "Bis Sonntag." },
  spaeter: { titel: "Später" },
};

const alsZeile = ({ id, anker, anlass, titel, text, ziel, gelesen, aufgabe, vertrag }: HinweisMitAufgabe) => ({ id, anker, anlass, titel, text, ziel, gelesen, aufgabe, vertrag });

/** „Was steht an“ (Paket „erinnerungen“): eigene Hinweise nach Gruppen, mit Sprung zum Ziel. */
export default async function WasStehtAnSeite() {
  const akteur = await akteurFuerSeite();
  // Paket „nachzug“: Ist ein Merker gesetzt (neues Konto, neue oder geänderte Zuordnung), einmal sofort bestimmen,
  // statt bis zum nächsten Lauf des Workers zu warten. Nur in der eigenen Web-Sitzung; ohne Mitteilung ans Gerät.
  // Dieselbe Anfrage wie die Glocke im Layout: Das Ergebnis ist geteilt, gerechnet wird einmal.
  const geradeGeprueft = akteur.art === "sitzung" ? await aktualisiereMeineErinnerungenVorgemerkt(akteur) : false;
  const { hinweise: liste, gruppen, ausserdem } = await ladeWasStehtAn(akteur);
  const ungelesen = liste.filter((h) => !h.gelesen).length;
  return (
    <>
      <Seitenkopf
        titel="Was steht an"
        erklaerung="Fällige Aufgaben, Fristen und Rückstände in Ihren Objekten. „Als gelesen“ nimmt nur die Zahl an der Glocke weg. Erledigt ist ein Punkt, wenn sein Anlass weg ist; Aufgaben haken Sie hier ab; bei Kündigungsterminen wählen Sie „Diesmal nicht kündigen“."
        aktionen={
          <>
            <ListenKnoepfe ungelesen={ungelesen} />
            <Link href="/einstellungen/erinnerungen" className={buttonKlassen("geist")}>
              <Settings aria-hidden />
              Einstellungen
            </Link>
          </>
        }
      />
      {liste.length === 0 && ausserdem.length === 0 ? (
        <LeererZustand
          icon={BellOff}
          titel="Nichts steht an"
          text={
            <>
              Sobald eine Aufgabe fällig wird, eine Frist näher rückt oder eine Miete ausbleibt, erscheint es hier.{" "}
              {geradeGeprueft
                ? "Eben für Ihre Objekte geprüft; danach prüft die App alle 15 Minuten, sofort mit „Jetzt prüfen“."
                : "Die App prüft alle 15 Minuten und sofort, nachdem Ihnen ein Administrator Objekte zugeordnet hat; jederzeit mit „Jetzt prüfen“."}
            </>
          }
        />
      ) : (
        // Paket „breitbild2“: Gruppen untereinander, die Hinweise darin in Spalten – so bleibt neben einer kurzen Gruppe nichts leer.
        <div className="flex flex-col gap-6">
          {gruppen.map(({ gruppe: g, anzahl, zeilen }) => (
            // höchstens so breit, wie die Zeilen der Gruppe Spalten füllen; ein aufgeklapptes Bündel nutzt die ganze Breite
            <Karte key={g} className="overflow-hidden" style={{ maxWidth: `${(zeilen.some((z) => z.art === "buendel") ? Math.max(2, zeilen.length) : zeilen.length) * 44}rem` }}>
              <KarteKopf titel={`${GRUPPEN_TITEL[g].titel} (${anzahl})`} beschreibung={GRUPPEN_TITEL[g].beschreibung} />
              <HinweisListe zeilen={zeilen.map((z) => (z.art === "einzeln" ? { art: z.art, hinweis: alsZeile(z.hinweis) } : { ...z, hinweise: z.hinweise.map(alsZeile) }))} />
            </Karte>
          ))}
          {ausserdem.length > 0 && (
            <Karte className="max-w-[44rem] overflow-hidden" data-ausserdem>
              <KarteKopf titel={`Außerdem offen (${ausserdem.length})`} beschreibung="Bald fällige Aufgaben und Sammelpunkte; dafür meldet sich die Glocke nicht." />
              <NaechstesZeilen zeilen={ausserdem} />
            </Karte>
          )}
        </div>
      )}
    </>
  );
}
