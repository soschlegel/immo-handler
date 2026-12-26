"use client";

// Entwurf einer ausgehenden E-Mail bearbeiten (Paket „mailversand“): Versandweg, Empfänger, Betreff, Text. „Weiter zur Vorschau“ speichert und zeigt, was
// hinausginge; gesendet wird hier nichts. Geänderte Felder schützt der Wächter vor stillem Verlust.

import { Quote } from "lucide-react";
import { startTransition, useActionState, useEffect, useId, useRef } from "react";
import { speichereMailEntwurfAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { START, type AktionsErgebnis } from "@/components/formular/typen";
import { useWaechter } from "@/components/formular/ungespeichert";
import { Auswahl, type AuswahlOption } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { Textbereich } from "@/components/ui/textbereich";

export function EntwurfFormular({ wege, versandwegId, id, version, an, betreff, text, bekannt, zitat }: { wege: AuswahlOption[]; versandwegId: string; id: string; version: number; an: string[]; betreff: string; text: string; bekannt: { adresse: string; name: string }[]; zitat: string | null }) {
  const basis = useId();
  const waechter = useWaechter();
  const feld = useRef<HTMLTextAreaElement>(null);
  const [zustand, ausloesen, laeuft] = useActionState(async (vorher: AktionsErgebnis, daten: FormData) => {
    const r = await speichereMailEntwurfAktion(vorher, daten);
    if (r.status === "ok") {
      waechter.melde(false);
      zeigeRueckmeldung("Entwurf gespeichert");
    }
    return r;
  }, START);
  useEffect(() => () => waechter.melde(false), [waechter]);
  const fehler = zustand.status === "fehler" ? (zustand.feldFehler ?? {}) : {};
  const geaendert = () => waechter.melde(true, "E-Mail-Entwurf");
  return (
    <form
      noValidate
      aria-label="E-Mail-Entwurf"
      onInput={geaendert}
      onSubmit={(e) => {
        e.preventDefault();
        const daten = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => ausloesen(daten));
      }}
      className="flex flex-col gap-4"
    >
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="baseVersion" value={version} />
      <Formularfeld id={`${basis}-weg`} beschriftung="Versandweg" pflicht fehler={fehler.versandwegId} hinweis="Bestimmt den Absender. Gmail-Postfächer nutzt nur, wem sie gehören.">
        <Auswahl name="versandwegId" optionen={wege} leer="Bitte wählen" defaultValue={versandwegId} />
      </Formularfeld>
      <Formularfeld
        id={`${basis}-an`}
        beschriftung="An"
        pflicht
        fehler={fehler.an}
        hinweis={bekannt.length > 0 ? `Hinterlegt: ${bekannt.map((b) => `${b.adresse} – ${b.name}`).join("; ")}. Mehrere Adressen mit Komma trennen.` : "In den Stammdaten ist keine E-Mail-Adresse hinterlegt. Mehrere Adressen mit Komma trennen."}
      >
        <Eingabefeld name="an" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} defaultValue={an.join(", ")} />
      </Formularfeld>
      <Formularfeld id={`${basis}-betreff`} beschriftung="Betreff" pflicht fehler={fehler.betreff}>
        <Eingabefeld name="betreff" maxLength={200} autoComplete="off" defaultValue={betreff} />
      </Formularfeld>
      <Formularfeld
        id={`${basis}-text`}
        beschriftung="Text"
        pflicht
        fehler={fehler.text}
        hinweis="Nur Text, ohne Formatierung."
        zusatz={
          zitat && (
            <div>
              <Button
                variante="geist"
                groesse="klein"
                onClick={() => {
                  const f = feld.current;
                  if (!f || f.value.includes(zitat)) return;
                  f.value = `${f.value.trimEnd()}\n\n${zitat}`;
                  geaendert();
                }}
              >
                <Quote aria-hidden />
                Ursprüngliche Nachricht zitieren
              </Button>
            </div>
          )
        }
      >
        <Textbereich ref={feld} name="text" rows={16} defaultValue={text} />
      </Formularfeld>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="submit" variante="sekundaer" name="weiter" value="nein" disabled={laeuft}>
          Entwurf speichern
        </Button>
        <Button type="submit" name="weiter" value="ja" disabled={laeuft}>
          {laeuft ? "Bitte warten …" : "Weiter zur Vorschau"}
        </Button>
      </div>
    </form>
  );
}
