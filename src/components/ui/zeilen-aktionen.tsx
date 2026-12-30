"use client";

// Aktionen einer Tabellenzeile (Paket „optik“): in breiten Tabellen die Symbol-Knöpfe nebeneinander, in schmalen (unter
// 32 rem, dann ist die Zeile eine Karte) ein Drei-Punkte-Menü mit Text (`AktionsMenue`).

import { EllipsisVertical } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AktionsMenue, leseEintrag, type MenueEintrag } from "./aktions-menue";
import { useNachholen } from "./nachholen";

export function ZeilenAktionen({ name, children }: { /** Eintrag, zu dem das Menü gehört, z. B. „Grundsteuer 2025 WE 1“ */ name: string; children: ReactNode }) {
  const id = useId();
  const knoepfe = useRef<HTMLDivElement>(null);
  const oeffner = useRef<HTMLButtonElement>(null);
  const nachholen = useNachholen(oeffner);
  const [eintraege, setEintraege] = useState<MenueEintrag[] | null>(null);

  const schliesse = (fokus: boolean) => {
    flushSync(() => setEintraege(null));
    if (fokus) oeffner.current?.focus();
  };
  const oeffne = () => setEintraege([...(knoepfe.current?.querySelectorAll<HTMLElement>(":scope > button") ?? [])].map(leseEintrag));

  return (
    <div className="flex justify-end">
      <div ref={knoepfe} data-zeilenaktionen className="-my-1 flex justify-end @max-lg:[&>button]:hidden">
        {children}
      </div>
      <button
        {...nachholen}
        type="button"
        data-aktionsmenue
        aria-haspopup="menu"
        aria-expanded={eintraege !== null}
        aria-controls={eintraege ? id : undefined}
        aria-label={`Aktionen zu ${name}`}
        onClick={() => (eintraege ? schliesse(false) : oeffne())}
        className="-my-2.5 flex size-11 shrink-0 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text @lg:hidden"
      >
        <EllipsisVertical className="size-5" aria-hidden />
      </button>
      {eintraege && <AktionsMenue eintraege={eintraege} titel={`Aktionen zu ${name}`} art="klappe" id={id} oeffner={oeffner} onSchliesse={schliesse} />}
    </div>
  );
}
