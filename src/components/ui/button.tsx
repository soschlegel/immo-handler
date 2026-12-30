import type { ButtonHTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariante = "primaer" | "sekundaer" | "geist" | "gefahr";
export type ButtonGroesse = "klein" | "normal" | "icon";

const VARIANTEN: Record<ButtonVariante, string> = {
  // `knopf-primaer` ist nur ein Kennzeichen: Der Seitenkopf erkennt daran die hervorgehobene Aktion (globals.css).
  primaer: "knopf-primaer bg-akzent text-akzent-text shadow-karte hover:bg-akzent-hover",
  sekundaer: "border border-rand bg-flaeche text-text shadow-karte hover:bg-flaeche-2 hover:border-rand-stark",
  // Nur als Symbol ohne Rahmen; mit Text siehe `buttonKlassen`.
  geist: "text-gedaempft hover:bg-flaeche-2 hover:text-text",
  gefahr: "bg-fehler text-white shadow-karte hover:opacity-90",
};

const GROESSEN: Record<ButtonGroesse, string> = {
  klein: "knopf-klein h-8 px-3 text-sm gap-1.5",
  normal: "h-10 px-4 text-sm gap-2",
  icon: "knopf-icon h-9 w-9 justify-center",
};

/** Paket „ansicht“: Eine Aktion mit Text ist nie nackter Text, auch die zurückhaltende Variante hat einen Rand. */
const GEIST_MIT_TEXT = "border border-rand text-text hover:bg-flaeche-2 hover:border-rand-stark";

/** Klassen eines Buttons, z. B. für Links, die wie ein Button aussehen sollen. */
export function buttonKlassen(variante: ButtonVariante = "primaer", groesse: ButtonGroesse = "normal") {
  return cn(
    // `knopf` ist nur ein Kennzeichen: Knöpfe werden nicht gedruckt (globals.css).
    "knopf inline-flex shrink-0 items-center justify-center rounded-lg font-medium transition-colors",
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
    variante === "geist" && groesse !== "icon" ? GEIST_MIT_TEXT : VARIANTEN[variante],
    GROESSEN[groesse],
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  variante?: ButtonVariante;
  groesse?: ButtonGroesse;
}

export function Button({ variante, groesse, className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={cn(buttonKlassen(variante, groesse), className)} {...rest} />;
}
