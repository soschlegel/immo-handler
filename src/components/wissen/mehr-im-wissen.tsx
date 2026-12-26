// Dezenter Verweis aus einer Funktion der App auf den passenden Artikel (Paket „wissen“); höchstens an einer Handvoll Stellen.
// Bewusst ohne Zugriff auf die Artikel, damit ihr Text nicht in Client-Bündel gelangt; der Test in src/lib/wissen prüft die Adressen.

import { BookOpen } from "lucide-react";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";

export function MehrImWissen({ href, className }: { /** z. B. „/wissen/kaution“ */ href: string; className?: string }) {
  return (
    <div className={cn("text-sm", className)}>
      <Verweis symbol={BookOpen} href={href}>Mehr dazu im Wissen</Verweis>
    </div>
  );
}
