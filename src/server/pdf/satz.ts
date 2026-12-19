// Seitensatz für PDFs mit pdfkit: wiederverwendbare Bausteine (Seitenrahmen A4, Kopf- und Fußzeile mit
// „Seite x von y“, Titel, Überschriften, Absätze mit Randmarke, Listen, Tabellen, Hinweiskasten, Bilder,
// Bilderreihen, Unterschriftsfelder mit oder ohne gezeichnete Unterschrift). Genutzt vom Mietvertrag und vom Übergabeprotokoll.
//
// Regeln: Eine Überschrift steht nie allein am Seitenende (Platz für die Überschrift und die ersten Zeilen danach
// wird vorher geprüft); ein Absatz beginnt nur, wenn mindestens zwei Zeilen passen; Tabellenzeilen und
// Unterschriftszeilen werden nicht geteilt, der Tabellenkopf wiederholt sich auf jeder Seite.
// Texte werden als Text gesetzt (kein Markup) – Eingaben von Nutzern erscheinen so, wie sie eingegeben wurden.

import PDFDocument from "pdfkit";
import { SCHRIFT_FETT, SCHRIFT_NORMAL, schriftDaten } from "./schrift";

type Doc = PDFKit.PDFDocument;

/** Seitenränder in Punkt (1 pt = 1/72 Zoll; A4 = 595,28 × 841,89 pt). */
export const RAND = { top: 74, bottom: 70, left: 64, right: 64 } as const;

export const FARBE = {
  text: "#1b1b1b",
  gedaempft: "#5a5a5a",
  linie: "#9a9a9a",
  flaeche: "#f1f1f1",
} as const;

export const GROESSE = { text: 9.8, klein: 8.3, ueberschrift1: 11.2, ueberschrift2: 10.2, titel: 16 } as const;
const ZEILENABSTAND = 2.2;

export interface SatzOptionen {
  /** Titel in den Dokument-Metadaten (wird in der Titelleiste des Betrachters angezeigt). */
  titel: string;
  /** Kopfzeile der ersten Seiten (bis `beginneAbschnitt` eine andere setzt). */
  kopfzeile: string;
  /** Text links in der Fußzeile, z. B. Stand einer Vorlage. */
  fusszeile?: string;
  /** Seiten des ersten Abschnitts zählen für „Seite x von y“ mit (Standard: ja). */
  nummeriert?: boolean;
  autor?: string;
  thema?: string;
  stichwoerter?: string;
  /** Sprache des Dokuments (Standard „de-DE“). */
  sprache?: string;
  /** Erstellungszeitpunkt in den Metadaten (Standard: jetzt; für Tests fest setzbar). */
  erstelltAm?: Date;
}

interface SeitenRahmen {
  kopfzeile: string;
  fusszeile?: string;
  nummeriert: boolean;
}

export interface TabellenSpalte {
  titel?: string;
  /** Anteil an der Breite (wird auf die Summe aller Anteile bezogen). */
  anteil: number;
  ausrichtung?: "left" | "right" | "center";
  fett?: boolean;
}

export interface TabellenDefinition {
  spalten: TabellenSpalte[];
  zeilen: string[][];
  /** Kopfzeile aus den Spaltentiteln (Standard: wenn eine Spalte einen Titel hat); wiederholt sich je Seite. */
  kopf?: boolean;
  /** Linien um die Zellen (Standard: ja). Ohne Rahmen eignet sich die Tabelle für Angaben „Bezeichnung: Wert“. */
  rahmen?: boolean;
  groesse?: number;
  /** Einzug links in Punkt (z. B. bündig mit dem Text eines Absatzes mit Randmarke). */
  einzug?: number;
}

export interface UnterschriftsFeld {
  /** Rolle unter der Linie, z. B. „Vermieter“. */
  beschriftung: string;
  /** Name unter der Rolle. */
  name?: string;
  /** Vorbelegter Text über der Linie, z. B. Ort und Datum. */
  vorbelegt?: string;
  /** Gezeichnete Unterschrift (PNG oder JPEG), proportional in die freie Fläche über der Linie gesetzt. */
  bild?: Uint8Array;
}

/** Ein Bild in einer Bilderreihe; ohne lesbare `daten` erscheint ein Kasten mit `platzhalter`. */
export interface BildKachel {
  daten?: Uint8Array;
  beschriftung?: string;
  /** Text im Platzhalter-Kasten (z. B. „WebP-Foto nicht eingebettet“), wenn `daten` fehlen oder nicht lesbar sind. */
  platzhalter?: string;
}

export interface BilderReiheOptionen {
  /** Bilder je Zeile (Standard 3). */
  spalten?: number;
  /** Höchste Bildhöhe in Punkt (Standard 150). */
  maxHoehe?: number;
}

interface OffenesBild {
  bild: unknown;
  breite: number;
  hoehe: number;
}

const PLATZHALTER_HOEHE = 70;

export class PdfSatz {
  readonly doc: Doc;
  private readonly rahmen: SeitenRahmen[] = [];
  private aktuellerRahmen: SeitenRahmen;
  private seiteHatInhalt = false;

  constructor(o: SatzOptionen) {
    this.aktuellerRahmen = { kopfzeile: o.kopfzeile, fusszeile: o.fusszeile, nummeriert: o.nummeriert ?? true };
    this.doc = new PDFDocument({
      size: "A4",
      margins: { ...RAND },
      autoFirstPage: false,
      bufferPages: true,
      pdfVersion: "1.7",
      lang: o.sprache ?? "de-DE",
      displayTitle: true,
      // Schrift direkt als Daten: so lädt pdfkit keine Standardschrift (Helvetica) aus seinem Paketordner.
      font: schriftDaten(SCHRIFT_NORMAL) as unknown as string,
      // Nur gesetzte Felder: pdfkit kommt mit leeren Einträgen nicht zurecht.
      info: Object.fromEntries(
        Object.entries({
          Title: o.titel,
          Author: o.autor,
          Subject: o.thema,
          Keywords: o.stichwoerter,
          Creator: "Immobilienverwaltung",
          Producer: "Immobilienverwaltung (pdfkit)",
          CreationDate: o.erstelltAm ?? new Date(),
        }).filter(([, w]) => w !== undefined),
      ),
    });
    this.doc.registerFont(SCHRIFT_NORMAL, schriftDaten(SCHRIFT_NORMAL));
    this.doc.registerFont(SCHRIFT_FETT, schriftDaten(SCHRIFT_FETT));
    // Jede neue Seite (auch der automatische Umbruch in langen Absätzen) bekommt den Rahmen des Abschnitts.
    this.doc.on("pageAdded", () => {
      this.rahmen.push({ ...this.aktuellerRahmen });
      this.seiteHatInhalt = false;
    });
    this.doc.addPage();
    this.schrift();
  }

  // -------------------------------------------------------------------------
  // Maße und Seitensteuerung
  // -------------------------------------------------------------------------

  get links(): number {
    return RAND.left;
  }

  get breite(): number {
    return this.doc.page.width - RAND.left - RAND.right;
  }

  get unten(): number {
    return this.doc.page.height - RAND.bottom;
  }

  /** Verbleibende Höhe auf der aktuellen Seite. */
  get platz(): number {
    return this.unten - this.doc.y;
  }

  /** Anzahl der Seiten bisher. */
  get seitenzahl(): number {
    return this.doc.bufferedPageRange().count;
  }

  neueSeite(): void {
    this.doc.addPage();
    this.doc.x = this.links;
  }

  /** Beginnt eine neue Seite, wenn `hoehe` nicht mehr auf die aktuelle passt. */
  stelleSicher(hoehe: number): void {
    if (this.seiteHatInhalt && this.doc.y + hoehe > this.unten) this.neueSeite();
  }

  /**
   * Neuer Abschnitt mit eigener Kopfzeile und Zählung (z. B. ein Hinweisblatt ohne Seitenzahl vor dem Vertrag).
   * Beginnt auf einer neuen Seite, außer die aktuelle ist noch leer.
   */
  beginneAbschnitt(r: { kopfzeile: string; fusszeile?: string; nummeriert: boolean }): void {
    this.aktuellerRahmen = { ...r };
    if (this.seiteHatInhalt) this.neueSeite();
    else this.rahmen[this.rahmen.length - 1] = { ...r };
  }

  abstand(pt: number): void {
    this.doc.y += pt;
  }

  /** Setzt Schrift, Größe und Farbe. */
  schrift(fett = false, groesse: number = GROESSE.text, farbe: string = FARBE.text): Doc {
    return this.doc.font(fett ? SCHRIFT_FETT : SCHRIFT_NORMAL).fontSize(groesse).fillColor(farbe);
  }

  private zeilenhoehe(): number {
    return this.doc.currentLineHeight(true) + ZEILENABSTAND;
  }

  private markiereInhalt(): void {
    this.seiteHatInhalt = true;
  }

  // -------------------------------------------------------------------------
  // Textbausteine
  // -------------------------------------------------------------------------

  /** Dokumenttitel, zentriert, mit optionaler Unterzeile. */
  titel(text: string, unterzeile?: string): void {
    this.schrift(true, GROESSE.titel);
    this.stelleSicher(this.doc.heightOfString(text, { width: this.breite }) + 40);
    this.doc.text(text, this.links, this.doc.y, { width: this.breite, align: "center" });
    if (unterzeile) {
      this.abstand(3);
      this.schrift(false, GROESSE.text, FARBE.gedaempft);
      this.doc.text(unterzeile, this.links, this.doc.y, { width: this.breite, align: "center", lineGap: ZEILENABSTAND });
    }
    this.abstand(14);
    this.markiereInhalt();
    this.schrift();
  }

  /**
   * Überschrift (Ebene 1 oder 2). Passt sie samt `folgeZeilen` Zeilen Fließtext nicht mehr auf die Seite,
   * beginnt eine neue Seite.
   */
  ueberschrift(text: string, o: { ebene?: 1 | 2; folgeZeilen?: number } = {}): void {
    const ebene = o.ebene ?? 1;
    const groesse = ebene === 1 ? GROESSE.ueberschrift1 : GROESSE.ueberschrift2;
    this.schrift();
    const folge = this.zeilenhoehe() * (o.folgeZeilen ?? 3);
    this.schrift(true, groesse);
    const vorher = this.seiteHatInhalt ? (ebene === 1 ? 9 : 6) : 0;
    const hoehe = vorher + this.doc.heightOfString(text, { width: this.breite, lineGap: ZEILENABSTAND }) + 4 + folge;
    this.stelleSicher(hoehe);
    if (this.seiteHatInhalt) this.abstand(vorher);
    this.doc.text(text, this.links, this.doc.y, { width: this.breite, lineGap: ZEILENABSTAND });
    this.abstand(4);
    this.markiereInhalt();
    this.schrift();
  }

  /**
   * Absatz im Blocksatz. Mit `marke` (z. B. „(1)“ oder „•“) hängend eingerückt: die Marke steht links, der Text
   * daneben. Lange Absätze laufen über die Seite weiter.
   */
  absatz(
    text: string,
    o: {
      marke?: string;
      einzug?: number;
      fett?: boolean;
      groesse?: number;
      farbe?: string;
      ausrichtung?: "left" | "justify" | "center" | "right";
      abstandDanach?: number;
    } = {},
  ): void {
    const einzug = o.marke !== undefined ? (o.einzug ?? 22) : (o.einzug ?? 0);
    const x = this.links + einzug;
    const breite = this.breite - einzug;
    const optionen = { width: breite, align: o.ausrichtung ?? "justify", lineGap: ZEILENABSTAND } as const;
    this.schrift(o.fett, o.groesse, o.farbe);
    const zeile = this.zeilenhoehe();
    const hoehe = this.doc.heightOfString(text || " ", optionen);
    this.stelleSicher(Math.min(hoehe, zeile * 2));
    const y = this.doc.y;
    if (o.marke) {
      this.doc.text(o.marke, this.links, y, { width: einzug, lineBreak: false });
    }
    this.doc.text(text || " ", x, y, optionen);
    this.doc.x = this.links;
    this.abstand(o.abstandDanach ?? 5);
    this.markiereInhalt();
    this.schrift();
  }

  /** Höhe, die `absatz` für diesen Text braucht (Fließtextgröße, mit Abstand danach). */
  absatzHoehe(text: string, o: { marke?: boolean; abstandDanach?: number } = {}): number {
    this.schrift();
    const breite = this.breite - (o.marke ? 22 : 0);
    return this.doc.heightOfString(text || " ", { width: breite, align: "justify", lineGap: ZEILENABSTAND }) + (o.abstandDanach ?? 5);
  }

  /** Nutzbare Höhe einer Seite zwischen den Rändern. */
  get seitenhoehe(): number {
    return this.unten - RAND.top;
  }

  /** Aufzählung; `nummeriert` setzt „1.“, „2.“ …, sonst Spiegelstriche. */
  liste(punkte: string[], o: { nummeriert?: boolean; einzug?: number; abstandDanach?: number } = {}): void {
    const basis = o.einzug ?? 22;
    punkte.forEach((p, i) => {
      const marke = o.nummeriert ? `${i + 1}.` : "–";
      this.absatzMitVersatz(p, marke, basis, i === punkte.length - 1 ? (o.abstandDanach ?? 5) : 2);
    });
  }

  private absatzMitVersatz(text: string, marke: string, versatz: number, abstandDanach: number): void {
    const markenBreite = 16;
    const x = this.links + versatz + markenBreite;
    const breite = this.breite - versatz - markenBreite;
    const optionen = { width: breite, align: "justify", lineGap: ZEILENABSTAND } as const;
    this.schrift();
    this.stelleSicher(Math.min(this.doc.heightOfString(text, optionen), this.zeilenhoehe() * 2));
    const y = this.doc.y;
    this.doc.text(marke, this.links + versatz, y, { width: markenBreite, lineBreak: false });
    this.doc.text(text, x, y, optionen);
    this.doc.x = this.links;
    this.abstand(abstandDanach);
    this.markiereInhalt();
  }

  /** Kasten mit Hintergrund und Rand, z. B. für Hinweise. Bleibt auf einer Seite, solange er auf eine passt. */
  hinweisKasten(titel: string | null, absaetze: string[], o: { groesse?: number } = {}): void {
    const polster = 10;
    const breite = this.breite - 2 * polster;
    const groesse = o.groesse ?? GROESSE.text;
    const optionen = { width: breite, align: "left", lineGap: ZEILENABSTAND } as const;
    let hoehe = 2 * polster;
    if (titel) {
      this.schrift(true, groesse);
      hoehe += this.doc.heightOfString(titel, optionen) + 4;
    }
    this.schrift(false, groesse);
    for (const a of absaetze) hoehe += this.doc.heightOfString(a, optionen) + 4;
    const passt = hoehe <= this.unten - RAND.top;
    if (passt) this.stelleSicher(hoehe);
    const y0 = this.doc.y;
    if (passt) {
      this.doc.save().rect(this.links, y0, this.breite, hoehe).fillAndStroke(FARBE.flaeche, FARBE.linie).restore();
    }
    this.doc.y = y0 + polster;
    if (titel) {
      this.schrift(true, groesse);
      this.doc.text(titel, this.links + polster, this.doc.y, optionen);
      this.abstand(4);
    }
    this.schrift(false, groesse);
    for (const a of absaetze) {
      this.doc.text(a, this.links + polster, this.doc.y, optionen);
      this.abstand(4);
    }
    this.doc.y = passt ? y0 + hoehe : this.doc.y + polster;
    this.doc.x = this.links;
    this.abstand(8);
    this.markiereInhalt();
    this.schrift();
  }

  // -------------------------------------------------------------------------
  // Tabelle
  // -------------------------------------------------------------------------

  /** Tabelle mit Zeilenumbruch in den Zellen; Zeilen werden nicht geteilt, der Kopf wiederholt sich je Seite. */
  tabelle(t: TabellenDefinition): void {
    const groesse = t.groesse ?? GROESSE.text - 0.5;
    const polster = t.rahmen === false ? 2.5 : 4;
    const summe = t.spalten.reduce((s, sp) => s + sp.anteil, 0);
    const links = this.links + (t.einzug ?? 0);
    const breiten = t.spalten.map((sp) => (sp.anteil / summe) * (this.breite - (t.einzug ?? 0)));
    const mitKopf = t.kopf ?? t.spalten.some((sp) => sp.titel);
    const rahmen = t.rahmen !== false;

    const hoeheVon = (zellen: string[], fett: (i: number) => boolean) =>
      Math.max(
        ...zellen.map((z, i) => {
          this.schrift(fett(i), groesse);
          return this.doc.heightOfString(z || " ", { width: breiten[i] - 2 * polster, lineGap: 1 });
        }),
      ) +
      2 * polster;

    const zeichneZeile = (zellen: string[], hoehe: number, kopf: boolean) => {
      const y = this.doc.y;
      let x = links;
      zellen.forEach((z, i) => {
        if (rahmen) {
          const r = this.doc.save().lineWidth(0.5).rect(x, y, breiten[i], hoehe);
          if (kopf) r.fillAndStroke(FARBE.flaeche, FARBE.linie);
          else r.stroke(FARBE.linie);
          this.doc.restore();
        }
        this.schrift(kopf || !!t.spalten[i].fett, groesse);
        this.doc.text(z || "", x + polster, y + polster, {
          width: breiten[i] - 2 * polster,
          align: t.spalten[i].ausrichtung ?? "left",
          lineGap: 1,
        });
        x += breiten[i];
      });
      this.doc.y = y + hoehe;
      this.doc.x = this.links;
    };

    const kopfZellen = t.spalten.map((sp) => sp.titel ?? "");
    const kopfHoehe = mitKopf ? hoeheVon(kopfZellen, () => true) : 0;
    const zeichneKopf = () => {
      if (mitKopf) zeichneZeile(kopfZellen, kopfHoehe, true);
    };

    const ersteHoehe = t.zeilen.length > 0 ? hoeheVon(t.zeilen[0], (i) => !!t.spalten[i].fett) : 0;
    this.stelleSicher(kopfHoehe + ersteHoehe);
    zeichneKopf();
    for (const zeile of t.zeilen) {
      const h = hoeheVon(zeile, (i) => !!t.spalten[i].fett);
      if (this.doc.y + h > this.unten) {
        this.neueSeite();
        zeichneKopf();
      }
      zeichneZeile(zeile, h, false);
      this.markiereInhalt();
    }
    this.abstand(7);
    this.markiereInhalt();
    this.schrift();
  }

  // -------------------------------------------------------------------------
  // Bild
  // -------------------------------------------------------------------------

  /** Bild (PNG oder JPEG), proportional auf `breite` bzw. `maxHoehe` verkleinert, optional mit Bildunterschrift. */
  bild(daten: Uint8Array, o: { breite?: number; maxHoehe?: number; beschriftung?: string; mittig?: boolean } = {}): void {
    const bild = (this.doc as unknown as { openImage(src: Buffer): { width: number; height: number } }).openImage(
      Buffer.from(daten),
    );
    const maxBreite = Math.min(o.breite ?? this.breite, this.breite);
    const maxHoehe = Math.min(o.maxHoehe ?? 360, this.unten - RAND.top - 30);
    const faktor = Math.min(maxBreite / bild.width, maxHoehe / bild.height, 1);
    const w = bild.width * faktor;
    const h = bild.height * faktor;
    this.schrift(false, GROESSE.klein);
    const unterschrift = o.beschriftung ? this.doc.heightOfString(o.beschriftung, { width: this.breite }) + 4 : 0;
    this.stelleSicher(h + unterschrift);
    const x = o.mittig ? this.links + (this.breite - w) / 2 : this.links;
    const y = this.doc.y;
    this.doc.image(bild as unknown as Buffer, x, y, { width: w, height: h });
    this.doc.y = y + h + 3;
    if (o.beschriftung) {
      this.schrift(false, GROESSE.klein, FARBE.gedaempft);
      this.doc.text(o.beschriftung, this.links, this.doc.y, { width: this.breite, align: o.mittig ? "center" : "left" });
    }
    this.doc.x = this.links;
    this.abstand(8);
    this.markiereInhalt();
    this.schrift();
  }

  private readonly offeneBilder = new WeakMap<Uint8Array, OffenesBild | null>();

  /**
   * Öffnet ein Bild (PNG oder JPEG) einmal je Datenpuffer; Breite und Höhe wie angezeigt (EXIF-Drehung beachtet).
   * Nicht lesbare Daten (z. B. WebP) ergeben null.
   */
  oeffneBild(daten: Uint8Array): OffenesBild | null {
    if (this.offeneBilder.has(daten)) return this.offeneBilder.get(daten) ?? null;
    let ergebnis: OffenesBild | null = null;
    try {
      const bild = (this.doc as unknown as { openImage(src: Buffer): { width: number; height: number; orientation?: number } }).openImage(
        Buffer.from(daten),
      );
      if (bild.width > 0 && bild.height > 0) {
        const gedreht = (bild.orientation ?? 1) > 4;
        ergebnis = { bild, breite: gedreht ? bild.height : bild.width, hoehe: gedreht ? bild.width : bild.height };
      }
    } catch {
      ergebnis = null;
    }
    this.offeneBilder.set(daten, ergebnis);
    return ergebnis;
  }

  /**
   * Bilder nebeneinander in Zeilen (`spalten` je Zeile), Seitenverhältnis erhalten, mit Beschriftung darunter. Eine
   * Zeile wird nie geteilt. Nicht lesbare Bilder erscheinen als Kasten mit dem Platzhalter-Text.
   */
  bilderReihe(bilder: BildKachel[], o: BilderReiheOptionen = {}): void {
    this.bilderSetzen(bilder, o, true);
  }

  /** Höhe, die `bilderReihe` braucht (um z. B. eine Überschrift mit ihren Bildern zusammenzuhalten). */
  bilderReiheHoehe(bilder: BildKachel[], o: BilderReiheOptionen = {}): number {
    return this.bilderSetzen(bilder, o, false);
  }

  /** Höhe der ersten Zeile einer Bilderreihe (0 ohne Bilder). */
  bilderErsteZeileHoehe(bilder: BildKachel[], o: BilderReiheOptionen = {}): number {
    return this.bilderSetzen(bilder.slice(0, o.spalten ?? 3), o, false);
  }

  private bilderSetzen(bilder: BildKachel[], o: BilderReiheOptionen, zeichnen: boolean): number {
    if (bilder.length === 0) return 0;
    const spalten = Math.max(1, o.spalten ?? 3);
    const luecke = 10;
    const zelle = (this.breite - luecke * (spalten - 1)) / spalten;
    const maxHoehe = Math.min(o.maxHoehe ?? 150, this.seitenhoehe - 40);
    const textOptionen = { width: zelle, align: "left", lineGap: 0.5 } as const;

    const masse = bilder.map((k) => {
      const offen = k.daten ? this.oeffneBild(k.daten) : null;
      if (!offen) return { offen: null, w: zelle, h: PLATZHALTER_HOEHE };
      const f = Math.min(zelle / offen.breite, maxHoehe / offen.hoehe, 1);
      return { offen, w: offen.breite * f, h: offen.hoehe * f };
    });
    const zeilen: number[][] = [];
    for (let i = 0; i < bilder.length; i += spalten) zeilen.push(Array.from({ length: Math.min(spalten, bilder.length - i) }, (_, j) => i + j));

    const beschriftungHoehe = (i: number) => {
      const b = bilder[i].beschriftung;
      if (!b) return 0;
      this.schrift(false, GROESSE.klein);
      return this.doc.heightOfString(b, textOptionen) + 3;
    };
    const zeilenMasse = zeilen.map((z) => {
      const bild = Math.max(...z.map((i) => masse[i].h));
      const text = Math.max(...z.map(beschriftungHoehe));
      return { bild, gesamt: bild + text + 8 };
    });
    const gesamt = zeilenMasse.reduce((s, z) => s + z.gesamt, 0);
    if (!zeichnen) {
      this.schrift();
      return gesamt;
    }

    zeilen.forEach((z, zi) => {
      const { bild: bildHoehe, gesamt: h } = zeilenMasse[zi];
      this.stelleSicher(h);
      const y = this.doc.y;
      z.forEach((i, spalte) => {
        const x = this.links + spalte * (zelle + luecke);
        const m = masse[i];
        const k = bilder[i];
        if (m.offen) {
          this.doc.image(m.offen.bild as Buffer, x, y, { width: m.w, height: m.h });
        } else {
          this.doc.save().lineWidth(0.5).rect(x, y, zelle, PLATZHALTER_HOEHE).fillAndStroke(FARBE.flaeche, FARBE.linie).restore();
          this.schrift(false, GROESSE.klein, FARBE.gedaempft);
          this.doc.text(k.platzhalter ?? "Bild nicht darstellbar", x + 6, y + 6, {
            width: zelle - 12,
            height: PLATZHALTER_HOEHE - 12,
            align: "center",
            lineGap: 0.5,
          });
        }
        if (k.beschriftung) {
          this.schrift(false, GROESSE.klein, FARBE.gedaempft);
          this.doc.text(k.beschriftung, x, y + bildHoehe + 3, textOptionen);
        }
      });
      this.doc.y = y + h;
      this.doc.x = this.links;
      this.markiereInhalt();
    });
    this.schrift();
    return gesamt;
  }

  // -------------------------------------------------------------------------
  // Unterschriften
  // -------------------------------------------------------------------------

  /**
   * Unterschriftsfelder in `spalten` Spalten: freie Fläche, Linie, darunter Rolle und Name. Eine Zeile wird nie
   * geteilt; der ganze Block bleibt zusammen, solange er auf eine Seite passt.
   */
  unterschriften(felder: UnterschriftsFeld[], o: { spalten?: number; hoehe?: number } = {}): void {
    this.unterschriftenSetzen(felder, o, true);
  }

  /** Höhe, die `unterschriften` mit denselben Angaben braucht (um vorangehenden Text mitzunehmen). */
  unterschriftenHoehe(felder: UnterschriftsFeld[], o: { spalten?: number; hoehe?: number } = {}): number {
    return this.unterschriftenSetzen(felder, o, false);
  }

  private unterschriftenSetzen(felder: UnterschriftsFeld[], o: { spalten?: number; hoehe?: number }, zeichnen: boolean): number {
    const spalten = o.spalten ?? 2;
    const frei = o.hoehe ?? 38;
    const luecke = 24;
    const feldBreite = (this.breite - luecke * (spalten - 1)) / spalten;
    const zeilen: UnterschriftsFeld[][] = [];
    for (let i = 0; i < felder.length; i += spalten) zeilen.push(felder.slice(i, i + spalten));

    const zeilenHoehe = (zeile: UnterschriftsFeld[]) =>
      frei +
      6 +
      Math.max(
        ...zeile.map((f) => {
          this.schrift(true, GROESSE.klein);
          let h = this.doc.heightOfString(f.beschriftung, { width: feldBreite });
          if (f.name) {
            this.schrift(false, GROESSE.klein);
            h += this.doc.heightOfString(f.name, { width: feldBreite });
          }
          return h;
        }),
      ) +
      14;

    const gesamt = zeilen.reduce((s, z) => s + zeilenHoehe(z), 0);
    if (!zeichnen) {
      this.schrift();
      return gesamt;
    }
    if (gesamt <= this.unten - RAND.top) this.stelleSicher(gesamt);
    for (const zeile of zeilen) {
      const h = zeilenHoehe(zeile);
      this.stelleSicher(h);
      const y = this.doc.y;
      zeile.forEach((f, i) => {
        const x = this.links + i * (feldBreite + luecke);
        if (f.vorbelegt) {
          this.schrift(false, GROESSE.text);
          this.doc.text(f.vorbelegt, x, y + frei - this.zeilenhoehe(), { width: feldBreite, lineBreak: false });
        }
        if (f.bild) {
          const offen = this.oeffneBild(f.bild);
          if (!offen) throw new Error(`Das Bild der Unterschrift „${f.beschriftung}“ ließ sich nicht lesen.`);
          const faktor = Math.min(feldBreite / offen.breite, (frei - 4) / offen.hoehe, 1);
          const h = offen.hoehe * faktor;
          this.doc.image(offen.bild as Buffer, x, y + frei - 2 - h, { width: offen.breite * faktor, height: h });
        }
        this.doc.save().lineWidth(0.6).moveTo(x, y + frei).lineTo(x + feldBreite, y + frei).stroke(FARBE.text).restore();
        this.schrift(true, GROESSE.klein);
        this.doc.text(f.beschriftung, x, y + frei + 4, { width: feldBreite });
        if (f.name) {
          this.schrift(false, GROESSE.klein, FARBE.gedaempft);
          this.doc.text(f.name, x, this.doc.y, { width: feldBreite });
        }
      });
      this.doc.y = y + h;
      this.doc.x = this.links;
      this.markiereInhalt();
    }
    this.schrift();
    return gesamt;
  }

  /** Höhe einer Textzeile in Fließtextgröße (für Abschätzungen, z. B. „n Zeilen zusammenhalten“). */
  get textzeile(): number {
    this.schrift();
    return this.zeilenhoehe();
  }

  // -------------------------------------------------------------------------
  // Abschluss
  // -------------------------------------------------------------------------

  /** Schreibt Kopf- und Fußzeilen auf alle Seiten und liefert das fertige PDF. */
  async alsBuffer(): Promise<Buffer> {
    const teile: Buffer[] = [];
    const fertig = new Promise<Buffer>((ok, fehler) => {
      this.doc.on("data", (t: Buffer) => teile.push(t));
      this.doc.on("end", () => ok(Buffer.concat(teile)));
      this.doc.on("error", fehler);
    });
    this.zeichneRahmen();
    this.doc.end();
    return fertig;
  }

  private zeichneRahmen(): void {
    const { start, count } = this.doc.bufferedPageRange();
    const gesamt = this.rahmen.filter((r) => r.nummeriert).length;
    let nummer = 0;
    for (let i = start; i < start + count; i++) {
      this.doc.switchToPage(i);
      const r = this.rahmen[i - start] ?? this.aktuellerRahmen;
      const seite = this.doc.page;
      const raender = seite.margins;
      // Ohne Ränder schreibt pdfkit auch in den Randbereich, ohne eine neue Seite zu beginnen.
      seite.margins = { top: 0, bottom: 0, left: 0, right: 0 };
      const breite = seite.width - RAND.left - RAND.right;

      this.schrift(false, GROESSE.klein, FARBE.gedaempft);
      this.einzeilig(r.kopfzeile, RAND.left, 40, breite, "left");
      this.doc.save().lineWidth(0.4).moveTo(RAND.left, 54).lineTo(RAND.left + breite, 54).stroke(FARBE.linie).restore();

      const yFuss = seite.height - RAND.bottom + 26;
      this.doc.save().lineWidth(0.4).moveTo(RAND.left, yFuss - 7).lineTo(RAND.left + breite, yFuss - 7).stroke(FARBE.linie).restore();
      this.schrift(false, GROESSE.klein, FARBE.gedaempft);
      if (r.fusszeile) this.einzeilig(r.fusszeile, RAND.left, yFuss, breite * 0.7, "left");
      if (r.nummeriert) {
        nummer++;
        this.einzeilig(`Seite ${nummer} von ${gesamt}`, RAND.left, yFuss, breite, "right");
      }
      seite.margins = raender;
    }
  }

  /** Eine Zeile ohne Umbruch; zu lange Texte werden mit „…“ gekürzt. */
  private einzeilig(text: string, x: number, y: number, breite: number, ausrichtung: "left" | "right"): void {
    let t = text;
    while (t.length > 1 && this.doc.widthOfString(t) > breite) t = `${t.slice(0, -2)}…`;
    const w = this.doc.widthOfString(t);
    this.doc.text(t, ausrichtung === "right" ? x + breite - w : x, y, { lineBreak: false });
  }
}
