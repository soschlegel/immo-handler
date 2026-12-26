"use client";

// Hinweis im Dialog „Nachweise und Vertragsdaten“ (Paket „neuvermietung“): Ist „öffentliche Stelle zahlt“ angekreuzt, aber noch kein
// Mietangebot erzeugt, hat der Interessent dort nichts zum Vorlegen. Nur ein Hinweis, keine Sperre.

import { useEffect, useRef, useState } from "react";
import { Meldung } from "@/components/ui/meldung";
import { AMT_HINWEIS } from "@/lib/interessenten/amt";

export function AmtHinweis() {
  const ref = useRef<HTMLDivElement>(null);
  const [an, setAn] = useState(false);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const lies = () => setAn(form.querySelector<HTMLInputElement>('input[type="checkbox"][name="oeffentlicheStelle"]')?.checked ?? false);
    lies();
    form.addEventListener("change", lies);
    return () => form.removeEventListener("change", lies);
  }, []);
  return <div ref={ref} className="empty:hidden">{an && <Meldung ton="hinweis">{AMT_HINWEIS}</Meldung>}</div>;
}
