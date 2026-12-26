import { Datenliste } from "@/components/ui/datenliste";
import { MehrImWissen } from "@/components/wissen/mehr-im-wissen";
import { formatiereZeitpunkt } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import type { Angaben } from "@/lib/interessenten/angaben";
import { PHASE_TEXT } from "@/lib/interessenten/arten";
import type { InteressentLinkAnsicht } from "@/server/interessenten/laden";

const jaNein = (w: boolean | null) => (w === null ? "keine Angabe" : w ? "ja" : "nein");

/** Antworten zur Prüfung: stehen nur an der Eingabe und werden mit ihr gelöscht. */
function pruefAntworten(a: Angaben, l: InteressentLinkAnsicht): { titel: string; wert: string; breit?: boolean }[] {
  if (a.phase === "BESICHTIGUNG") return a.daten.wunschtermine ? [{ titel: "Wann passt es?", wert: a.daten.wunschtermine, breit: true }] : [];
  if (a.phase === "ANMIETUNG") {
    const d = a.daten;
    return [
      { titel: "Öffentliche Stelle zahlt die Miete", wert: jaNein(d.oeffentlicheStelle) },
      ...(d.schwelleCent !== null || (l.einstellungen.einkommenArt === "SCHWELLE" && d.oeffentlicheStelle !== true) ? [{ titel: `Mindestens ${euroText(d.schwelleCent ?? l.einstellungen.schwelleCent ?? 0)} im Monat`, wert: jaNein(d.schwelleErreicht) }] : []),
      ...d.personen.map((p) => ({
        titel: `${p.vorname} ${p.name}`,
        wert: [p.beruf ?? "Beruf: keine Angabe", p.arbeitgeber && `bei ${p.arbeitgeber}`, p.einkommenCent !== null && `${euroText(p.einkommenCent)} im Monat`].filter(Boolean).join(", "),
        breit: true,
      })),
      ...(l.einstellungen.haustiereFragen ? [{ titel: "Haustiere", wert: [jaNein(d.haustiere), d.haustiereWelche].filter(Boolean).join(": ") }] : []),
      { titel: "Laufendes Insolvenzverfahren", wert: jaNein(d.insolvenz) },
      { titel: "Räumungstitel in fünf Jahren", wert: jaNein(d.raeumungstitel) },
    ];
  }
  const d = a.daten;
  return [
    { titel: "Zwei Monate, mehr als eine Miete offen", wert: jaNein(d.verzugZweiMonate) },
    { titel: "Länger, mindestens zwei Mieten offen", wert: jaNein(d.verzugLaenger) },
    { titel: "Letztes Mietverhältnis berechtigt gekündigt", wert: jaNein(d.kuendigung) },
    ...(d.kuendigungWelche ? [{ titel: "Vertragsverletzung", wert: d.kuendigungWelche, breit: true }] : []),
    ...(d.gruende ? [{ titel: "Erklärung", wert: d.gruende, breit: true }] : []),
  ];
}

/** Eingaben je Zeitpunkt (Texte Dritter, nur gelesen). */
export function Eingaben({ eingaben }: { eingaben: InteressentLinkAnsicht[] }) {
  return (
    <div className="flex flex-col divide-y divide-rand">
      {eingaben.map((l) => {
        const antworten = pruefAntworten(l.angaben!, l);
        return (
          <section key={l.id} className="py-4 first:pt-0 last:pb-0" aria-label={PHASE_TEXT[l.phase].titel}>
            <h3 className="text-sm font-semibold">{PHASE_TEXT[l.phase].titel}</h3>
            <p className="mb-3 text-xs text-gedaempft">zuletzt gespeichert am {formatiereZeitpunkt(l.angabenAm!)} Uhr</p>
            {antworten.length > 0 ? <Datenliste eintraege={antworten} /> : <p className="text-sm text-gedaempft">Nur Angaben zur Person, siehe Vorschläge.</p>}
            {l.angaben!.phase === "ANMIETUNG" && l.angaben!.daten.oeffentlicheStelle === true && <MehrImWissen href="/wissen/jobcenter-vor-dem-vertrag" className="mt-3" />}
          </section>
        );
      })}
    </div>
  );
}

