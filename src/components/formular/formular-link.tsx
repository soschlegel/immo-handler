import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonKlassen, type ButtonVariante } from "@/components/ui/button";

const ICONS = { plus: Plus, stift: Pencil };

/** Knopf, der eine Formularseite öffnet (großes Formular, Paket „detailfeld“). */
export function FormularLink({ href, icon, variante = "sekundaer", name, children }: { href: string; icon?: keyof typeof ICONS; variante?: ButtonVariante; /** ganzer Name, wenn der sichtbare Text auf der Seite mehrfach vorkommt; enthält ihn */ name?: string; children: ReactNode }) {
  const Icon = icon ? ICONS[icon] : null;
  return (
    <Link href={href} aria-label={name} className={buttonKlassen(variante, "klein")} data-aktion={icon === "stift" ? "bearbeiten" : undefined}>
      {Icon && <Icon aria-hidden />}
      {children}
    </Link>
  );
}
