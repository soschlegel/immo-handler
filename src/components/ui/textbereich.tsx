import type { Ref, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { FELD_KLASSEN } from "./felder";

export function Textbereich({ className, rows = 4, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea rows={rows} className={cn(FELD_KLASSEN, "py-2 leading-relaxed", className)} {...rest} />;
}
