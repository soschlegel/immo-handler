import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuditListe } from "@/components/einstellungen/audit-liste";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { VerbotenFehler } from "@/server/access/fehler";
import { darfVerwalten } from "@/server/access/regeln";
import { listeAuditLog } from "@/server/dienste/audit-ansicht";

export const metadata: Metadata = { title: "AuditLog" };

export default async function AuditSeite({ searchParams }: PageProps<"/einstellungen/audit">) {
  const akteur = await akteurFuerSeite();
  // Für Nicht-Admins gibt es diese Seite nicht (404, nichts offenlegen).
  if (!darfVerwalten(akteur)) notFound();
  const seite = await listeAuditLog(akteur, await searchParams).catch((fehler) => {
    if (fehler instanceof VerbotenFehler) notFound();
    throw fehler;
  });
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Einstellungen", href: "/einstellungen" }, { text: "AuditLog" }]} />}
        titel="AuditLog"
        beschreibung="Alle Änderungen, neueste zuerst. Einträge lassen sich weder ändern noch löschen."
      />
      <AuditListe seite={seite} />
    </>
  );
}
