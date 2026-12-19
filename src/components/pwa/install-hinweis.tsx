"use client";

import { Download, X } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { HINWEIS_SCHLUESSEL, hinweisZeigen } from "@/lib/pwa/installation";
import { installieren, useInstallZustand } from "./install-zustand";

/** Der Speicher meldet keine Änderungen an; gelesen wird beim Rendern. */
const keinAbo = () => () => {};

function weggeklicktGespeichert(): boolean {
  try {
    return localStorage.getItem(HINWEIS_SCHLUESSEL) === "aus";
  } catch {
    return false;
  }
}

/**
 * Dezenter Hinweis „Als App installieren“ (Übersicht, Mieter-Bereich): nur wenn der Browser die Installation anbietet
 * oder auf iPhone/iPad, nie in der installierten App. „Ausblenden“ merkt sich der Browser. Dauerhaft erreichbar bleibt
 * die Installation in den Einstellungen bzw. unter Konto und in der Hilfe.
 */
export function InstallHinweis({ hilfe, className }: { hilfe?: string; className?: string }) {
  const zustand = useInstallZustand();
  // Gespeicherte Wahl erst im Browser lesen; Server und Hydration zeigen nichts.
  const gespeichert = useSyncExternalStore(keinAbo, weggeklicktGespeichert, () => true);
  const [jetztWeg, setJetztWeg] = useState(false);
  if (!hinweisZeigen(zustand, gespeichert || jetztWeg)) return null;

  const ausblenden = () => {
    try {
      localStorage.setItem(HINWEIS_SCHLUESSEL, "aus");
    } catch {
      // ohne Speicher nur für diesen Aufruf ausblenden
    }
    setJetztWeg(true);
  };

  return (
    <aside
      aria-label="Als App installieren"
      data-install-hinweis={zustand}
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-rand bg-flaeche px-4 py-3 text-sm shadow-karte",
        className,
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-akzent-weich text-akzent-weich-text">
        <Download className="size-4" aria-hidden />
      </span>
      <p className="min-w-[12rem] flex-1">
        {zustand === "angebot" ? (
          <>Als App installieren: eigenes Symbol auf dem Startbildschirm, eigenes Fenster ohne Adressleiste.</>
        ) : (
          <>
            Als App auf den Home-Bildschirm: in Safari auf <strong className="font-medium">Teilen</strong> tippen, dann{" "}
            <strong className="font-medium">„Zum Home-Bildschirm“</strong>.
          </>
        )}{" "}
        {hilfe && (
          <Link href={hilfe} className="text-gedaempft underline underline-offset-4 hover:text-akzent">
            Mehr in der Hilfe
          </Link>
        )}
      </p>
      <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-end">
        {zustand === "angebot" && (
          <Button groesse="klein" onClick={() => void installieren()}>
            Installieren
          </Button>
        )}
        <Button variante="geist" groesse="klein" onClick={ausblenden} aria-label="Hinweis ausblenden">
          <X aria-hidden />
          Ausblenden
        </Button>
      </div>
    </aside>
  );
}
