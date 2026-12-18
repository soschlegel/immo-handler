"use client";

import { Check, Copy, Plus } from "lucide-react";
import { startTransition, useActionState, useEffect, useId, useState } from "react";
import { legeApiKeyAnAktion, widerrufeApiKeyAktion, type KeyAnlegenErgebnis } from "@/app/(app)/einstellungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { START } from "@/components/formular/typen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";

const SCOPES = [
  { wert: "READ", text: "Nur lesen" },
  { wert: "WRITE", text: "Lesen, anlegen und ändern" },
];

/** Kopier-Knopf mit kurzer Bestätigung. */
export function KopierKnopf({ text, beschriftung = "Kopieren" }: { text: string; beschriftung?: string }) {
  const [kopiert, setKopiert] = useState(false);
  return (
    <Button
      variante="sekundaer"
      groesse="klein"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setKopiert(true);
        setTimeout(() => setKopiert(false), 2000);
      }}
    >
      {kopiert ? <Check aria-hidden /> : <Copy aria-hidden />}
      {kopiert ? "Kopiert" : beschriftung}
    </Button>
  );
}

function AnlegenFormular({ onFertig }: { onFertig: () => void }) {
  const [zustand, ausloesen, laeuft] = useActionState<KeyAnlegenErgebnis, FormData>(legeApiKeyAnAktion, START);
  const basis = useId();
  const fehler = zustand.status === "fehler" ? (zustand.feldFehler ?? {}) : {};

  useEffect(() => {
    if (zustand.status === "neu") document.getElementById(`${basis}-key`)?.focus();
  }, [zustand, basis]);

  if (zustand.status === "neu") {
    return (
      <div className="flex flex-col gap-4">
        <Meldung ton="hinweis">
          Der Key für „{zustand.name}“ wird nur jetzt angezeigt. Bitte sofort kopieren und sicher ablegen; später
          lässt er sich nicht mehr anzeigen, nur widerrufen.
        </Meldung>
        <Formularfeld id={`${basis}-key`} beschriftung="API-Key">
          <Eingabefeld readOnly value={zustand.key} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        </Formularfeld>
        <div className="flex flex-wrap justify-end gap-2">
          <KopierKnopf text={zustand.key} beschriftung="Key kopieren" />
          <Button onClick={onFertig}>Fertig</Button>
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const daten = new FormData(e.currentTarget);
        startTransition(() => ausloesen(daten));
      }}
    >
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      <Formularfeld id={`${basis}-name`} beschriftung="Name" pflicht hinweis="Wofür der Key gedacht ist, z. B. „Claude Desktop“." fehler={fehler.name}>
        <Eingabefeld name="name" autoComplete="off" maxLength={100} />
      </Formularfeld>
      <Formularfeld id={`${basis}-scope`} beschriftung="Rechte" pflicht fehler={fehler.scope}>
        <Auswahl name="scope" optionen={SCOPES} defaultValue="READ" />
      </Formularfeld>
      <Formularfeld
        id={`${basis}-ablauf`}
        beschriftung="Gültig bis (optional)"
        hinweis="Leer lassen für unbegrenzt. Der Key gilt bis zum Ende dieses Tages."
        fehler={fehler.laeuftAb}
      >
        <Eingabefeld type="date" name="laeuftAb" />
      </Formularfeld>
      <p className="text-xs text-gedaempft">
        Ein Key handelt in Ihrem Namen und hat höchstens Ihre Rechte. Löschen und Verwaltung sind mit Keys nie möglich.
      </p>
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <Button variante="sekundaer" onClick={onFertig} disabled={laeuft}>
          Abbrechen
        </Button>
        <Button type="submit" disabled={laeuft}>
          {laeuft ? "Bitte warten …" : "Key anlegen"}
        </Button>
      </div>
    </form>
  );
}

/** Knopf „API-Key anlegen“ mit Dialog; zeigt den neuen Key genau einmal. */
export function KeyAnlegen({ primaer = false }: { primaer?: boolean }) {
  const [offen, setOffen] = useState(false);
  // Neuer Schlüssel je Öffnen: Formular und angezeigter Key werden beim Schließen verworfen.
  const [runde, setRunde] = useState(0);
  const schliessen = () => {
    setOffen(false);
    setRunde((r) => r + 1);
  };
  return (
    <>
      <Button variante={primaer ? "primaer" : "sekundaer"} groesse="klein" onClick={() => setOffen(true)}>
        <Plus aria-hidden />
        API-Key anlegen
      </Button>
      <Dialog offen={offen} onSchliessen={schliessen} titel="API-Key anlegen" beschreibung="Für Programme (REST) und KI-Assistenten (MCP).">
        {offen && <AnlegenFormular key={runde} onFertig={schliessen} />}
      </Dialog>
    </>
  );
}

export function KeyWiderrufen({ id, name }: { id: string; name: string }) {
  return (
    <FormularDialog
      knopf="Widerrufen"
      knopfVariante="geist"
      titel={`API-Key „${name}“ widerrufen?`}
      aktion={widerrufeApiKeyAktion}
      felder={[]}
      versteckt={{ id }}
      absenden="Widerrufen"
      absendenVariante="gefahr"
      vorspann={
        <p className="text-gedaempft">
          Programme und Assistenten mit diesem Key verlieren sofort den Zugriff. Das lässt sich nicht rückgängig machen.
        </p>
      }
    />
  );
}
