import { ortOptionen } from "@/components/finanzen/felder";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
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
  const [grundlagen, auswahl] = await Promise.all([ladeAufteilGrundlagen(akteur, [vorschlag.ziel.jahr ?? u.datum.getUTCFullYear()]), finanzAuswahl(akteur)]);
  // Gruppen und Kurznamen der Ortsauswahl, in ihrer Reihenfolge; was dort fehlt, steht mit vollem Namen am Ende.
  const angaben = new Map(ortOptionen(auswahl).map((x, i) => [x.wert, { ort: x.ort, i }]));
  const orte = grundlagen
    .map((x) => ({ ...x, ort: angaben.get(x.wert)?.ort }))
    .sort((a, b) => (angaben.get(a.wert)?.i ?? angaben.size) - (angaben.get(b.wert)?.i ?? angaben.size));
  return (
    <AufteilenFormular
      kopf={{ titel: "Auf mehrere Einheiten aufteilen", pfad: [{ text: "Kontoabgleich", href: zurueck }], zurueck }}
      {...aufteilProps({ ...u, vorschlag })}
      orte={orte}
    />
  );
}
