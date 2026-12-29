"use client";

// „Mietzahlung erfassen“ (Paket „mietkonto“): Datum, Betrag, Verwendungszweck; vor dem Speichern zeigt der Dialog die
// Aufteilung auf Monate, Miete und Vorauszahlung (Vorschau im Dienst, nichts gespeichert).

import { Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { erfasseMietzahlungAktion, vorschauMietzahlungAktion } from "@/app/(app)/mietverhaeltnisse/mietkonto-aktionen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { euroText } from "@/lib/geld";

type Vorschau = Extract<Awaited<ReturnType<typeof vorschauMietzahlungAktion>>, { ok: true }>;

export function MietzahlungDialog({
  mietverhaeltnisId,
  mieter,
  datum,
  betrag,
  hervorgehoben = true,
}: {
  mietverhaeltnisId: string;
  mieter: string;
  /** Vorbelegung „JJJJ-MM-TT“ */
  datum: string;
  /** Vorbelegung als Euro-Text */
  betrag: string;
  /** passt zum Stand (`mietzahlungPasst`) */
  hervorgehoben?: boolean;
}) {
  const [offen, setOffen] = useState(false);
  const [werte, setWerte] = useState({ datum, betrag, beschreibung: "" });
  const [vorschau, setVorschau] = useState<Vorschau | null>(null);
  const [fehler, setFehler] = useState<{ meldung: string; felder: Record<string, string> } | null>(null);
  const [laeuft, starte] = useTransition();

  const oeffnen = () => {
    setWerte({ datum, betrag, beschreibung: "" });
    setVorschau(null);
    setFehler(null);
    setOffen(true);
  };
  const schliessen = () => setOffen(false);
  const setze = (name: keyof typeof werte) => (e: React.ChangeEvent<HTMLInputElement>) => setWerte({ ...werte, [name]: e.target.value });

  const pruefen = () =>
    starte(async () => {
      setFehler(null);
      const r = await vorschauMietzahlungAktion(mietverhaeltnisId, { datum: werte.datum, betrag: werte.betrag });
      if (!r.ok) setFehler({ meldung: r.meldung, felder: r.feldFehler });
      else setVorschau(r);
    });

  const erfassen = () =>
    starte(async () => {
      const daten = new FormData();
      daten.set("mietverhaeltnisId", mietverhaeltnisId);
      for (const [k, v] of Object.entries(werte)) daten.set(k, v);
      const r = await erfasseMietzahlungAktion({ status: "start" }, daten);
      if (r.status === "fehler") {
        setVorschau(null);
        setFehler({ meldung: r.meldung, felder: r.feldFehler ?? {} });
        return;
      }
      zeigeRueckmeldung((r.status === "ok" && r.hinweis) || "Erfasst");
      schliessen();
    });

  return (
    <>
      <Button groesse="klein" variante={hervorgehoben ? "primaer" : "sekundaer"} onClick={oeffnen}>
        <Plus aria-hidden />
        Mietzahlung erfassen
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={schliessen}
        titel="Mietzahlung erfassen"
        beschreibung={`Überweisung von ${mieter}. Die App verteilt sie Monat für Monat ab dem ältesten offenen Monat, je Monat erst auf die Kaltmiete, dann auf die Nebenkosten-Vorauszahlung. Eine Nachzahlung aus einer Nebenkostenabrechnung buchen Sie bitte als Buchung der Kategorie „Nebenkosten-Abrechnung“.`}
        className="max-w-xl"
      >
        {!vorschau ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              pruefen();
            }}
          >
            {fehler?.meldung && !Object.keys(fehler.felder).length && <Meldung>{fehler.meldung}</Meldung>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Formularfeld id="mz-datum" beschriftung="Datum der Zahlung" pflicht fehler={fehler?.felder.datum}>
                <Eingabefeld id="mz-datum" type="date" value={werte.datum} onChange={setze("datum")} required />
              </Formularfeld>
              <Formularfeld id="mz-betrag" beschriftung="Betrag" pflicht hinweis="Die ganze Überweisung, z. B. die Warmmiete." fehler={fehler?.felder.betrag}>
                <Eingabefeld id="mz-betrag" inputMode="decimal" value={werte.betrag} onChange={setze("betrag")} required />
              </Formularfeld>
              <Formularfeld id="mz-zweck" beschriftung="Verwendungszweck" className="sm:col-span-2" fehler={fehler?.felder.beschreibung}>
                <Eingabefeld id="mz-zweck" value={werte.beschreibung} onChange={setze("beschreibung")} placeholder="Mietzahlung" />
              </Formularfeld>
            </div>
            <div className="flex justify-end gap-2">
              <Button variante="geist" onClick={schliessen}>
                Abbrechen
              </Button>
              <Button type="submit" disabled={laeuft}>
                Weiter
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4 text-sm" data-aufteilung>
            <p>
              Gebucht werden <strong>{euroText(vorschau.mieteCent)} Miete</strong>
              {vorschau.vorauszahlungCent > 0 && (
                <>
                  {" "}
                  und <strong>{euroText(vorschau.vorauszahlungCent)} Nebenkosten-Vorauszahlung</strong>
                </>
              )}
              .
            </p>
            {vorschau.monate.length > 0 && (
              <ul className="divide-y divide-rand rounded-lg border border-rand">
                {vorschau.monate.map((m) => (
                  <li key={m.text} className="flex flex-wrap justify-between gap-2 px-3 py-2 tabular-nums">
                    <span>{m.text}</span>
                    <span>
                      {euroText(m.kaltCent)} Miete{m.nkCent > 0 && ` · ${euroText(m.nkCent)} Vorauszahlung`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {vorschau.ueberschussCent > 0 && (
              <p className="text-gedaempft">{euroText(vorschau.ueberschussCent)} gehen über die nächsten zwölf Monate hinaus und zählen als Miete (Guthaben).</p>
            )}
            <div className="flex justify-end gap-2">
              <Button variante="geist" onClick={() => setVorschau(null)}>
                Zurück
              </Button>
              <Button onClick={erfassen} disabled={laeuft}>
                Erfassen
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
