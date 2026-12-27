"use client";

// Einziger Weg, eine Datei der App zu öffnen (Paket „dateiansicht“; Wächter: src/lib/datei-links-waechter.test.ts). Am Rechner ein neuer
// Tab wie gewohnt; in der installierten App und auf Geräten mit Fingerbedienung die Dateiansicht mit „Zurück“ (Regel: `oeffnetInAnsicht`).
//
// Vom Server kommt immer die Adresse der Ansicht: Wer am Handy tippt, bevor die Seite bereit ist, bleibt so nie in einer Datei ohne
// Rückweg hängen. Downloads (`?download=1`) sind gewöhnliche Links und gehen nicht über diesen Baustein.

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { merkeWegInAnsicht } from "@/components/datei/rueckweg";
import { alsAppGestartet } from "@/components/pwa/install-zustand";
import { ansichtZu, oeffnetInAnsicht } from "@/lib/datei-ansicht";
import { Verweis } from "./verweis";

const MODI = ["(display-mode: standalone)", "(pointer: coarse)"];

function folge(melde: () => void): () => void {
  const medien = MODI.map((m) => window.matchMedia(m));
  medien.forEach((m) => m.addEventListener("change", melde));
  return () => medien.forEach((m) => m.removeEventListener("change", melde));
}

const jetzt = () => oeffnetInAnsicht({ installiert: alsAppGestartet(), fingerbedienung: window.matchMedia("(pointer: coarse)").matches });

export interface DateiVerweisProps {
  /** Datei-Route der App aus der Tabelle in src/lib/datei-ansicht.ts, ohne Parameter */
  href: string;
  children: ReactNode;
  /** `verweis`: Textlink; `schlicht`: ohne eigenes Aussehen, für Vorschaubilder und mit `buttonKlassen` */
  art?: "verweis" | "schlicht";
  /** mitten im Satz (nur `verweis`) */
  imText?: boolean;
  className?: string;
  title?: string;
  "aria-label"?: string;
}

export function DateiVerweis({ href, art = "verweis", imText, children, ...rest }: DateiVerweisProps) {
  const inAnsicht = useSyncExternalStore(folge, jetzt, () => true);
  const ansicht = ansichtZu(href);
  // Nicht in der Tabelle: Der Test `datei-ansicht.test.ts` verlangt jede Datei-Route dort; im Betrieb lieber öffnen als nichts tun.
  if (!ansicht || !inAnsicht) {
    if (art === "schlicht") return <a href={href} target="_blank" rel="noopener" {...rest}>{children}</a>;
    return <Verweis href={href} target="_blank" imText={imText} {...rest}>{children}</Verweis>;
  }
  // Ohne Vorabladen: Die Ansicht fragt den Server erst beim Öffnen.
  const ziel = { href: ansicht, prefetch: false, onClick: merkeWegInAnsicht, ...rest };
  return art === "schlicht" ? <Link {...ziel}>{children}</Link> : <Verweis imText={imText} {...ziel}>{children}</Verweis>;
}
