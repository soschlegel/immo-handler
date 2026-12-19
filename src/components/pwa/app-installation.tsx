"use client";

import { CircleCheck, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { INSTALL_TEXT } from "@/lib/pwa/installation";
import { installieren, useInstallZustand } from "./install-zustand";

/**
 * Knopf „Als App installieren“ (Einstellungen, Mieter-Konto, Hilfe). Hat der Browser ein Angebot gemacht, öffnet der
 * Knopf seinen Installationsdialog; sonst steht da, wie es hier geht oder warum nicht. Ohne JavaScript bleibt der
 * Platz leer, die Anleitung in der Hilfe gilt dann.
 */
export function AppInstallation() {
  const zustand = useInstallZustand();
  const [abgelehnt, setAbgelehnt] = useState(false);

  if (zustand === "unbekannt") return <div className="min-h-10" aria-hidden />;

  if (zustand === "installiert") {
    return (
      <p className="flex items-center gap-2 text-sm" data-install-zustand={zustand}>
        <CircleCheck className="size-4 shrink-0 text-erfolg" aria-hidden />
        <span>{INSTALL_TEXT.installiert}</span>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2" data-install-zustand={zustand}>
      {zustand === "angebot" && (
        <div>
          <Button onClick={() => void installieren().then((ok) => setAbgelehnt(!ok))}>
            <Download aria-hidden />
            Als App installieren
          </Button>
        </div>
      )}
      <p className="max-w-[75ch] text-sm text-gedaempft" aria-live="polite">
        {abgelehnt && zustand !== "angebot"
          ? "Nicht installiert. Über das Browser-Menü geht es jederzeit auch von Hand (Anleitung in der Hilfe)."
          : INSTALL_TEXT[zustand]}
      </p>
    </div>
  );
}
