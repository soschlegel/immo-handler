// Leere Listen-Seite (Paket „einstieg2“): ein Baustein über `LeererZustand` für frische Installationen und Personen
// ohne Objekte. Was die Seite zeigt, bestimmt `leereSeite` (src/lib/einrichtung/leere-seite.ts): Erklärung ohne Recht
// zum Anlegen, sonst die Reihenfolge („Erst ein Wohnobjekt anlegen“) oder der eigene Text und Knopf der Seite.

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { leereSeite, type StartLage, type Voraussetzung } from "@/lib/einrichtung/leere-seite";

export function LeereListe({
  lage,
  voraussetzung = null,
  icon,
  titel,
  text,
  aktion,
}: {
  lage: StartLage;
  voraussetzung?: Voraussetzung | null;
  icon: LucideIcon;
  titel: string;
  /** was hierhin gehört und wie man anfängt */
  text: string;
  /** Knopf der Seite (nur mit Recht zum Anlegen) */
  aktion?: ReactNode;
}) {
  const s = leereSeite(lage, voraussetzung);
  if (s.art === "ohne-anlegen") {
    return (
      <LeererZustand
        icon={icon}
        titel={titel}
        text={
          <span data-leere-liste="ohne-anlegen">
            {text} {s.text}
          </span>
        }
        aktion={
          <Link href="/hilfe#erste-schritte" className={buttonKlassen("sekundaer")}>
            Erste Schritte in der Hilfe
          </Link>
        }
      />
    );
  }
  if (s.art === "voraussetzung") {
    return (
      <LeererZustand
        icon={icon}
        titel={titel}
        text={
          <span data-leere-liste="voraussetzung">
            {text} <strong className="font-medium text-text">{s.text}</strong>
          </span>
        }
        aktion={
          <Link href={s.href} className={buttonKlassen("primaer")}>
            {s.knopf}
          </Link>
        }
      />
    );
  }
  return <LeererZustand icon={icon} titel={titel} text={<span data-leere-liste="eigene">{text}</span>} aktion={aktion} />;
}
