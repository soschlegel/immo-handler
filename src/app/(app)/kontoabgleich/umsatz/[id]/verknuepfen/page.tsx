import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { VerknuepfenFormular } from "@/components/kontoabgleich/verknuepfen-formular";
import { buchungsTreffer } from "@/components/kontoabgleich/typen";
import { formatiereDatum } from "@/lib/datum";
import { ruecksprung } from "@/lib/formular/adresse";
import { euroText } from "@/lib/geld";
import { befundText } from "@/lib/kontoabgleich/texte";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { holeKontoumsatz } from "@/server/dienste/kontoabgleich-pruefliste";
import { waehlbareBuchungen } from "@/server/dienste/kontoabgleich-verknuepfen";
import { ortOptionen } from "@/components/finanzen/felder";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";

export const metadata: Metadata = { title: "Umsatz verknüpfen" };

const LEER: Vorschlag = { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [] };
const OHNE_MERKEN: Vorschlag["art"][] = ["UNBEKANNT", "OHNE_BEZUG", "AUFTEILUNG", "BUCHUNG", "KAUTION_WEITERLEITUNG"];

/** Formularseite „Mit Buchungen verknüpfen“ zu einem offenen Umsatz der Prüfliste (Paket „abgleich“). */
export default async function VerknuepfenSeite({ params, searchParams }: PageProps<"/kontoabgleich/umsatz/[id]/verknuepfen">) {
  const { id } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  if (!darfSchreiben(akteur)) notFound();
  const u = await oder404(holeKontoumsatz(akteur, id));
  const zurueck = ruecksprung(von, "/kontoabgleich");
  // Schon erledigt (auch gleich nach dem Verknüpfen): zurück zur Prüfliste
  if (u.status !== "OFFEN") redirect(zurueck);
  const v = u.vorschlag ?? LEER;
  // Vorgewählt, was der Vorschlag nennt – außer mehrere Buchungen bei offenem Ort: Dann wählt der Mensch.
  const vorhandene = u.ziele.vorhandene.filter((b) => b.restCent > 0);
  const vorgewaehlt = v.ortUnsicher && vorhandene.length > 1 ? [] : vorhandene;
  const jahr = u.datum.getUTCFullYear();
  const ort = v.ziel.wohnungId ? `wohnung:${v.ziel.wohnungId}` : v.ziel.wohnobjektId ? `wohnobjekt:${v.ziel.wohnobjektId}` : "";
  const filter = { ort, kategorie: "", jahr: String(jahr), suche: "" };
  const [auswahl, treffer] = await Promise.all([finanzAuswahl(akteur), waehlbareBuchungen(akteur, id, { ort: ort || undefined, jahr })]);
  return (
    <VerknuepfenFormular
      kopf={{ titel: "Mit Buchungen verknüpfen", pfad: [{ text: "Kontoabgleich", href: zurueck }], zurueck }}
      umsatz={{ id: u.id, betragCent: u.betragCent, text: `${formatiereDatum(u.datum)} · ${euroText(u.betragCent)}`, gegenseite: u.gegenseite, zweck: u.verwendungszweck }}
      vorschlag={v}
      befund={v.befund ? befundText(v.befund, vorhandene) : null}
      gewaehlt={vorgewaehlt.map(buchungsTreffer)}
      treffer={{ gesamt: treffer.gesamt, eintraege: treffer.eintraege.map(buchungsTreffer) }}
      filter={filter}
      jahre={[jahr + 1, jahr, jahr - 1, jahr - 2, jahr - 3]}
      orte={ortOptionen(auswahl)}
      merkbar={!OHNE_MERKEN.includes(v.art) && !v.ortUnsicher && !!(v.ziel.mietverhaeltnisId || v.ziel.darlehenId || v.ziel.wohnungId)}
    />
  );
}
