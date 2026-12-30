"use client";

// Skript, das frühe Klicks merkt, und die Meldung, dass React übernommen hat (Regeln: src/lib/klick-nachholen.ts). Aufbau wie `ThemaSkript`: Das
// Skript läuft nur aus dem HTML des Servers, mit der Nonce der CSP; baut React die Seite im Browser auf, gibt es nichts zu merken.

import { useEffect } from "react";
import { KLICK_SKRIPT, meldeAppBereit } from "@/lib/klick-nachholen";

export function KlickNachholen({ nonce }: { nonce?: string }) {
  useEffect(meldeAppBereit, []);
  const imBrowser = typeof window !== "undefined";
  return <script nonce={nonce} type={imBrowser ? "text/plain" : undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: KLICK_SKRIPT }} />;
}
