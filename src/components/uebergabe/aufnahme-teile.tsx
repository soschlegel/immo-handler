"use client";

// Kleine Bausteine der Aufnahme: große Bedienflächen fürs Handy.

import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { cn } from "@/lib/cn";

export const GROSS = "h-12 text-base";

export function GrossesFeld({
  id,
  beschriftung,
  hinweis,
  fehler,
  children,
  className,
}: {
  id: string;
  beschriftung: ReactNode;
  hinweis?: ReactNode;
  fehler?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {beschriftung}
      </label>
      {children}
      {hinweis && <p className="text-xs text-gedaempft">{hinweis}</p>}
      {fehler && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
    </div>
  );
}

export function GrosseEingabe({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(FELD_KLASSEN, GROSS, className)} {...rest} />;
}

export function GrosserText({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(FELD_KLASSEN, "min-h-24 py-2.5 text-base", className)} {...rest} />;
}

export function SchrittTitel({ titel, text }: { titel: string; text?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold tracking-tight">{titel}</h2>
      {text && <p className="mt-1 text-sm text-gedaempft">{text}</p>}
    </div>
  );
}
