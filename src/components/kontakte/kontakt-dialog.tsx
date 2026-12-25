"use client";

// „Kontakt anlegen“ mit dem Hinweis auf vorhandene Kontakte (Paket „kontakte“). Eigene Client-Komponente, weil `zusatz` nur aus
// Client-Komponenten kommt. Der Dienst schickt die Treffer im Feldfehler „dubletten“ (JSON); die Wahl geht als Feld „dublette“
// zurück: „neu“ oder die Id des vorhandenen Kontakts, der dann dem Objekt zugeordnet wird.

import Link from "next/link";
import { legeKontaktAnAktion } from "@/app/(app)/kontakte/aktionen";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import type { MoeglicheDublette } from "@/server/dienste/kontakt-dubletten";

function DublettenHinweis({ treffer }: { treffer: MoeglicheDublette[] }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-warnung/40 bg-warnung-weich px-3.5 py-3 text-sm" data-testid="dubletten">
      <legend className="sr-only">Vorhandene Kontakte</legend>
      <ul className="flex flex-col gap-3">
        {treffer.map((t) => {
          const name = [t.firma, kontaktAnzeigeName(t)].filter((w, i, a) => w && a.indexOf(w) === i).join(" · ");
          const text = (
            <span className="min-w-0 break-words">
              <span className="font-medium">{t.zuordenbar ? `„${name}“ diesem Objekt zuordnen` : name}</span>
              <span className="block text-xs text-gedaempft">
                {t.grund}
                {t.schonHier && " · steht schon hier"}
              </span>
            </span>
          );
          return (
            <li key={t.id} className="flex items-start justify-between gap-3">
              {t.zuordenbar ? (
                <label className="flex min-w-0 items-start gap-2.5">
                  <input type="radio" name="dublette" value={t.id} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                  {text}
                </label>
              ) : (
                text
              )}
              <Link href={`/kontakte/${t.id}`} target="_blank" className="shrink-0 font-medium text-akzent underline-offset-4 hover:underline">
                Ansehen
              </Link>
            </li>
          );
        })}
      </ul>
      <label className="flex items-start gap-2.5 border-t border-warnung/30 pt-3">
        <input type="radio" name="dublette" value="neu" className="mt-0.5 size-4 shrink-0 accent-akzent" />
        <span className="font-medium">Trotzdem neu anlegen</span>
      </label>
    </fieldset>
  );
}

export function KontaktAnlegen(props: Omit<FormularDialogProps, "zusatz" | "aktion" | "adresse" | "absenden" | "icon" | "knopf" | "titel">) {
  return (
    <FormularDialog
      {...props}
      adresse="kontakt-neu"
      knopf="Kontakt anlegen"
      icon="plus"
      titel="Kontakt anlegen"
      aktion={legeKontaktAnAktion}
      absenden="Anlegen"
      zusatz={(fehler) => (fehler.dubletten ? <DublettenHinweis treffer={JSON.parse(fehler.dubletten) as MoeglicheDublette[]} /> : null)}
    />
  );
}
