"use client";

// Setzt das Farbschema vor dem ersten Zeichnen, damit nichts aufblitzt. Das Skript läuft nur aus dem HTML des Servers.
// Bricht der Server die Seite früh ab (z. B. `notFound()` vor dem ersten Senden), schickt Next.js nur eine leere
// Fehlerhülle, und React baut die ganze Seite im Browser auf. Ein `<script>` würde dort nie ausgeführt, und React
// meldet „Encountered a script tag while rendering React component“. Darum trägt das Element im Browser den Typ eines
// Datenblocks (`text/plain`: keine Meldung, nichts Ausführbares), und das Farbschema setzt dann der Layout-Effekt
// noch vor dem ersten Zeichnen. Der Unterschied zum Server-HTML beim Hydrieren ist gewollt (suppressHydrationWarning).

import { useLayoutEffect } from "react";

const SKRIPT = `(function(){try{var t=localStorage.getItem("thema");var d=t==="dunkel"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

/** Wie SKRIPT, für den Aufbau im Browser. */
function farbschemaSetzen() {
  try {
    const t = window.localStorage.getItem("thema");
    const dunkel = t === "dunkel" || ((!t || t === "system") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dunkel);
  } catch {
    // ohne Speicherzugriff bleibt das helle Schema
  }
}

export function ThemaSkript({ nonce }: { nonce?: string }) {
  useLayoutEffect(farbschemaSetzen, []);
  const imBrowser = typeof window !== "undefined";
  return <script nonce={nonce} type={imBrowser ? "text/plain" : undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SKRIPT }} />;
}
