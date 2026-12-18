import { Construction } from "lucide-react";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";

/** Bereich, der noch entsteht: Kopf und neutraler Hinweis, sonst nichts. */
export function Platzhalter({ titel, beschreibung }: { titel: string; beschreibung: string }) {
  return (
    <>
      <Seitenkopf titel={titel} beschreibung={beschreibung} />
      <LeererZustand
        icon={Construction}
        titel="Folgt in einer späteren Version"
        text="Dieser Bereich ist vorbereitet, aber noch ohne Inhalt."
      />
    </>
  );
}
