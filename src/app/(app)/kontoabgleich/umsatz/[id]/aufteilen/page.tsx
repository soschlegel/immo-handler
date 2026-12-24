import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AufteilenFormular } from "@/components/kontoabgleich/aufteilen-formular";
import { AUFTEILBAR, aufteilProps } from "@/components/kontoabgleich/pruefliste";
import { ruecksprung } from "@/lib/formular/adresse";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { ladeAufteilGrundlagen } from "@/server/dienste/kontoabgleich-aufteilen";
import { holeKontoumsatz } from "@/server/dienste/kontoabgleich-pruefliste";

export const metadata: Metadata = { title: "Umsatz aufteilen" };

const LEER: Vorschlag = { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [] };

/** Formularseite „Auf mehrere Einheiten aufteilen“ zu einem offenen Umsatz der Prüfliste. */
export default async function AufteilenSeite({ params, searchParams }: PageProps<"/kontoabgleich/umsatz/[id]/aufteilen">) {
  const { id } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  if (!darfSchreiben(akteur)) notFound();
  const u = await oder404(holeKontoumsatz(akteur, id));
  const zurueck = ruecksprung(von, "/kontoabgleich");
  const vorschlag = u.vorschlag ?? LEER;
  // Schon erledigt (auch gleich nach dem Buchen) oder keine Art zum Aufteilen: zurück zur Prüfliste.
  if (u.status !== "OFFEN" || !AUFTEILBAR.includes(vorschlag.art)) redirect(zurueck);
  // Orte mit Änderungsrecht samt Wohnfläche und Grundsteuer des Jahres
  const orte = await ladeAufteilGrundlagen(akteur, [vorschlag.ziel.jahr ?? u.datum.getUTCFullYear()]);
  return (
    <AufteilenFormular
      kopf={{ titel: "Auf mehrere Einheiten aufteilen", pfad: [{ text: "Kontoabgleich", href: zurueck }], zurueck }}
      {...aufteilProps({ ...u, vorschlag })}
      orte={orte}
    />
  );
}
