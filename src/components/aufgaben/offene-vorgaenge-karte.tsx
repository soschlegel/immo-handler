// „Was steht an“ auf der Übersicht von Wohnobjekt und Einheit (Pakete „objektseite“, „reiter“): die nächsten offenen Schäden und Aufgaben und
// Verträge mit nahem Kündigungstermin in Kürze; alles im Reiter „Vorgänge“.

import { VertragsAbzeichen } from "@/components/vertraege/vertrags-liste";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { istUeberfaellig } from "@/lib/aufgaben";
import { formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { aufgabeHref } from "@/lib/aufgabe-adresse";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { SICHTBAR_IN_KARTE } from "@/lib/kurzliste";
import { objektReiterHref } from "@/lib/objekt-reiter";
import { SCHADEN_STATUS_TEXT } from "@/lib/schaeden/arten";
import type { Akteur } from "@/server/access/regeln";
import { listeAufgaben } from "@/server/dienste/aufgaben";
import type { FinanzOrt } from "@/server/dienste/finanz-ort";
import { listeSchaeden } from "@/server/dienste/schaeden";
import { listeVertraege } from "@/server/dienste/vertraege";

const ZEILE = "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5";

export async function OffeneVorgaengeKarte({ akteur, ort }: { akteur: Akteur; ort: FinanzOrt }) {
  const offen = { ort, status: "offen", proSeite: SICHTBAR_IN_KARTE } as const;
  const [aufgaben, schaeden, vertraege] = await Promise.all([listeAufgaben(akteur, offen), listeSchaeden(akteur, offen), listeVertraege(akteur, { ort, handeln: true, proSeite: SICHTBAR_IN_KARTE })]);
  const heute = heuteBerechnen();
  const reiter = ort.art === "wohnung" ? einheitReiterHref(ort.id, "vorgaenge") : objektReiterHref(ort.id, "vorgaenge");
  const gesamt = aufgaben.gesamt + schaeden.gesamt + vertraege.gesamt;
  return (
    <Karte data-testid={ort.art === "wohnung" ? "einheit-steht-an" : "objekt-steht-an"}>
      <KarteKopf titel={gesamt > 0 ? `Was steht an (${gesamt})` : "Was steht an"} aktionen={<Verweis href={reiter} className="text-sm">Vorgänge</Verweis>} />
      {gesamt === 0 ? (
        <KarteInhalt className="text-sm text-gedaempft">Keine offenen Aufgaben und Schäden.</KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand text-sm">
          {schaeden.eintraege.map((s) => (
            <li key={s.id} data-linkzeile className={ZEILE}>
              <span className="min-w-0">
                <ZeilenLink href={`/schaeden/${s.id}`}>{s.titel}</ZeilenLink>
                <span className="block text-xs text-gedaempft">Schaden{ort.art === "wohnobjekt" && s.wohnung && ` · ${s.wohnung.bezeichnung}`} · gemeldet {formatiereDatum(s.gemeldetAm)}</span>
              </span>
              <Abzeichen>{SCHADEN_STATUS_TEXT[s.status]}</Abzeichen>
            </li>
          ))}
          {vertraege.eintraege.map((v) => (
            <li key={v.id} data-linkzeile className={ZEILE}>
              <span className="min-w-0">
                <ZeilenLink href={`${reiter}#vertrag-${v.id}`}>{v.name}</ZeilenLink>
                <span className="block text-xs text-gedaempft">{["Vertrag", v.anbieter].filter(Boolean).join(" · ")}</span>
              </span>
              <VertragsAbzeichen stand={v.stand} />
            </li>
          ))}
          {aufgaben.eintraege.map((a) => (
            <li key={a.id} data-linkzeile className={ZEILE}>
              <span className="min-w-0">
                <ZeilenLink href={aufgabeHref(a.id)}>{a.titel}</ZeilenLink>
                <span className="block text-xs text-gedaempft">Aufgabe{a.faelligAm && ` · fällig ${formatiereDatum(a.faelligAm)}`}</span>
              </span>
              {istUeberfaellig(a, heute) && <Abzeichen ton="fehler">überfällig</Abzeichen>}
            </li>
          ))}
        </ul>
      )}
    </Karte>
  );
}
