// Doppelte Kontakte erkennen (Paket „kontakte“). Reine Funktion; der Dienst übergibt nur Kontakte, die die Person sehen darf.
//
// Als möglicherweise doppelt gilt ein Kontakt mit
// - gleicher E-Mail-Adresse (ohne Groß/klein) oder
// - gleicher Telefonnummer (Telefon oder Mobil, in Inlandsform verglichen) oder
// - gleichem Namen UND gleicher Firma (ohne Groß/klein, Akzente und Umlautpunkte; auch beide ohne Firma bzw. ohne Namen).
// Nur ein Hinweis: Zwei Personen einer Firma dürfen dieselbe Nummer haben. Die Entscheidung trifft der Anwender.

import { suchform } from "@/lib/listen";
import { telefonSchluessel } from "./telefon";

export interface DublettenAngaben {
  name: string | null;
  firma: string | null;
  email: string | null;
  telefon: string | null;
  mobil: string | null;
}

export type DublettenGrund = "email" | "telefon" | "name";

export const DUBLETTEN_GRUND_TEXT: Record<DublettenGrund, string> = {
  email: "gleiche E-Mail-Adresse",
  telefon: "gleiche Telefonnummer",
  name: "gleicher Name",
};

const text = (w: string | null) => suchform(w ?? "").replace(/\s+/g, " ").trim();
const nummern = (k: DublettenAngaben) => [k.telefon, k.mobil].flatMap((n) => telefonSchluessel(n) ?? []);

/** Gründe, aus denen `a` und `b` derselbe Kontakt sein könnten (leer = keine). */
export function dublettenGruende(a: DublettenAngaben, b: DublettenAngaben): DublettenGrund[] {
  const gruende: DublettenGrund[] = [];
  if (text(a.email) && text(a.email) === text(b.email)) gruende.push("email");
  const andere = nummern(b);
  if (nummern(a).some((n) => andere.includes(n))) gruende.push("telefon");
  if ((text(a.name) || text(a.firma)) && text(a.name) === text(b.name) && text(a.firma) === text(b.firma)) gruende.push("name");
  return gruende;
}

/** Vorhandene Kontakte, die zu den neuen Angaben passen; die mit den meisten Übereinstimmungen zuerst. */
export function findeDubletten<T extends DublettenAngaben>(neu: DublettenAngaben, vorhandene: readonly T[]): { kontakt: T; gruende: DublettenGrund[] }[] {
  return vorhandene
    .map((kontakt) => ({ kontakt, gruende: dublettenGruende(neu, kontakt) }))
    .filter((x) => x.gruende.length > 0)
    .sort((a, b) => b.gruende.length - a.gruende.length);
}
