"use client";

import { ExternalLink } from "lucide-react";
import { useSyncExternalStore } from "react";
import { alsAppGestartet } from "@/components/pwa/install-zustand";
import { buttonKlassen } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const ohneAbo = () => () => {};

/** „In neuem Fenster öffnen“, nie in der installierten App: Dort gäbe es aus dem Fenster keinen Rückweg. Am Handy nur das Symbol. */
export function NeuesFensterKnopf({ href }: { href: string }) {
  const installiert = useSyncExternalStore(ohneAbo, alsAppGestartet, () => true);
  if (installiert) return null;
  return (
    <a href={href} target="_blank" rel="noopener" className={cn(buttonKlassen("sekundaer"), "min-h-11 min-w-11 max-sm:px-0")}>
      <ExternalLink aria-hidden />
      <span className="max-sm:sr-only">In neuem Fenster öffnen</span>
    </a>
  );
}
