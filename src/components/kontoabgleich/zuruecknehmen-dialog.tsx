"use client";

// Rückfrage „Zurücknehmen“ eines bestätigten Umsatzes (Paket „konto3“): lädt beim Öffnen, was gelöscht (von diesem
// Umsatz angelegt), was nur gelöst (vorher vorhanden, verknüpft) und was zurückgesetzt wird; geänderte Buchungen
// brauchen einen eigenen Haken, die beim Bestätigen neu gemerkte Zuordnung lässt sich mit löschen. Paket „sperre“:
// gesperrte Buchungen (versendete Abrechnung, Verteilung) stehen mit Grund und Weg da, der Knopf ist dann nicht
// bedienbar. Regeln im Dienst `src/server/dienste/kontoabgleich-zuruecknehmen.ts`.

import { Undo2 } from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { planeZuruecknehmenAktion, zuruecknehmenAktion } from "@/app/(app)/kontoabgleich/aktionen";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import type { ZuruecknehmAnsicht } from "./typen";

type Plan = Extract<ZuruecknehmAnsicht, { status: "ok" }>;

function Liste({ titel, eintraege, leer }: { titel: string; eintraege: Plan["loeschen"]; leer?: string }) {
  if (eintraege.length === 0 && !leer) return null;
  return (
    <div>
      <p className="text-sm font-medium">{titel}</p>
      {eintraege.length === 0 ? (
        <p className="text-sm text-gedaempft">{leer}</p>
      ) : (
        <ul className="mt-1 flex flex-col gap-1 text-sm">
          {eintraege.map((b, i) => (
            <li key={i} className="tabular-nums">
              {b.href ? (
                <Link href={b.href} className="underline-offset-2 hover:underline">
                  {b.text}
                </Link>
              ) : (
                b.text
              )}
              {b.gruende.length > 0 && <span className="ml-1 font-medium text-warnung">({b.gruende.join(", ")})</span>}
              {b.sperre && (
                <span className="mt-0.5 block font-sans text-xs font-medium text-fehler" data-sperre>
                  Gesperrt: {b.sperre}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ZuruecknehmenDialog({ id, beschreibung }: { id: string; beschreibung: string }) {
  const basis = useId();
  const [offen, setOffen] = useState(false);
  const [plan, setPlan] = useState<ZuruecknehmAnsicht | null>(null);
  const [bestaetigt, setBestaetigt] = useState(false);
  const [zuordnung, setZuordnung] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();

  const oeffnen = () => {
    setPlan(null);
    setBestaetigt(false);
    setZuordnung(false);
    setFehler(null);
    setOffen(true);
    starte(async () => setPlan(await planeZuruecknehmenAktion(id)));
  };

  const absenden = () =>
    starte(async () => {
      const daten = new FormData();
      daten.set("id", id);
      daten.append("bestaetigt", "nein");
      if (bestaetigt) daten.append("bestaetigt", "ja");
      daten.append("zuordnungLoeschen", "nein");
      if (zuordnung) daten.append("zuordnungLoeschen", "ja");
      const r = await zuruecknehmenAktion(START, daten);
      if (r.status === "fehler") setFehler(r.meldung);
      else {
        zeigeRueckmeldung(r.status === "ok" && r.hinweis ? r.hinweis : "Zurückgenommen.");
        setOffen(false);
      }
    });

  const p = plan?.status === "ok" ? plan : null;
  return (
    <>
      <Button variante="sekundaer" groesse="klein" onClick={oeffnen} data-zuruecknehmen={id}>
        <Undo2 aria-hidden />
        Zurücknehmen
      </Button>
      <Dialog offen={offen} onSchliessen={() => setOffen(false)} titel="Umsatz zurücknehmen?" beschreibung={beschreibung} className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto">
        <div className="flex flex-col gap-4" data-zuruecknehmen-dialog>
          {!plan && <p className="text-sm text-gedaempft">Wird geprüft …</p>}
          {plan?.status === "fehler" && <Meldung>{plan.meldung}</Meldung>}
          {p && (
            <>
              <Liste titel="Wird gelöscht (von diesem Umsatz angelegt)" eintraege={p.loeschen} leer={p.kaution ? undefined : "Keine Buchung."} />
              {p.kaution && <Liste titel="Wird gelöscht (Kaution)" eintraege={[{ text: p.kaution.text, href: null, gruende: p.kaution.gruende }]} />}
              <Liste titel="Bleibt und wird nur gelöst (war vorher vorhanden)" eintraege={p.loesen} />
              {p.fehlen > 0 && <p className="text-sm text-gedaempft">{p.fehlen === 1 ? "Eine angelegte Buchung gibt es schon nicht mehr." : `${p.fehlen} angelegte Buchungen gibt es schon nicht mehr.`}</p>}
              {p.restschuld && <p className="text-sm">{p.restschuld}</p>}
              <p className="text-sm text-gedaempft">Der Umsatz liegt danach wieder offen in der Prüfliste. Gemerkte Zuordnungen bleiben.</p>
              {p.gesperrt && <Meldung>Zurücknehmen geht nicht: Eine angelegte Buchung ist gesperrt (Grund und Weg stehen oben an der Buchung).</Meldung>}
              {p.bestaetigen && !p.gesperrt && (
                <label className="flex items-start gap-2.5 rounded-lg border border-warnung/30 bg-warnung-weich px-3 py-2 text-sm" htmlFor={`${basis}-bestaetigt`}>
                  <input id={`${basis}-bestaetigt`} type="checkbox" checked={bestaetigt} onChange={(e) => setBestaetigt(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                  <span>Geprüft: auch die markierten (geänderten) Einträge löschen</span>
                </label>
              )}
              {p.zuordnung && (
                <label className="flex items-start gap-2.5 text-sm" htmlFor={`${basis}-zuordnung`}>
                  <input id={`${basis}-zuordnung`} type="checkbox" checked={zuordnung} onChange={(e) => setZuordnung(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                  <span>
                    Auch die beim Bestätigen gemerkte Zuordnung löschen
                    <span className="mt-0.5 block text-xs text-gedaempft">Sonst bekommen künftige Umsätze dieses Gegenkontos weiter denselben Vorschlag.</span>
                  </span>
                </label>
              )}
            </>
          )}
          {fehler && <Meldung>{fehler}</Meldung>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variante="geist" onClick={() => setOffen(false)}>
              Abbrechen
            </Button>
            <Button variante="gefahr" onClick={absenden} disabled={!p || laeuft || p.gesperrt || (p.bestaetigen && !bestaetigt)}>
              Zurücknehmen
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
