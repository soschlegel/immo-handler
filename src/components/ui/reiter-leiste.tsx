"use client";

import Link, { useLinkStatus } from "next/link";
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useLeistenRand } from "./leisten-rand";
import { reiterKlassen } from "./reiter-stil";

export interface LeistenReiter {
  id: string;
  text: string;
  /** kürzerer Name am Handy, mit dem `text` beginnt; vorgelesen wird der ganze */
  kurz?: string;
  href: string;
  /** Zahl hinter dem Titel; 0 wird nicht gezeigt */
  zahl?: number;
}

/**
 * Reiter mit eigenen Adressen (Paket „objektseite“): am Handy waagerecht wischbar, der offene Reiter rückt ins Bild, die Seite selbst
 * scrollt nicht. Ein Wechsel ersetzt die Adresse, damit „Zurück“ die Seite verlässt statt durch die Reiter zu gehen.
 */
export function ReiterLeiste({ reiter, aktiv, name }: { reiter: LeistenReiter[]; aktiv: string; name: string }) {
  const leiste = useRef<HTMLElement>(null);
  const maske = useLeistenRand(leiste, aktiv, (el) => el.querySelector<HTMLElement>('[aria-current="page"]'));
  return (
    <>
      <div data-druck-text={reiter.find((r) => r.id === aktiv)?.text ?? ""} className="mb-2" />
      <nav ref={leiste} aria-label={name} className="relative mb-4 flex sm:mb-6 sm:gap-1 overflow-x-auto border-b border-rand [scrollbar-width:thin]" style={{ maskImage: maske }}>
        {reiter.map((r) => (
          <Link
            key={r.id}
            href={r.href}
            replace
            scroll={false}
            aria-current={r.id === aktiv ? "page" : undefined}
            className={reiterKlassen(r.id === aktiv)}
          >
            <Titel>
              {r.kurz ?? r.text}
              {r.kurz && <span className="max-sm:sr-only">{r.text.slice(r.kurz.length)}</span>}
              {r.zahl ? <span className="font-normal text-gedaempft tabular-nums"> {r.zahl}</span> : null}
            </Titel>
          </Link>
        ))}
      </nav>
    </>
  );
}

/** Bis der neue Reiter da ist, pulsiert sein Titel ruhig. */
function Titel({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={cn(pending && "motion-safe:animate-pulse text-akzent")}>{children}</span>;
}
