import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonKlassen, type ButtonVariante } from "@/components/ui/button";

const ICONS = { plus: Plus, stift: Pencil };

/** Knopf, der eine Formularseite öffnet (großes Formular, Paket „detailfeld“). */
export function FormularLink({ href, icon, variante = "sekundaer", children }: { href: string; icon?: keyof typeof ICONS; variante?: ButtonVariante; children: ReactNode }) {
  const Icon = icon ? ICONS[icon] : null;
  return (
    <Link href={href} className={buttonKlassen(variante, "klein")} data-aktion={icon === "stift" ? "bearbeiten" : undefined}>
      {Icon && <Icon aria-hidden />}
      {children}
    </Link>
  );
}
