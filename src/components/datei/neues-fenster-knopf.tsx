"use client";

import { ExternalLink } from "lucide-react";
import { useSyncExternalStore } from "react";
import { alsAppGestartet } from "@/components/pwa/install-zustand";
import { buttonKlassen } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const ohneAbo = () => () => {};

/** „In neuem Fenster öffnen“, nie in der installierten App: Dort gäbe es aus dem Fenster keinen Rückweg. `kompakt`: am Handy nur das Symbol. */
export function NeuesFensterKnopf({ href, kompakt = false }: { href: string; kompakt?: boolean }) {
  const installiert = useSyncExternalStore(ohneAbo, alsAppGestartet, () => true);
  if (installiert) return null;
  return (
    <a href={href} target="_blank" rel="noopener" className={cn(buttonKlassen("sekundaer"), kompakt ? "min-h-11 min-w-11 max-sm:px-0" : "h-12 px-6 text-base")}>
      <ExternalLink aria-hidden />
      <span className={cn(kompakt && "max-sm:sr-only")}>In neuem Fenster öffnen</span>
    </a>
  );
}
