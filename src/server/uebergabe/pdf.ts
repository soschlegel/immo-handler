// Setzt ein abgeschlossenes Übergabeprotokoll als PDF (Paket „Protokoll als PDF“): Angaben, Zählerstände, Schlüssel,
// Räume mit Zustand und Fotos, Bemerkungen, beide Unterschriften als Bild. Daten wie in der Ansicht (`ProtokollAnsicht`);
// die Bilddaten liefert der Dienst (ab 0.2.30 verkleinert und WebP umgewandelt, src/server/pdf/bilder.ts). Fehlen
// die Daten eines Fotos (WebP ohne sharp, unlesbar), erscheint ein Platzhalter.

import { papierSatz } from "@/lib/uebergabe";
import type { ProtokollAnsicht } from "@/server/dienste/uebergabe-ansicht";
import { MELDUNG_BILD_ZU_GROSS } from "@/server/pdf/bilder";
import { FARBE, GROESSE, PdfSatz, type BildKachel, type UnterschriftsFeld } from "@/server/pdf/satz";

export interface ProtokollBilder {
  /** Fotos nach Id: Inhalt fürs PDF (null = nicht einbettbar) und Typ wie abgelegt. */
  fotos: Map<string, { inhalt: Uint8Array | null; mimeTyp: string; zuGross?: boolean }>;
  unterschriften: { vermieter?: Uint8Array; mieter?: Uint8Array };
  /** Unterschriften, deren Bild wegen seiner Maße nicht eingebettet wird (Paket „sicher“; sichtbarer Vermerk). */
  unterschriftenZuGross?: { vermieter?: boolean; mieter?: boolean };
}

export const HINWEIS_UNTERSCHRIFT =
  "Die Unterschriften wurden am Gerät gezeichnet und als Bild gespeichert; sie sind keine qualifizierte elektronische Signatur.";

export const HINWEIS_PAPIER = "Das Protokoll wurde ohne am Gerät gezeichnete Unterschriften abgeschlossen; die Unterschriften liegen auf Papier vor.";

const FOTOS = { spalten: 3, maxHoehe: 150 } as const;

/** Zeitpunkt in deutscher Schreibweise (Zeitzone Berlin), z. B. „19.12.2026, 14:05“. */
export function zeitpunkt(d: Date): string {
  return d.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });
}

function kacheln(fotos: ProtokollAnsicht["fotosAllgemein"], bilder: ProtokollBilder): BildKachel[] {
  return fotos.map((f) => {
    const datei = bilder.fotos.get(f.id);
    const platzhalter = datei?.zuGross
      ? `Foto „${f.dateiname}“: ${MELDUNG_BILD_ZU_GROSS} – in der App beim Protokoll ansehen.`
      : datei?.mimeTyp === "image/webp"
        ? `WebP-Foto „${f.dateiname}“ – im PDF nicht darstellbar, in der App beim Protokoll ansehen.`
        : `Foto „${f.dateiname}“ ließ sich nicht einbetten – in der App beim Protokoll ansehen.`;
    return { daten: datei?.inhalt ?? undefined, beschriftung: f.beschriftung ?? undefined, platzhalter };
  });
}

export async function uebergabeprotokollAlsPdf(a: ProtokollAnsicht, bilder: ProtokollBilder, o: { erstelltAm?: Date } = {}): Promise<Buffer> {
  const wohnung = `${a.objekt.name} · ${a.wohnung.bezeichnung}`;
  const satz = new PdfSatz({
    titel: `${a.titel} – ${wohnung} – ${a.datum}`,
    thema: "Übergabeprotokoll",
    stichwoerter: `Übergabeprotokoll, ${a.art === "EINZUG" ? "Einzug" : "Auszug"}`,
    kopfzeile: `${a.titel} – ${wohnung} – ${a.datum}`,
    fusszeile: a.abgeschlossenAm ? `Abgeschlossen am ${zeitpunkt(a.abgeschlossenAm)}` : undefined,
    erstelltAm: o.erstelltAm,
  });

  satz.titel(a.titel, `${wohnung} · ${a.datum}`);
  satz.tabelle({
    spalten: [
      { anteil: 1.4, fett: true },
      { anteil: 4.6 },
    ],
    zeilen: [
      ["Einheit", `${wohnung}${a.wohnung.lage ? ` (${a.wohnung.lage})` : ""}\n${a.objekt.anschrift}`],
      ...(a.vermieter ? [["Vermieter", a.vermieter]] : []),
      ["Mieter", a.mieter.join(", ") || "–"],
      ["Datum der Übergabe", a.datum],
      ["Anwesend", a.anwesende || "–"],
    ],
    rahmen: false,
  });

  // Zählerstände
  satz.ueberschrift("Zählerstände", { folgeZeilen: Math.min(a.zaehler.length + 1, 4) });
  if (a.zaehler.length === 0) {
    satz.absatz(a.keineZaehler ? "Keine Zähler in dieser Einheit." : "Keine Zählerstände erfasst.", { ausrichtung: "left" });
  } else {
    const mitNotiz = a.zaehler.some((z) => z.notiz);
    satz.tabelle({
      spalten: [
        { titel: "Zähler", anteil: 1.5 },
        { titel: "Nummer", anteil: 1.4 },
        { titel: "Lage", anteil: 1.3 },
        { titel: "Stand", anteil: 1.4, ausrichtung: "right" },
        ...(mitNotiz ? [{ titel: "Notiz", anteil: 1.8 }] : []),
      ],
      zeilen: a.zaehler.map((z) => [z.art, z.nummer, z.lage ?? "–", `${z.stand} ${z.einheit}`.trim(), ...(mitNotiz ? [z.notiz ?? ""] : [])]),
    });
  }

  // Schlüssel
  satz.ueberschrift("Schlüssel", { folgeZeilen: Math.min(a.schluessel.length + 1, 4) });
  if (a.schluessel.length === 0) satz.absatz("Keine Schlüssel übergeben.", { ausrichtung: "left" });
  else {
    satz.tabelle({
      spalten: [
        { titel: "Anzahl", anteil: 0.8, ausrichtung: "right" },
        { titel: "Schlüssel", anteil: 2.6 },
        { titel: "Notiz", anteil: 2.6 },
      ],
      zeilen: a.schluessel.map((s) => [String(s.anzahl), s.art, s.notiz ?? ""]),
    });
  }

  // Räume: ein Raum mit Beschreibung und Fotos bleibt zusammen, solange er auf eine Seite passt; sonst wenigstens die
  // Überschrift mit der ersten Fotozeile. Die Überschrift „Räume“ bleibt mit dem Anfang des ersten Raums zusammen
  // (der erste Raum darf dafür geteilt werden, damit die Überschrift nicht allein steht).
  const raumHoehe = (r: ProtokollAnsicht["raeume"][number]) => {
    const fotos = kacheln(r.fotos, bilder);
    const ueber = 6 + satz.textzeile * 1.3 + 4;
    const text = r.beschreibung ? satz.absatzHoehe(r.beschreibung) : satz.textzeile;
    return {
      gesamt: ueber + text + satz.bilderReiheHoehe(fotos, FOTOS),
      anfang: ueber + Math.min(text, satz.textzeile * 3) + satz.bilderErsteZeileHoehe(fotos, FOTOS),
    };
  };
  if (a.raeume.length > 0) satz.stelleSicher(satz.textzeile * 2.5 + raumHoehe(a.raeume[0]).anfang);
  satz.ueberschrift("Räume", { folgeZeilen: 1 });
  for (const [i, r] of a.raeume.entries()) {
    const fotos = kacheln(r.fotos, bilder);
    const h = raumHoehe(r);
    satz.stelleSicher(i > 0 && h.gesamt < satz.seitenhoehe ? h.gesamt : h.anfang);
    satz.ueberschrift(`${r.name} – ${r.zustandText}`, { ebene: 2, folgeZeilen: 1 });
    if (r.beschreibung) satz.absatz(r.beschreibung, { ausrichtung: "left" });
    else if (fotos.length === 0) satz.absatz("Keine Anmerkungen.", { ausrichtung: "left", farbe: FARBE.gedaempft });
    if (fotos.length > 0) satz.bilderReihe(fotos, FOTOS);
  }

  if (a.fotosAllgemein.length > 0) {
    const fotos = kacheln(a.fotosAllgemein, bilder);
    satz.stelleSicher(satz.textzeile * 2 + satz.bilderErsteZeileHoehe(fotos, FOTOS));
    satz.ueberschrift("Weitere Fotos", { folgeZeilen: 1 });
    satz.bilderReihe(fotos, FOTOS);
  }

  if (a.bemerkungen) {
    satz.ueberschrift("Bemerkungen");
    satz.absatz(a.bemerkungen, { ausrichtung: "left" });
  }

  const abgeschlossen = a.abgeschlossenAm ? `Abgeschlossen am ${zeitpunkt(a.abgeschlossenAm)}. ` : "";
  if (a.papier) {
    const hinweis = `${abgeschlossen}${HINWEIS_PAPIER}`;
    satz.stelleSicher(satz.textzeile * 3 + satz.absatzHoehe(a.papier.hinweis) + satz.absatzHoehe(hinweis) + 10);
    satz.ueberschrift("Unterschriften", { folgeZeilen: 2 });
    satz.absatz(papierSatz(a.papier), { ausrichtung: "left" });
    satz.absatz(a.papier.hinweis, { ausrichtung: "left" });
    satz.absatz(hinweis, { ausrichtung: "left", groesse: GROESSE.klein, farbe: FARBE.gedaempft });
    return satz.alsBuffer();
  }

  // Unterschriften mit Abschlusszeitpunkt und Hinweis zusammenhalten.
  const felder: UnterschriftsFeld[] = a.unterschriften.map((u) => ({
    beschriftung: u.titel,
    name: u.name ?? undefined,
    bild: u.vorhanden && !bilder.unterschriftenZuGross?.[u.rolle] ? bilder.unterschriften[u.rolle] : undefined,
    vorbelegt: u.vorhanden && bilder.unterschriftenZuGross?.[u.rolle] ? `(Unterschrift: ${MELDUNG_BILD_ZU_GROSS})` : undefined,
  }));
  const hinweis = `${abgeschlossen}${HINWEIS_UNTERSCHRIFT}`;
  const UNTERSCHRIFT = { spalten: 2, hoehe: 70 };
  satz.stelleSicher(satz.textzeile * 2 + satz.unterschriftenHoehe(felder, UNTERSCHRIFT) + satz.absatzHoehe(hinweis) + 10);
  satz.ueberschrift("Unterschriften", { folgeZeilen: 1 });
  satz.unterschriften(felder, UNTERSCHRIFT);
  satz.absatz(hinweis, { ausrichtung: "left", groesse: GROESSE.klein, farbe: FARBE.gedaempft });
  return satz.alsBuffer();
}
