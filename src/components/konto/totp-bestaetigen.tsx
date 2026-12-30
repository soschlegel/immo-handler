"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useId } from "react";
import { bestaetigeTotpAktion, type CodesErgebnis } from "@/app/(auth)/konto-aktionen";
import { KopierKnopf } from "@/components/ui/kopier-knopf";
import { useBereit } from "@/components/formular/bereit";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";

/** Code aus der App eingeben; danach die Wiederherstellungscodes genau einmal anzeigen. */
export function TotpBestaetigen() {
  const [zustand, ausloesen, laeuft] = useActionState<CodesErgebnis, FormData>(bestaetigeTotpAktion, START);
  const basis = useId();
  const bereit = useBereit();
  const router = useRouter();

  if (zustand.status === "codes") {
    return (
      <div className="flex flex-col gap-4">
        <Meldung ton="hinweis">
          Der zweite Faktor ist eingerichtet. Diese 10 Wiederherstellungscodes werden nur jetzt angezeigt. Bitte
          ausdrucken oder sicher ablegen: Jeder Code ersetzt einmal den Code aus der App, falls das Telefon fehlt.
        </Meldung>
        <ul className="grid grid-cols-2 gap-2 rounded-lg border border-rand bg-flaeche-2/40 p-3 font-mono text-sm">
          {zustand.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="flex flex-wrap justify-end gap-2">
          <KopierKnopf text={zustand.codes.join("\n")} beschriftung="Codes kopieren" />
          <Button onClick={() => router.refresh()}>Fertig</Button>
        </div>
      </div>
    );
  }

  const fehler = zustand.status === "fehler" ? (zustand.feldFehler ?? {}) : {};
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const daten = new FormData(e.currentTarget);
        startTransition(() => ausloesen(daten));
      }}
    >
      {zustand.status === "fehler" && !fehler.code && <Meldung>{zustand.meldung}</Meldung>}
      <Formularfeld id={`${basis}-code`} beschriftung="Code aus der App" pflicht fehler={fehler.code}>
        <Eingabefeld name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="123456" />
      </Formularfeld>
      <div className="flex justify-end">
        <Button type="submit" disabled={laeuft || !bereit}>
          {laeuft ? "Bitte warten …" : "Bestätigen und aktivieren"}
        </Button>
      </div>
    </form>
  );
}
