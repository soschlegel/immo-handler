// Setzt das Exposé einer Einheit als PDF (Paket „Exposé“) mit der PDF-Grundlage (src/server/pdf/satz.ts): Titel mit
// Titelbild, Eckdaten, Beschreibung, Ausstattung, Fotos im Raster, Grundriss, Energieausweis-Angaben (§ 87 GEG),
// virtueller Rundgang als Link und QR-Code, Kontakt, Stand. Die Bilddaten (schon verkleinert) liefert der Dienst.
// Keine Angaben zu Mietern: Das Exposé richtet sich an Interessenten.

import { encode } from "uqr";
import { FARBE, GROESSE, PdfSatz, type BildKachel } from "@/server/pdf/satz";

export interface ExposeTextAbschnitt {
  titel: string;
  text: string | null;
  /** Aufzählung nach dem Text (Ausstattungsmerkmale). */
  liste?: string[];
}

export interface ExposePdfDaten {
  /** Überschrift des Exposés (Pflicht; der Dienst setzt einen Vorschlag, wenn keine angegeben ist). */
  titel: string;
  /** Anschrift bzw. Lage unter dem Titel. */
  unterzeile: string;
  /** Stand-Datum „TT.MM.JJJJ“. */
  stand: string;
  titelbild: Uint8Array | null;
  eckdaten: [string, string][];
  /** Abschnitte in Reihenfolge; ohne Text und Liste entfallen sie. */
  texte: ExposeTextAbschnitt[];
  fotos: BildKachel[];
  grundriss: Uint8Array | null;
  /** Sichtbarer Vermerk, wenn Titelbild bzw. Grundriss nicht eingebettet werden (z. B. „Bild zu groß, nicht im PDF“). */
  titelbildHinweis?: string | null;
  grundrissHinweis?: string | null;
  /** Zeilen der Energieausweis-Angaben; null = Abschnitt entfällt (Stellplatz). */
  energieausweis: [string, string][] | null;
  kontakt: { name: string | null; telefon: string | null; email: string | null } | null;
  rundgangUrl: string | null;
  erstelltAm?: Date;
}

const FOTOS = { spalten: 2, maxHoehe: 190 } as const;
const QR_GROESSE = 92;

/** QR-Code als Quadrate (ohne Bild, damit er scharf bleibt); `x`, `y` linke obere Ecke. */
function zeichneQr(satz: PdfSatz, text: string, x: number, y: number, groesse: number): void {
  const qr = encode(text, { ecc: "M", border: 0 });
  const modul = groesse / qr.size;
  const doc = satz.doc.save().fillColor("#000000");
  qr.data.forEach((zeile, r) =>
    zeile.forEach((an, s) => {
      if (an) doc.rect(x + s * modul, y + r * modul, modul + 0.05, modul + 0.05);
    }),
  );
  doc.fill();
  satz.doc.restore();
}

export async function exposeAlsPdf(d: ExposePdfDaten): Promise<Buffer> {
  const satz = new PdfSatz({
    titel: `Exposé – ${d.titel}`,
    thema: "Exposé zur Vermietung",
    stichwoerter: "Exposé, Vermietung",
    kopfzeile: `Exposé – ${d.titel}`,
    fusszeile: `Stand ${d.stand} · Angaben ohne Gewähr`,
    erstelltAm: d.erstelltAm,
  });

  // Titelseite: Titel, Titelbild, Eckdaten
  satz.titel(d.titel, d.unterzeile);
  if (d.titelbild && satz.oeffneBild(d.titelbild)) satz.bild(d.titelbild, { maxHoehe: 330, mittig: true });
  else if (d.titelbildHinweis) satz.absatz(d.titelbildHinweis, { ausrichtung: "left" });
  if (d.eckdaten.length > 0) {
    satz.ueberschrift("Eckdaten", { folgeZeilen: Math.min(d.eckdaten.length, 4) });
    satz.tabelle({ spalten: [{ anteil: 2, fett: true }, { anteil: 4 }], zeilen: d.eckdaten });
  }

  for (const t of d.texte) {
    const liste = t.liste ?? [];
    if (!t.text && liste.length === 0) continue;
    satz.ueberschrift(t.titel, { folgeZeilen: 3 });
    if (t.text) for (const absatz of t.text.split(/\n\s*\n/)) satz.absatz(absatz.trim(), { ausrichtung: "left" });
    if (liste.length > 0) satz.liste(liste);
  }

  if (d.fotos.length > 0) {
    satz.stelleSicher(satz.textzeile * 2.5 + satz.bilderErsteZeileHoehe(d.fotos, FOTOS));
    satz.ueberschrift("Fotos", { folgeZeilen: 1 });
    satz.bilderReihe(d.fotos, FOTOS);
  }

  if (d.grundriss) {
    const offen = satz.oeffneBild(d.grundriss);
    if (offen) {
      const maxHoehe = satz.seitenhoehe - satz.textzeile * 4;
      const h = Math.min(offen.hoehe * (satz.breite / offen.breite), maxHoehe);
      satz.stelleSicher(satz.textzeile * 2.5 + h);
      satz.ueberschrift("Grundriss", { folgeZeilen: 1 });
      satz.bild(d.grundriss, { maxHoehe, mittig: true });
    }
  } else if (d.grundrissHinweis) {
    satz.ueberschrift("Grundriss", { folgeZeilen: 1 });
    satz.absatz(d.grundrissHinweis, { ausrichtung: "left" });
  }

  if (d.energieausweis) {
    const hoehe = satz.textzeile * (d.energieausweis.length + 3);
    satz.stelleSicher(hoehe);
    satz.ueberschrift("Energieausweis", { folgeZeilen: d.energieausweis.length });
    satz.tabelle({ spalten: [{ anteil: 2, fett: true }, { anteil: 4 }], zeilen: d.energieausweis, rahmen: false });
  }

  if (d.rundgangUrl) {
    satz.stelleSicher(satz.textzeile * 2.5 + QR_GROESSE + 10);
    satz.ueberschrift("Virtueller Rundgang", { folgeZeilen: 1 });
    const y = satz.doc.y;
    zeichneQr(satz, d.rundgangUrl, satz.links, y, QR_GROESSE);
    const x = satz.links + QR_GROESSE + 16;
    const breite = satz.breite - QR_GROESSE - 16;
    satz.schrift(false, GROESSE.text);
    satz.doc.text("Den Rundgang im Browser öffnen oder den QR-Code mit dem Handy scannen:", x, y, { width: breite });
    satz.doc.moveDown(0.3);
    satz.schrift(false, GROESSE.text, "#1d4ed8");
    satz.doc.text(d.rundgangUrl, x, satz.doc.y, { width: breite, link: d.rundgangUrl, underline: true });
    satz.doc.x = satz.links;
    satz.doc.y = Math.max(satz.doc.y, y + QR_GROESSE) + 10;
    satz.schrift();
  }

  const kontakt = d.kontakt && [d.kontakt.name, d.kontakt.telefon && `Telefon ${d.kontakt.telefon}`, d.kontakt.email && `E-Mail ${d.kontakt.email}`].filter(
    (z): z is string => !!z,
  );
  if (kontakt && kontakt.length > 0) {
    satz.stelleSicher(satz.textzeile * (kontakt.length + 3));
    satz.ueberschrift("Kontakt", { folgeZeilen: kontakt.length });
    satz.absatz(kontakt.join("\n"), { ausrichtung: "left" });
  }

  satz.absatz(`Stand ${d.stand}. Alle Angaben ohne Gewähr; maßgeblich ist der Mietvertrag.`, {
    ausrichtung: "left",
    groesse: GROESSE.klein,
    farbe: FARBE.gedaempft,
  });
  return satz.alsBuffer();
}
