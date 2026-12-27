import type { InputHTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";
import { FELD_KLASSEN } from "./felder";

export function Eingabefeld({ className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input className={cn(FELD_KLASSEN, "h-10", className)} {...rest} />;
}
