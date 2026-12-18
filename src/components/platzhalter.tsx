import { Construction } from "lucide-react";
import { Abzeichen } from "@/components/ui/abzeichen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";

/** Seite eines späteren Pakets: Kopf und Hinweis, sonst nichts. */
export function Platzhalter({ titel, paket, beschreibung }: { titel: string; paket: number; beschreibung: string }) {
  return (
    <>
      <Seitenkopf titel={titel} beschreibung={beschreibung} aktionen={<Abzeichen>Paket {paket}</Abzeichen>} />
      <LeererZustand
        icon={Construction}
        titel={`Kommt mit Paket ${paket}`}
        text="Diese Seite ist vorbereitet, aber noch ohne Inhalt."
      />
    </>
  );
}
