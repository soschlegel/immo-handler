import type { ReactNode } from "react";
import { BereichsReiter } from "@/components/einstellungen/bereichs-reiter";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { sichtbareBereiche } from "@/lib/einstellungen/bereiche";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";

// Gemeinsamer Rahmen der Einstellungen: Titel und Reiter der Bereiche. Reiter, die die Rolle nicht sehen darf, fehlen;
// jede Unterseite prüft die Rechte trotzdem selbst (Layouts laufen bei Navigation nicht jedes Mal neu).
export default async function EinstellungenLayout({ children }: { children: ReactNode }) {
  const akteur = await akteurFuerSeite();
  const verwalten = darfVerwalten(akteur);
  return (
    <>
      <Seitenkopf
        titel="Einstellungen"
        beschreibung={
          verwalten
            ? "Vermieter und App, Personen, Gmail und KI, API-Keys für Programme und KI-Assistenten, AuditLog."
            : "Vermieter und App, API-Keys für Programme und KI-Assistenten."
        }
      />
      <BereichsReiter bereiche={sichtbareBereiche(verwalten).map(({ id, titel, href }) => ({ id, titel, href }))} />
      {children}
    </>
  );
}
