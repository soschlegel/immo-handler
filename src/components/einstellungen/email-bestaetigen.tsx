"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState } from "react";
import { bestaetigeEmailAdresseAktion } from "@/app/(app)/einstellungen/aktionen";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import type { UnbestaetigteAdresse } from "@/server/dienste/email-bestaetigung";

const ART_TEXT: Record<UnbestaetigteAdresse["art"], string> = { mieter: "Mieter", kontakt: "Kontakt", hausverwaltung: "Hausverwaltung" };

function BestaetigenKnopf({ a }: { a: UnbestaetigteAdresse }) {
  const [zustand, ausloesen, laeuft] = useActionState(bestaetigeEmailAdresseAktion, START);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variante="sekundaer"
        groesse="klein"
        disabled={laeuft || zustand.status === "ok"}
        onClick={() => {
          const daten = new FormData();
          daten.set("art", a.art);
          daten.set("id", a.id);
          startTransition(() => ausloesen(daten));
        }}
      >
        <Check aria-hidden />
        Bestätigen
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
    </div>
  );
}

/**
 * „E-Mail-Zuordnung bestätigen“ (Paket „sicher“): Adressen, die eine Person mit eingeschränktem Zugriff eingetragen
 * hat, wirken für fremde Postfächer erst nach der Bestätigung durch einen Administrator.
 */
export function EmailBestaetigenListe({ adressen }: { adressen: UnbestaetigteAdresse[] }) {
  return (
    <div id="email-bestaetigen" className="rounded-xl border border-rand bg-flaeche px-5 py-3 text-sm shadow-karte">
      <h3 className="font-medium">E-Mail-Zuordnung bestätigen ({adressen.length})</h3>
      <p className="mt-1 max-w-3xl text-xs text-gedaempft">
        Diese Adressen hat eine Person mit eingeschränktem Zugriff eingetragen. Sie gelten bis zur Bestätigung nur für
        deren eigenes Postfach; Ihr Postfach sucht nicht nach ihnen und legt keine Mails dort ab. Bitte nur bestätigen,
        wenn die Adresse wirklich zu diesem Mieter, Kontakt bzw. dieser Hausverwaltung gehört.
      </p>
      <ul className="mt-3 divide-y divide-rand">
        {adressen.map((a) => (
          <li key={`${a.art}-${a.id}`} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <span className="font-mono text-xs break-all">{a.email}</span>
              <div className="mt-0.5 text-xs text-gedaempft">
                {ART_TEXT[a.art]}{" "}
                <Link href={a.href} className="font-medium text-text underline underline-offset-4 hover:text-akzent">
                  {a.name}
                </Link>{" "}
                · {a.ort} · eingetragen von {a.gesetztVon}
                {a.auchAnderswo > 0 && (
                  <span className="font-medium text-fehler">
                    {" "}
                    · Achtung: dieselbe Adresse steht schon an {a.auchAnderswo === 1 ? "einer anderen Stelle" : `${a.auchAnderswo} anderen Stellen`}
                  </span>
                )}
              </div>
            </div>
            <BestaetigenKnopf a={a} />
          </li>
        ))}
      </ul>
    </div>
  );
}
