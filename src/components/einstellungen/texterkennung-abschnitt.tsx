// Einstellungen › Automatik › Texterkennung (Paket „ocr“): Zustand der Programme, Grenzen, Zahlen und der
// Nachlauf für Dokumente ohne Text.

import Link from "next/link";
import type { ReactNode } from "react";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import type { texterkennungStand } from "@/server/dienste/texterkennung";
import { NachlaufKnopf } from "./texterkennung-knopf";

type Stand = Awaited<ReturnType<typeof texterkennungStand>>;

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });

function Zahl({ titel, wert, hinweis }: { titel: string; wert: number; hinweis?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-gedaempft">{titel}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums">{wert.toLocaleString("de-DE")}</dd>
      {hinweis && <dd className="text-xs text-gedaempft">{hinweis}</dd>}
    </div>
  );
}

export function TexterkennungAbschnittInhalt({ stand }: { stand: Stand }) {
  const v = stand.verfuegbarkeit;
  const inArbeit = stand.ausstehend + stand.laeuft;
  return (
    <>
      {v.verfuegbar ? (
        <Meldung ton="hinweis">
          Bereit: {v.version} mit deutschen Sprachdaten{v.osd ? " und Lage-Erkennung" : ""}. Grenzen: die ersten{" "}
          {stand.grenzen.maxSeiten} Seiten, Dateien bis {stand.grenzen.maxMb} MB, {stand.grenzen.zeitlimitSekunden} s je Seite.
        </Meldung>
      ) : (
        <Meldung ton="hinweis">{v.meldung} Dokumente ohne Text bleiben so, bis die Texterkennung verfügbar ist.</Meldung>
      )}
      <Karte>
        <dl className="grid gap-x-6 gap-y-4 px-5 py-4 sm:grid-cols-3 lg:grid-cols-6">
          <Zahl titel="Dokumente ohne Text" wert={stand.ohneText} />
          <Zahl titel="davon geeignet" wert={stand.geeignet} hinweis="PDF oder Bild, kein Foto" />
          <Zahl titel="noch nicht erkannt" wert={stand.nachlauf} />
          <Zahl titel="geplant oder läuft" wert={inArbeit} />
          <Zahl titel="per Texterkennung" wert={stand.erkannt} hinweis={stand.ohneErgebnis > 0 ? `${stand.ohneErgebnis} ohne lesbaren Text` : undefined} />
          <Zahl titel="gescheitert" wert={stand.fehler} />
        </dl>
        <div className="flex flex-col gap-2 border-t border-rand px-5 py-4">
          <NachlaufKnopf anzahl={stand.nachlauf} verfuegbar={v.verfuegbar} />
          {inArbeit > 0 && (
            <p className="text-xs text-gedaempft">
              Der Worker erkennt nacheinander, immer nur wenige Dokumente auf einmal (andere Aufgaben kommen dazwischen).
              Seite später neu laden, um den Fortschritt zu sehen.
            </p>
          )}
        </div>
        {stand.letzteFehler.length > 0 && (
          <ul className="divide-y divide-rand border-t border-rand">
            {stand.letzteFehler.map((f) => (
              <li key={f.id} className="flex flex-col gap-0.5 px-5 py-3 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <Abzeichen ton="fehler">gescheitert</Abzeichen>
                  <Link href={`/dokumente/${f.id}`} className="font-medium break-words text-akzent underline-offset-4 hover:underline">
                    {f.titel}
                  </Link>
                  {f.ocrAm && <span className="text-xs text-gedaempft">{ZEIT.format(f.ocrAm)}</span>}
                </span>
                {f.ocrFehler && <span className="text-xs break-words text-gedaempft">{f.ocrFehler}</span>}
              </li>
            ))}
          </ul>
        )}
      </Karte>
      <p className="max-w-3xl text-xs text-gedaempft">
        Die Texterkennung läuft im eigenen Worker-Container; keine Datei und kein Text verlässt den Server. Sie greift
        automatisch bei neuen Scans und Fotos von Schriftstücken; der Nachlauf holt sie für bereits abgelegte Dokumente
        nach. Erkannter Text ist gekennzeichnet und kann Fehler enthalten. Mehrfaches Starten legt nichts doppelt an.
      </p>
    </>
  );
}
