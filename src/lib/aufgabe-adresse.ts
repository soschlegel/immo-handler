// Adresse einer einzelnen Aufgabe (Paket „reste“). Regel: Wer eine Aufgabe nennt (Suche, AuditLog, Mitteilung, Karte, Hinweis), verweist auf ihre
// Seite; wer mehrere meint („Aufgaben öffnen“), auf eine Liste. Der Anker `#aufgabe-<id>` in den Listen bleibt für gemerkte Links.
// Wächter: aufgabe-adresse.test.ts.

import { formularName, mitFormular } from "@/lib/formular/adresse";

/** Seite der Aufgabe; mit `bearbeiten` öffnet sich dort gleich das Formular. */
export function aufgabeHref(id: string, o: { bearbeiten?: boolean } = {}): string {
  return `/aufgaben/${id}${o.bearbeiten ? mitFormular("", formularName("aufgabe", id)) : ""}`;
}
