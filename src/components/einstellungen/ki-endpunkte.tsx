"use client";

import { Pencil, PlugZap, Plus, Power, PowerOff } from "lucide-react";
import { startTransition, useActionState, useEffect, useId, useState } from "react";
import {
  aendereKiEndpunktAktion,
  legeKiEndpunktAnAktion,
  schalteKiEndpunktAktion,
  testeKiEndpunktAktion,
  type KiTestErgebnis,
} from "@/app/(app)/einstellungen/aktionen";
import { START } from "@/components/formular/typen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { FormularFenster, useFormularFenster } from "@/components/formular/detailfeld";
import { formularName } from "@/lib/formular/adresse";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import type { KiEndpunktAnsicht } from "@/server/dienste/ki-endpunkte";
import { ART_BEZEICHNUNG, type KiEndpunktArt } from "@/server/ki/endpunkt";

const ARTEN = [
  { wert: "OPENAI_KOMPATIBEL", text: "OpenAI-kompatibel (Ollama, LM Studio, …)" },
  { wert: "ANTHROPIC", text: ART_BEZEICHNUNG.ANTHROPIC },
];

function Haken({ name, beschriftung, hinweis, standard }: { name: string; beschriftung: string; hinweis?: string; standard?: boolean }) {
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={standard} className="mt-0.5 size-4 shrink-0 accent-akzent" />
      <span>
        <span className="font-medium">{beschriftung}</span>
        {hinweis && <span className="mt-0.5 block text-xs text-gedaempft">{hinweis}</span>}
      </span>
    </label>
  );
}

function EndpunktFormular({ endpunkt, onFertig, onAbbrechen }: { endpunkt?: KiEndpunktAnsicht; onFertig: () => void; onAbbrechen: () => void }) {
  const [zustand, ausloesen, laeuft] = useActionState(endpunkt ? aendereKiEndpunktAktion : legeKiEndpunktAnAktion, START);
  const [art, setArt] = useState<KiEndpunktArt>(endpunkt?.art ?? "OPENAI_KOMPATIBEL");
  const basis = useId();
  const fehler = zustand.status === "fehler" ? (zustand.feldFehler ?? {}) : {};
  const openai = art === "OPENAI_KOMPATIBEL";

  useEffect(() => {
    if (zustand.status === "ok") onFertig();
    // Nur auf ein neues Ergebnis reagieren.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zustand]);

  let keyHinweis: string;
  if (endpunkt?.keyNichtLesbar) keyHinweis = "Der hinterlegte Key lässt sich nicht mehr lesen – bitte neu eingeben.";
  else if (endpunkt?.keyHinterlegt) {
    keyHinweis = `Key hinterlegt${endpunkt.keyEnde ? ` (endet auf …${endpunkt.keyEnde})` : ""}. Leer lassen, um ihn zu behalten.`;
  } else keyHinweis = openai ? "Optional – lokale Server wie Ollama brauchen keinen." : "Pflicht. Beginnt meist mit „sk-ant-“.";

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const daten = new FormData(e.currentTarget);
        startTransition(() => ausloesen(daten));
      }}
    >
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      {endpunkt && (
        <>
          <input type="hidden" name="id" value={endpunkt.id} />
          <input type="hidden" name="baseVersion" value={endpunkt.version} />
        </>
      )}
      <div className="felder-raster">
        <Formularfeld id={`${basis}-name`} beschriftung="Name" pflicht fehler={fehler.name}>
          <Eingabefeld name="name" autoComplete="off" maxLength={100} defaultValue={endpunkt?.name} placeholder="z. B. Ollama im Keller" />
        </Formularfeld>
        <Formularfeld id={`${basis}-art`} beschriftung="Art" pflicht fehler={fehler.art}>
          <Auswahl name="art" optionen={ARTEN} value={art} onChange={(e) => setArt(e.target.value as KiEndpunktArt)} />
        </Formularfeld>
        {openai && (
          <Formularfeld
            id={`${basis}-url`}
            beschriftung="Adresse"
            pflicht
            fehler={fehler.basisUrl}
            className="sm:col-span-2"
            hinweis="Basisadresse der OpenAI-kompatiblen Schnittstelle, ohne „/chat/completions“. Adressen im eigenen Netz und localhost sind erlaubt."
          >
            <Eingabefeld
              name="basisUrl"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              defaultValue={endpunkt?.basisUrl ?? ""}
              placeholder="http://localhost:11434/v1"
              className="font-mono text-xs"
            />
          </Formularfeld>
        )}
        <Formularfeld
          id={`${basis}-modell`}
          beschriftung="Modell"
          pflicht
          fehler={fehler.modell}
          hinweis={openai ? "Name wie beim Server, z. B. „llama3.2“ oder „qwen2.5:7b“." : "z. B. „claude-opus-5-5“."}
        >
          <Eingabefeld
            name="modell"
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
            defaultValue={endpunkt?.modell ?? (openai ? "" : "claude-opus-5-5")}
            key={endpunkt ? "fest" : art}
          />
        </Formularfeld>
        <Formularfeld id={`${basis}-key`} beschriftung="API-Key" pflicht={!openai && !endpunkt?.keyHinterlegt} fehler={fehler.apiKey} hinweis={keyHinweis}>
          <Eingabefeld name="apiKey" type="password" autoComplete="new-password" spellCheck={false} maxLength={500} />
        </Formularfeld>
      </div>
      {openai && endpunkt?.keyHinterlegt && <Haken name="keyEntfernen" beschriftung="Hinterlegten Key entfernen" />}
      {openai && (
        <Haken
          name="kannDateien"
          beschriftung="Kann Dateien lesen (Bilder und PDF)"
          standard={endpunkt?.kannDateien ?? false}
          hinweis="Nur für Modelle mit Bildverarbeitung. Ohne Haken geht ausschließlich der ausgelesene Text des Dokuments an das Modell; gescannte PDFs und Bilder lassen sich dann nicht auswerten."
        />
      )}
      <div className="formular-knoepfe flex flex-wrap justify-end gap-2 pt-1">
        <Button variante="sekundaer" onClick={onAbbrechen} disabled={laeuft}>
          Abbrechen
        </Button>
        <Button type="submit" disabled={laeuft}>
          {laeuft ? "Bitte warten …" : "Speichern"}
        </Button>
      </div>
    </form>
  );
}

/** „KI-Endpunkt anlegen“ bzw. „Bearbeiten“ (Detailfeld). */
export function KiEndpunktDialog({ endpunkt, primaer = false }: { endpunkt?: KiEndpunktAnsicht; primaer?: boolean }) {
  const fenster = useFormularFenster(formularName("ki-endpunkt", endpunkt?.id));
  return (
    <>
      <Button variante={endpunkt ? "geist" : primaer ? "primaer" : "sekundaer"} groesse="klein" {...fenster.knopf}>
        {endpunkt ? <Pencil aria-hidden /> : <Plus aria-hidden />}
        {endpunkt ? "Bearbeiten" : "KI-Endpunkt anlegen"}
      </Button>
      <FormularFenster
        fenster={fenster}
        titel={endpunkt ? `„${endpunkt.name}“ bearbeiten` : "KI-Endpunkt anlegen"}
        beschreibung="Anthropic mit API-Key oder ein lokales bzw. anderes Modell über eine OpenAI-kompatible Adresse."
        className="max-w-2xl"
      >
        {fenster.offen && <EndpunktFormular endpunkt={endpunkt} onFertig={fenster.fertig} onAbbrechen={fenster.abbrechen} />}
      </FormularFenster>
    </>
  );
}

const SEKUNDEN = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** „Verbindung testen“ mit Ergebnis (Dauer bzw. Fehlermeldung) darunter. */
export function KiEndpunktTesten({ id }: { id: string }) {
  const [zustand, ausloesen, laeuft] = useActionState<KiTestErgebnis, FormData>(testeKiEndpunktAktion, START);
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <Button
        variante="sekundaer"
        groesse="klein"
        disabled={laeuft}
        onClick={() => {
          const daten = new FormData();
          daten.set("id", id);
          startTransition(() => ausloesen(daten));
        }}
      >
        <PlugZap aria-hidden />
        {laeuft ? "Teste …" : "Verbindung testen"}
      </Button>
      {zustand.status === "test" && (
        <p role="status" className={zustand.ok ? "text-xs font-medium text-erfolg" : "text-xs font-medium break-words text-fehler"}>
          {zustand.ok ? "Verbindung ok" : "Fehlgeschlagen"} ({SEKUNDEN.format(zustand.dauerMs / 1000)} s): {zustand.meldung}
        </p>
      )}
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
    </div>
  );
}

/** Aktivieren bzw. Deaktivieren. */
export function KiEndpunktSchalten({ id, aktiv }: { id: string; aktiv: boolean }) {
  const [zustand, ausloesen, laeuft] = useActionState(schalteKiEndpunktAktion, START);
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        variante={aktiv ? "geist" : "primaer"}
        groesse="klein"
        disabled={laeuft}
        onClick={() => {
          const daten = new FormData();
          daten.set("id", id);
          daten.set("aktiv", aktiv ? "nein" : "ja");
          startTransition(() => ausloesen(daten));
        }}
      >
        {aktiv ? <PowerOff aria-hidden /> : <Power aria-hidden />}
        {aktiv ? "Deaktivieren" : "Aktivieren"}
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
    </div>
  );
}
