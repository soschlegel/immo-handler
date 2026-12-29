// Zusammenbau des Vertragstexts aus den Bausteinen der Vorlage. Reine Funktion (Vorschau im Browser, PDF auf dem Server).

import { formatiereDatum } from "@/lib/datum";
import type { Werte } from "./angaben";
import { Kontext, nummeriere, type Vertrag } from "./vertrag";
import { BAUSTEINE, VORLAGE } from "./vorlage";

export const VERTRAGSTITEL = "Mietvertrag über Wohnraum";

/** Setzt den Vertrag zusammen. Fehlende Pflichtangaben erscheinen als „[fehlt: …]“ (im Entwurf zum Vorlegen „[noch offen: …]“) und stehen in `luecken`. */
export function setzeVertrag(w: Werte, o: { entwurf?: boolean } = {}): Vertrag {
  const k = new Kontext(w, o.entwurf ? "noch offen" : "fehlt");
  const a = w.angaben;
  const v = a.vermieter;

  const kontakt = (x: { email: string; telefon: string }) => [
    ...(x.email.trim() ? [`E-Mail: ${x.email.trim()}`] : []),
    ...(x.telefon.trim() ? [`Telefon: ${x.telefon.trim()}`] : []),
  ];
  const einzeilig = (s: string) => s.replace(/\s*\n\s*/g, ", ");
  // Mehrere Vermieter (Paket „eigentuemer“): je Vermieter eine Zeile „Name, Anschrift“, danach die gemeinsamen Angaben.
  const weitere = a.weitereVermieter;
  const vermieter = [
    ...(weitere.length === 0
      ? [k.t(v.name, "Name des Vermieters"), einzeilig(k.t(v.anschrift, "Anschrift des Vermieters"))]
      : [
          `${k.t(v.name, "Name von Vermieter 1")}, ${einzeilig(k.t(v.anschrift, "Anschrift von Vermieter 1"))}`,
          ...weitere.map((x, i) => `${k.t(x.name, `Name von Vermieter ${i + 2}`)}, ${einzeilig(k.t(x.anschrift, `Anschrift von Vermieter ${i + 2}`))}`),
        ]),
    ...(v.vertreter.trim() ? [`vertreten durch ${v.vertreter.trim()}`] : []),
    ...kontakt(v),
  ];
  const mieter = (w.mieter.length ? w.mieter : [{ name: "", geburtsdatum: null, anschrift: "", email: "", telefon: "" }]).map((m, i) => [
    k.t(m.name, `Name von Mieter ${i + 1}`),
    ...(m.geburtsdatum ? [`geboren am ${formatiereDatum(m.geburtsdatum)}`] : []),
    ...(m.anschrift ? [`bisherige Anschrift: ${m.anschrift.replace(/\s*\n\s*/g, ", ")}`] : []),
    ...kontakt(m),
  ]);

  const paragraphen = nummeriere(BAUSTEINE.map((b) => b(k)).filter((b) => b !== null));

  const anlagen = [
    ...(a.zustand.protokoll ? [`Übergabeprotokoll (bei Übergabe ${k.haus ? "des Hauses" : "der Wohnung"})`] : []),
    ...(a.anlagen.hausordnung ? ["Hausordnung"] : []),
    ...(a.anlagen.datenschutz ? ["Datenschutzhinweise"] : []),
    ...a.anlagen.weitere
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean),
  ];

  const vermieterName = v.name.trim() + (v.vertreter.trim() ? `, vertreten durch ${v.vertreter.trim()}` : "");
  const unterschriften = [
    { beschriftung: weitere.length > 0 ? "Vermieter 1" : "Vermieter", name: vermieterName },
    ...weitere.map((x, i) => ({ beschriftung: `Vermieter ${i + 2}`, name: x.name.trim() })),
    ...w.mieter.map((m, i) => ({ beschriftung: w.mieter.length > 1 ? `Mieter ${i + 1}` : "Mieter", name: m.name })),
  ];

  return {
    titel: VERTRAGSTITEL,
    vorlage: { ...VORLAGE },
    parteien: { vermieter, mieter, ...(weitere.length > 0 ? { mehrereVermieter: true } : {}) },
    paragraphen,
    anlagen,
    abschluss: { ort: a.abschluss.ort.trim(), datum: w.abschlussDatum ? formatiereDatum(w.abschlussDatum) : "" },
    unterschriften,
    luecken: k.luecken,
  };
}

/** Kurzbezeichnung der Mietsache für Kopfzeile und Titel des Dokuments. */
export function mietsacheKurz(w: Werte): string {
  const m = w.angaben.mietsache;
  return [m.bezeichnung.trim(), [m.strasse.trim(), m.ort.trim()].filter(Boolean).join(", ")].filter(Boolean).join(" – ");
}
