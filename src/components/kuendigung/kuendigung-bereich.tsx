// Karte „Kündigung und Auszug“ am Mietverhältnis (Paket „kuendigung“): Kündigung erfassen, je Seite höchstens eine offene
// (Blöcke: ./offene-kuendigung.tsx), Aufgaben zum Auszug, Fristen im Vertrag, Aufhebungsverträge und Verlauf. Haben beide
// Seiten gekündigt, gilt das frühere Ende (Regel 6 in src/lib/kuendigung/regeln.ts). Server-Komponente; nichts wird verschickt, die App erzeugt kein Kündigungsschreiben.

import { DoorOpen } from "lucide-react";
import {
  legeKuendigungAnAktion,
  loescheKuendigungAktion,
  setzeKuendigungsregelnAktion,
} from "@/app/(app)/mietverhaeltnisse/kuendigung-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { MehrImWissen } from "@/components/wissen/mehr-im-wissen";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { aufgabeHref } from "@/lib/aufgabe-adresse";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { FREIWILLIG } from "@/lib/kuendigung/aufgaben";
import { andereSeite, VON_GENITIV } from "@/lib/kuendigung/regeln";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { postBleibtText, postZahl } from "@/components/vorgang/felder";
import { VorgangsPost } from "@/components/vorgang/vorgangs-post";
import { kuendigungFelder, REGELN_FELDER } from "./felder";
import { KuendigungDialog, type FristDaten } from "./kuendigung-dialog";
import { AuszugAufgaben, kopfText, OffeneKuendigung, type KuendigungProps } from "./offene-kuendigung";

export function KuendigungBereich(p: KuendigungProps) {
  const { mv, kuendigungen, schreiben, mensch } = p;
  const offene = kuendigungen.filter((k) => k.status !== "ZURUECKGENOMMEN");
  const einzige = offene.length === 1 ? offene[0] : null;
  const aufgabenBei = offene.find((k) => k.id === p.auszug?.kuendigungId) ?? null;
  const verlauf = kuendigungen.filter((k) => k.status === "ZURUECKGENOMMEN");
  const frist: Omit<FristDaten, "andere"> = {
    beginn: datumZuEingabe(mv.beginn),
    ende: datumZuEingabe(mv.ende),
    einheitArt: mv.einheitArt,
    anzahlMieter: mv.anzahlMieter,
    vertragsfristMonate: mv.kuendigungsfristMieterMonate,
    ausschlussBis: datumZuEingabe(mv.kuendigungsausschlussBis),
  };
  const regeln = [
    mv.kuendigungsfristMieterMonate ? `Frist des Mieters ${mv.kuendigungsfristMieterMonate === 1 ? "1 Monat" : `${mv.kuendigungsfristMieterMonate} Monate`}` : null,
    mv.kuendigungsausschlussBis ? `Kündigung ausgeschlossen bis ${formatiereDatum(mv.kuendigungsausschlussBis)}` : null,
  ].filter(Boolean);
  // Stammt das Mietende aus einem Aufhebungsvertrag, stehen die Vorschläge darunter.
  const aufgabenOhneKuendigung = schreiben && !aufgabenBei && p.auszug?.schritte.some((s) => !s.vorhanden && !FREIWILLIG.includes(s.schritt));
  return (
    <Karte>
      <KarteKopf
        titel={
          <span className="flex items-center gap-2">
            <DoorOpen className="size-4 text-gedaempft" aria-hidden />
            Kündigung und Auszug
          </span>
        }
      />
      <KarteInhalt className="flex flex-col gap-4">
        {offene.length > 1 && (
          <p className="text-sm text-gedaempft">
            Beide Seiten haben gekündigt. Sind beide Kündigungen bestätigt, gilt das frühere Ende{mv.ende ? `; am Mietverhältnis steht der ${formatiereDatum(mv.ende)}` : ""}.
          </p>
        )}
        {offene.map((k, i) => (
          <div key={k.id} className={i > 0 ? "border-t border-rand pt-4" : undefined}>
            <OffeneKuendigung k={k} p={p} frist={{ ...frist, andere: k.andere && { von: k.andere.von, status: k.andere.status } }} mitAufgaben={k === aufgabenBei} />
          </div>
        ))}
        {p.auszug && p.auszug.zuSpaet.length > 0 && (
          <Meldung ton="hinweis">
            <p>Diese offenen Aufgaben sind später fällig, als es zum Mietende am {formatiereDatum(p.auszug.ende)} passt. Die App ändert sie nicht; bitte prüfen:</p>
            <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5" aria-label="Zu spät fällige Aufgaben">
              {p.auszug.zuSpaet.map((a) => (
                <li key={a.id}>
                  <Verweis imText href={aufgabeHref(a.id, { bearbeiten: schreiben })}>{a.titel}</Verweis>{" "}
                  – fällig {formatiereDatum(a.faelligAm)}, passend wäre {formatiereDatum(a.vorschlag)}
                </li>
              ))}
            </ul>
          </Meldung>
        )}
        {offene.length < 2 && (schreiben || !einzige) && (
          <div className={einzige ? "border-t border-rand pt-3" : "flex flex-col items-start gap-3 text-sm"}>
            {!einzige && <p className="text-gedaempft">Keine Kündigung erfasst. Die App rechnet Frist und Mietende; das Mietverhältnis ändert sich erst mit dem Bestätigen.</p>}
            {schreiben && (
              <KuendigungDialog
                adresse="kuendigung-neu"
                knopf={einzige ? `Kündigung ${VON_GENITIV[andereSeite(einzige.von)]} erfassen` : "Kündigung erfassen"}
                knopfVariante={einzige ? "geist" : undefined}
                icon="plus"
                titel={einzige ? `Kündigung ${VON_GENITIV[andereSeite(einzige.von)]} erfassen` : "Kündigung erfassen"}
                beschreibung="Eingegangene Kündigung des Mieters oder ausgesprochene des Vermieters festhalten. Die App erzeugt kein Kündigungsschreiben und prüft nicht, ob eine Kündigung wirksam ist – keine Rechtsberatung."
                aktion={legeKuendigungAnAktion}
                felder={kuendigungFelder(mv.id, p.waehlbar, false, einzige ? andereSeite(einzige.von) : undefined)}
                werte={{ von: einzige ? andereSeite(einzige.von) : "MIETER", art: "ORDENTLICH", form: "SCHRIFT", quelle: "kein" }}
                versteckt={{ mietverhaeltnisId: mv.id }}
                frist={{ ...frist, andere: einzige && { von: einzige.von, status: einzige.status } }}
                absenden="Erfassen"
              />
            )}
          </div>
        )}
        {p.erhoehungHinweise.map((x) => (
          <Meldung key={x} ton="hinweis">
            {x}{" "}
            <Verweis imText href={mvAbschnittHref(mv.id, "mietanpassung")}>Zur Mietanpassung</Verweis>
          </Meldung>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rand pt-3 text-sm">
          <span className="text-gedaempft">{regeln.length > 0 ? `Laut Vertrag: ${regeln.join(" · ")}` : "Laut Vertrag: gesetzliche Fristen"}</span>
          {schreiben && (
            <FormularDialog
              knopf="Fristen im Vertrag"
              knopfVariante="geist"
              icon="stift"
              titel="Kündigungsfristen im Vertrag"
              beschreibung="Leer lassen, wenn die gesetzlichen Fristen gelten. Die App rechnet damit, prüft aber nicht, ob die Vereinbarung wirksam ist."
              aktion={setzeKuendigungsregelnAktion}
              felder={REGELN_FELDER}
              werte={{ kuendigungsfristMieterMonate: mv.kuendigungsfristMieterMonate?.toString() ?? "", kuendigungsausschlussBis: datumZuEingabe(mv.kuendigungsausschlussBis) }}
              versteckt={{ mietverhaeltnisId: mv.id, baseVersion: String(mv.version) }}
            />
          )}
        </div>
        <div className="border-t border-rand pt-3">{p.aufhebung}</div>
        {aufgabenOhneKuendigung && (
          <div>
            <AuszugAufgaben p={p} primaer />
          </div>
        )}
        {verlauf.length > 0 && (
          <details className="border-t border-rand pt-3 text-sm" suppressHydrationWarning>
            <summary className="cursor-pointer text-gedaempft">Zurückgenommen ({verlauf.length})</summary>
            <ul className="mt-2 flex flex-col divide-y divide-rand">
              {verlauf.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {kopfText(k)} · Zugang {formatiereDatum(k.zugangAm)} · zurückgenommen am {formatiereDatum(k.zurueckgenommenAm)}
                  </span>
                  {schreiben && mensch && <LoeschenDialog aktion={loescheKuendigungAktion} id={k.id} was="Kündigung" nurIcon text={`Der Eintrag verschwindet aus dem Verlauf. Dokumente und Aufgaben bleiben.${postBleibtText(postZahl(p.post[k.id]?.eintraege ?? []))}`} />}
                  {(p.post[k.id]?.eintraege.length ?? 0) > 0 && (
                    <div className="basis-full">
                      <VorgangsPost eingebettet bezug={{ art: "kuendigung", id: k.id }} daten={p.post[k.id]} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
        <MehrImWissen href="/wissen/kuendigung" />
      </KarteInhalt>
    </Karte>
  );
}
