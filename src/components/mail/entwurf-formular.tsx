"use client";

// Entwurf einer ausgehenden E-Mail bearbeiten (Paket „mailversand“): Versandweg, Empfänger, Betreff, Text. „Weiter zur Vorschau“ speichert und zeigt, was
// hinausginge; gesendet wird hier nichts. Geänderte Felder schützt der Wächter vor stillem Verlust.

import { Plus, Quote } from "lucide-react";
import { startTransition, useActionState, useId, useRef } from "react";
import { speichereMailEntwurfAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { START, type AktionsErgebnis } from "@/components/formular/typen";
import { useUngespeichert } from "@/components/formular/ungespeichert";
import { Auswahl, type AuswahlOption } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { Textbereich } from "@/components/ui/textbereich";
import { gleicheAdresse } from "@/lib/mail/regeln";

export function EntwurfFormular({ wege, versandwegId, id, version, an, betreff, text, bekannt, zurWahl = false, zitat }: { wege: AuswahlOption[]; versandwegId: string; id: string; version: number; an: string[]; betreff: string; text: string; bekannt: { adresse: string; name: string }[]; /** Empfänger offen: bekannte Adressen als Knöpfe statt im Hinweis */ zurWahl?: boolean; zitat: string | null }) {
  const basis = useId();
  const formular = useRef<HTMLFormElement>(null);
  const melde = useUngespeichert("E-Mail-Entwurf", { bereich: formular });
  const feld = useRef<HTMLTextAreaElement>(null);
  const anFeld = useRef<HTMLInputElement>(null);
  const [zustand, ausloesen, laeuft] = useActionState(async (vorher: AktionsErgebnis, daten: FormData) => {
    const r = await speichereMailEntwurfAktion(vorher, daten);
    if (r.status === "ok") {
      melde(false);
      zeigeRueckmeldung("Entwurf gespeichert");
    }
    return r;
  }, START);
  const fehler = zustand.status === "fehler" ? (zustand.feldFehler ?? {}) : {};
  const geaendert = () => melde(true);
  return (
    <form
      ref={formular}
      method="post"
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
        hinweis={zurWahl ? `${bekannt.length > 0 ? "Adresse eintragen oder unten übernehmen." : "Zu diesem Ort ist keine E-Mail-Adresse hinterlegt."} Mehrere Adressen mit Komma trennen.` : bekannt.length > 0 ? `Hinterlegt: ${bekannt.map((b) => `${b.adresse} – ${b.name}`).join("; ")}. Mehrere Adressen mit Komma trennen.` : "In den Stammdaten ist keine E-Mail-Adresse hinterlegt. Mehrere Adressen mit Komma trennen."}
        zusatz={
          zurWahl &&
          bekannt.length > 0 && (
            <div role="group" aria-label="Hinterlegte Adressen" className="flex flex-wrap gap-2">
              {bekannt.map((b) => (
                <Button
                  key={b.adresse}
                  variante="sekundaer"
                  groesse="klein"
                  title={b.adresse}
                  className="h-auto min-h-9 max-w-full py-1.5 text-left whitespace-normal"
                  onClick={() => {
                    const f = anFeld.current;
                    if (!f) return;
                    const bisher = f.value.split(/[,;]/).map((t) => t.trim()).filter(Boolean);
                    if (bisher.some((t) => gleicheAdresse(t, b.adresse))) return;
                    f.value = [...bisher, b.adresse].join(", ");
                    geaendert();
                  }}
                >
                  <Plus aria-hidden />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{b.name}</span>
                </Button>
              ))}
            </div>
          )
        }
      >
        <Eingabefeld ref={anFeld} name="an" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} defaultValue={an.join(", ")} />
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
