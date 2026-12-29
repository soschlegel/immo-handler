"use client";

import { createContext } from "react";

/** Steht eine Komponente im Seitenkopf (`KopfAktionen`)? Dann gibt sie ihren Knopf ohne Hülle zurück, damit Regel und Menü ihn finden. */
export const ImSeitenkopf = createContext(false);
