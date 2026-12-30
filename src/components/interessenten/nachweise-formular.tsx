"use client";

// Nachweise über den Link nach der Entscheidung hochladen und wieder entfernen (Paket „interessenten“): je Datei eine Anfrage, damit
// jede für sich geprüft wird. Fotos verkleinert schon der Browser; maßgeblich prüft und kodiert der Server neu.

import { FileCheck2 } from "lucide-react";
import { startTransition, useActionState, useRef, useState } from "react";
import { verkleinereFoto } from "@/components/dokumente/foto-verkleinern";
import { START, type Aktion, type AktionsErgebnis } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { Formularfeld } from "@/components/ui/formularfeld";
import { cn } from "@/lib/cn";
import { UNTERLAGE_TEXT, type UnterlageArt } from "@/lib/interessenten/arten";
import { HINWEIS_UNTERLAGEN } from "@/lib/interessenten/fragen";
import { istFoto } from "@/lib/fotos-dokument";

export interface Nachweis {
  id: string;
  art: UnterlageArt;
  /** „PDF“ oder „Foto“ */
  typ: string;
  am: string;
}

function Entfernen({ id, name, aktion }: { id: string; name: string; aktion: Aktion }) {
  const [zustand, ausloesen, laeuft] = useActionState(aktion, START);
  return (
    <form
      method="post"
      className="shrink-0"
      onSubmit={(e) => {
        e.preventDefault();
        const daten = new FormData(e.currentTarget);
        startTransition(() => ausloesen(daten));
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="geist" groesse="klein" disabled={laeuft} aria-label={`${name} entfernen`}>
        Entfernen
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs text-fehler">
          {zustand.meldung}
        </p>
      )}
    </form>
  );
}

function Hochladen({ art, aktion, voll }: { art: UnterlageArt; aktion: Aktion; voll: boolean }) {
  const [vorbereitung, setVorbereitung] = useState(false);
  const formular = useRef<HTMLFormElement>(null);
  const [zustand, ausloesen, laeuft] = useActionState(async (vorher: AktionsErgebnis, daten: FormData) => {
    const r = await aktion(vorher, daten);
    if (r.status === "ok") formular.current?.reset();
    return r;
  }, START);
  const arbeitet = vorbereitung || laeuft;
  return (
    <form
      method="post"
      ref={formular}
      className="flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const daten = new FormData(e.currentTarget);
        const d = daten.get("datei");
        if (d instanceof File && d.size > 0 && istFoto({ name: d.name, typ: d.type })) {
          setVorbereitung(true);
          daten.set("datei", (await verkleinereFoto(d)).datei);
          setVorbereitung(false);
        }
        startTransition(() => ausloesen(daten));
      }}
    >
      <input type="hidden" name="art" value={art} />
      <Formularfeld id={`nachweis-${art}`} beschriftung={UNTERLAGE_TEXT[art]} hinweis={HINWEIS_UNTERLAGEN[art]} fehler={zustand.status === "fehler" ? zustand.meldung : undefined}>
        <input type="file" name="datei" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={voll} className={cn(FELD_KLASSEN, "h-auto min-w-0 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text")} />
      </Formularfeld>
      <div className="[&>button]:h-auto [&>button]:min-h-10 [&>button]:py-1.5">
        <Button type="submit" variante="sekundaer" groesse="normal" disabled={arbeitet || voll}>
          {arbeitet ? "Wird hochgeladen …" : `${UNTERLAGE_TEXT[art]} hochladen`}
        </Button>
      </div>
    </form>
  );
}

export function NachweiseFormular({ arten, vorhanden, max, hochladen, entfernen }: { arten: UnterlageArt[]; vorhanden: Nachweis[]; max: number; hochladen: Aktion; entfernen: Aktion }) {
  return (
    <div className="flex flex-col gap-5">
      {vorhanden.length > 0 && (
        <ul className="divide-y divide-rand rounded-lg border border-rand" aria-label="Hochgeladene Nachweise">
          {vorhanden.map((n) => (
            <li key={n.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <FileCheck2 className="size-4 shrink-0 text-erfolg" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{UNTERLAGE_TEXT[n.art]}</span>
                <span className="block text-xs text-gedaempft">
                  {n.typ}, hochgeladen am {n.am}
                </span>
              </span>
              <Entfernen id={n.id} name={UNTERLAGE_TEXT[n.art]} aktion={entfernen} />
            </li>
          ))}
        </ul>
      )}
      {vorhanden.length >= max && <p className="text-sm text-gedaempft">Es sind schon {max} Dateien hochgeladen. Entfernen Sie eine, um eine andere hochzuladen.</p>}
      {arten.map((a) => (
        <Hochladen key={a} art={a} aktion={hochladen} voll={vorhanden.length >= max} />
      ))}
    </div>
  );
}
