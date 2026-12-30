"use client";

// „Konto führen ab …“ (Paket „mietkonto“, Altbestand): Datum und optional Anfangssaldo eingeben, dann zeigt eine
// Rückfrage, was sich am Saldo ändert (Vorschau im Dienst, nichts gespeichert), erst danach wird übernommen.

import { useState, useTransition } from "react";
import { setzeKontoAbAktion, vorschauKontoAbAktion } from "@/app/(app)/mietverhaeltnisse/mietkonto-aktionen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";

type Vorschau = Extract<Awaited<ReturnType<typeof vorschauKontoAbAktion>>, { ok: true }>;

export function KontoAbDialog({
  mietverhaeltnisId,
  baseVersion,
  kontoAb,
  anfangssaldo,
}: {
  mietverhaeltnisId: string;
  baseVersion: number;
  /** „JJJJ-MM-TT“ oder leer */
  kontoAb: string;
  /** Euro-Text mit Vorzeichen oder leer */
  anfangssaldo: string;
}) {
  const [offen, setOffen] = useState(false);
  const [ab, setAb] = useState(kontoAb);
  const [saldo, setSaldo] = useState(anfangssaldo);
  const [vorschau, setVorschau] = useState<Vorschau | null>(null);
  const [fehler, setFehler] = useState<{ meldung: string; felder: Record<string, string> } | null>(null);
  const [laeuft, starte] = useTransition();

  const schliessen = () => {
    setOffen(false);
    setVorschau(null);
    setFehler(null);
  };

  const pruefen = () =>
    starte(async () => {
      setFehler(null);
      const r = await vorschauKontoAbAktion(mietverhaeltnisId, { kontoAb: ab, anfangssaldo: saldo });
      if (!r.ok) setFehler({ meldung: r.meldung, felder: r.feldFehler });
      else setVorschau(r);
    });

  const uebernehmen = () =>
    starte(async () => {
      const daten = new FormData();
      daten.set("id", mietverhaeltnisId);
      daten.set("baseVersion", String(baseVersion));
      daten.set("kontoAb", ab);
      daten.set("anfangssaldo", saldo);
      const r = await setzeKontoAbAktion({ status: "start" }, daten);
      if (r.status === "fehler") {
        setVorschau(null);
        setFehler({ meldung: r.meldung, felder: r.feldFehler ?? {} });
        return;
      }
      zeigeRueckmeldung("Übernommen");
      schliessen();
    });

  const datum = (iso: string | null) => (iso ? formatiereDatum(leseDatum(iso)) : "Mietbeginn");

  return (
    <>
      <Button variante="sekundaer" groesse="klein" onClick={() => setOffen(true)}>
        Konto führen ab …
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={schliessen}
        titel="Konto führen ab …"
        beschreibung="Für den Altbestand: Frühere Monate gelten als ausgeglichen. Forderungen und Zahlungen vor dem Monat zählen dann nicht. Leer = ab Mietbeginn (alles zählt)."
        className="max-w-xl"
      >
        {!vorschau ? (
          <form
            method="post"
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              pruefen();
            }}
          >
            {fehler?.meldung && !Object.keys(fehler.felder).length && <Meldung>{fehler.meldung}</Meldung>}
            <Formularfeld id="konto-ab" beschriftung="Konto führen ab (Monat)" hinweis="Es zählt der ganze Monat dieses Tages." fehler={fehler?.felder.kontoAb}>
              <Eingabefeld id="konto-ab" type="date" value={ab} onChange={(e) => setAb(e.target.value)} />
            </Formularfeld>
            <Formularfeld
              id="konto-anfang"
              beschriftung="Anfangssaldo (optional)"
              hinweis="Rückstand zu diesem Tag als Betrag (z. B. 120), ein Guthaben mit Minus (z. B. −50)."
              fehler={fehler?.felder.anfangssaldo}
            >
              <Eingabefeld id="konto-anfang" inputMode="decimal" value={saldo} onChange={(e) => setSaldo(e.target.value)} />
            </Formularfeld>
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
          <div className="flex flex-col gap-4 text-sm">
            <p>
              Konto geführt ab <strong>{datum(vorschau.kontoAb)}</strong>
              {vorschau.anfangssaldoCent !== 0 &&
                (vorschau.anfangssaldoCent > 0
                  ? `, Rückstand zu Beginn ${euroText(vorschau.anfangssaldoCent)}`
                  : `, Guthaben zu Beginn ${euroText(-vorschau.anfangssaldoCent)}`)}
              .
            </p>
            <dl className="grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1 tabular-nums">
              <dt />
              <dd className="text-xs font-medium text-gedaempft">bisher</dd>
              <dd className="text-xs font-medium text-gedaempft">danach</dd>
              <dt className="text-gedaempft">Saldo</dt>
              <dd>{euroText(vorschau.vorherSaldoCent)}</dd>
              <dd className="font-medium">{euroText(vorschau.nachherSaldoCent)}</dd>
              <dt className="text-gedaempft">Rückstand</dt>
              <dd>{euroText(vorschau.vorherRueckstandCent)}</dd>
              <dd className="font-medium">{euroText(vorschau.nachherRueckstandCent)}</dd>
            </dl>
            {vorschau.entfallendeForderungen > 0 && (
              <p className="text-gedaempft">
                {vorschau.entfallendeForderungen === 1 ? "1 Forderung zählt" : `${vorschau.entfallendeForderungen} Forderungen zählen`} dann nicht
                mehr. Buchungen bleiben unverändert; rückgängig machen geht jederzeit (Feld leeren).
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variante="geist" onClick={() => setVorschau(null)}>
                Zurück
              </Button>
              <Button onClick={uebernehmen} disabled={laeuft}>
                Übernehmen
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
