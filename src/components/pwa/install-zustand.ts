"use client";

// Gemeinsamer Stand „Als App installieren“ für Einstellungen, Hilfe und Hinweis. Das Ereignis
// `beforeinstallprompt` fängt SwRegistrierung (Root-Layout) app-weit ab und legt es in `window.__immoInstallAngebot`.
// Die Entscheidung selbst ist eine reine Funktion (src/lib/pwa/installation.ts).

import { useEffect, useState } from "react";
import { installZustand, type InstallZustand } from "@/lib/pwa/installation";

/** Vom Browser angebotene Installation (Chromium), bis jemand den Knopf drückt. */
export type InstallAngebot = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __immoInstallAngebot?: InstallAngebot | null;
  }
}

/** Eigenes Ereignis am window: Angebot oder Installation hat sich geändert. */
const INSTALL_EREIGNIS = "immo-install-angebot";

/** Läuft die Seite als installierte App? Nur im Browser aufrufen. */
export function alsAppGestartet(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function aktuellerZustand(): InstallZustand {
  return installZustand({
    standalone: alsAppGestartet(),
    angebot: !!window.__immoInstallAngebot,
    sicher: window.isSecureContext,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
  });
}

/** Merkt das Angebot des Browsers (aufgerufen von SwRegistrierung). Gibt die Aufräumfunktion zurück. */
export function merkeInstallAngebot(): () => void {
  const angebot = (e: Event) => {
    e.preventDefault(); // kein eigenes Mini-Banner des Browsers; der Knopf entscheidet
    window.__immoInstallAngebot = e as InstallAngebot;
    window.dispatchEvent(new Event(INSTALL_EREIGNIS));
  };
  const installiert = () => {
    window.__immoInstallAngebot = null;
    window.dispatchEvent(new Event(INSTALL_EREIGNIS));
  };
  window.addEventListener("beforeinstallprompt", angebot);
  window.addEventListener("appinstalled", installiert);
  return () => {
    window.removeEventListener("beforeinstallprompt", angebot);
    window.removeEventListener("appinstalled", installiert);
  };
}

/** Stand der Installation; folgt Angebot, Installation und Anzeigemodus. Auf dem Server "unbekannt". */
export function useInstallZustand(): InstallZustand {
  const [zustand, setZustand] = useState<InstallZustand>("unbekannt");
  useEffect(() => {
    const neu = () => setZustand(aktuellerZustand());
    neu();
    const modus = window.matchMedia("(display-mode: standalone)");
    window.addEventListener(INSTALL_EREIGNIS, neu);
    modus.addEventListener("change", neu);
    return () => {
      window.removeEventListener(INSTALL_EREIGNIS, neu);
      modus.removeEventListener("change", neu);
    };
  }, []);
  return zustand;
}

/** Öffnet den Installationsdialog des Browsers. Das Angebot gilt einmal. Ergebnis: angenommen? */
export async function installieren(): Promise<boolean> {
  const angebot = window.__immoInstallAngebot;
  if (!angebot) return false;
  window.__immoInstallAngebot = null;
  try {
    await angebot.prompt();
    const wahl = await angebot.userChoice.catch(() => null);
    return wahl?.outcome === "accepted";
  } catch {
    return false;
  } finally {
    window.dispatchEvent(new Event(INSTALL_EREIGNIS));
  }
}
