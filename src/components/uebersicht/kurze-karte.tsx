// Gemeinsames der Karten unter „Als Nächstes“ (Paket „startseite“): am Rechner höchstens fünf, am Handy drei Zeilen, der Rest hinter „Alle“.

import { Verweis } from "@/components/ui/verweis";

export const KARTEN_ZEILEN = 5;
export const KURZE_KARTE = "divide-y divide-rand max-lg:[&>li:nth-child(n+4)]:hidden";

export function AlleLink({ href, text = "Alle" }: { href: string; text?: string }) {
  return (
    <Verweis href={href} className="-my-2 inline-flex min-h-10 items-center text-sm">
      {text}
    </Verweis>
  );
}
