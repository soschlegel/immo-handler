import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuditListe } from "@/components/einstellungen/audit-liste";
import { akteurFuerSeite } from "@/server/access/akteur";
import { VerbotenFehler } from "@/server/access/fehler";
import { darfVerwalten } from "@/server/access/regeln";
import { listeAuditLog } from "@/server/dienste/audit-ansicht";

export const metadata: Metadata = { title: "AuditLog · Einstellungen" };

/** Bereich „AuditLog“ (nur ADMIN in der Web-Sitzung); Titel und Reiter kommen aus dem Layout der Einstellungen. */
export default async function AuditSeite({ searchParams }: PageProps<"/einstellungen/audit">) {
  const akteur = await akteurFuerSeite();
  // Für Nicht-Admins gibt es diese Seite nicht (404, nichts offenlegen).
  if (!darfVerwalten(akteur)) notFound();
  const seite = await listeAuditLog(akteur, await searchParams).catch((fehler) => {
    if (fehler instanceof VerbotenFehler) notFound();
    throw fehler;
  });
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">AuditLog</h2>
        <p className="mt-0.5 max-w-2xl text-sm text-gedaempft">
          Alle Änderungen mit Zeitpunkt, Person und Kanal (Web, API-Key oder System für Hintergrundjobs), neueste zuerst.
          Einträge lassen sich weder ändern noch löschen.
        </p>
      </div>
      <AuditListe seite={seite} />
    </section>
  );
}
