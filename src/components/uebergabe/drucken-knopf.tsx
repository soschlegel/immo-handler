"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Öffnet den Druckdialog des Browsers (dort auch „Als PDF speichern“). */
export function DruckenKnopf() {
  return (
    <Button onClick={() => window.print()}>
      <Printer aria-hidden /> Drucken
    </Button>
  );
}
