// Seitensatz für PDFs mit pdfkit: wiederverwendbare Bausteine (Seitenrahmen A4, Kopf- und Fußzeile mit
// „Seite x von y“, Titel, Überschriften, Absätze mit Randmarke, Listen, Tabellen, Hinweiskasten, Bilder,
// Bilderreihen, Unterschriftsfelder mit oder ohne gezeichnete Unterschrift). Genutzt von allen PDFs (Schreiben, Mietvertrag, Übergabeprotokoll, Exposé, Bank, Belege).
//
// Regeln: Eine Überschrift steht nie allein am Seitenende (Platz für die Überschrift und die ersten Zeilen danach
// wird vorher geprüft); ein Absatz beginnt nur, wenn mindestens zwei Zeilen passen; Tabellenzeilen und
// Unterschriftszeilen werden nicht geteilt, der Tabellenkopf wiederholt sich auf jeder Seite und steht nie ohne die
// erste Zeile darunter; ein Block aus mehreren Teilen (z. B. letzter Absatz, Gruß und Namen) bleibt mit
// `zusammenhalten` auf einer Seite, solange er auf eine passt.
// Texte werden als Text gesetzt (kein Markup) – Eingaben von Nutzern erscheinen so, wie sie eingegeben wurden.

import PDFDocument from "pdfkit";
import { waehleZeile } from "@/lib/schreiben/brief";
import { SCHRIFT_FETT, SCHRIFT_NORMAL, schriftDaten } from "./schrift";

type Doc = PDFKit.PDFDocument;

// Maße, Farben und Typen stehen in satz-typen.ts; Tabelle, Bilder und Unterschriften in satz-tabelle.ts,
// satz-bilder.ts und satz-unterschriften.ts (Paket „pflege3“: geteilt). Einstieg bleibt diese Datei.
export * from "./satz-typen";
import {
  FARBE,
  GROESSE,
  type AbsatzOptionen,
  type BlockTeil,
  RAND,
  RAND_UNTEN_OHNE_FUSSZEILE,
  ZEILENABSTAND,
  type BilderReiheOptionen,
  type BildKachel,
  type OffenesBild,
  type SatzOptionen,
  type SeitenRahmen,
  type TabellenDefinition,
  type UnterschriftsFeld,
} from "./satz-typen";
import { setzeBild, setzeBilder } from "./satz-bilder";
import { blockHoehe, setzeBlock } from "./satz-block";
import { zeichneTabelle } from "./satz-tabelle";
import { setzeUnterschriften } from "./satz-unterschriften";

export class PdfSatz {
  readonly doc: Doc;
  private readonly rahmen: SeitenRahmen[] = [];
  private aktuellerRahmen: SeitenRahmen;
  private seiteHatInhalt = false;

  constructor(o: SatzOptionen) {
    this.aktuellerRahmen = { kopfzeile: o.kopfzeile, fusszeile: o.fusszeile, nummeriert: o.nummeriert ?? true, seiteOben: o.seiteOben, wasserzeichen: o.wasserzeichen };
    this.doc = new PDFDocument({
      size: "A4",
      // Ohne Fußzeile (Schreiben an Mieter) reicht ein schmaler unterer Rand.
      margins: { ...RAND, ...(o.seiteOben ? { bottom: RAND_UNTEN_OHNE_FUSSZEILE } : {}) },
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
    return this.doc.page.height - this.doc.page.margins.bottom;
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
  beginneAbschnitt(r: SeitenRahmen): void {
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

  /** Höhe einer Zeile in der aktuellen Schrift (auch für die Bausteine in satz-*.ts). */
  zeilenhoehe(): number {
    return this.doc.currentLineHeight(true) + ZEILENABSTAND;
  }

  /** Die aktuelle Seite hat Inhalt (auch für die Bausteine in satz-*.ts). */
  markiereInhalt(): void {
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
    const vorher = this.seiteHatInhalt ? (ebene === 1 ? 9 : 6) : 0;
    this.stelleSicher(this.ueberschriftHoehe(text, { ebene }) + folge);
    this.schrift(true, groesse);
    if (this.seiteHatInhalt) this.abstand(vorher);
    this.doc.text(text, this.links, this.doc.y, { width: this.breite, lineGap: ZEILENABSTAND });
    this.abstand(4);
    this.markiereInhalt();
    this.schrift();
  }

  /** Höhe, die `ueberschrift` ohne Folgezeilen braucht (mit dem Abstand davor, wenn die Seite schon Inhalt hat). */
  ueberschriftHoehe(text: string, o: { ebene?: 1 | 2 } = {}): number {
    const ebene = o.ebene ?? 1;
    this.schrift(true, ebene === 1 ? GROESSE.ueberschrift1 : GROESSE.ueberschrift2);
    const vorher = this.seiteHatInhalt ? (ebene === 1 ? 9 : 6) : 0;
    const hoehe = vorher + this.doc.heightOfString(text, { width: this.breite, lineGap: ZEILENABSTAND }) + 4;
    this.schrift();
    return hoehe;
  }

  /**
   * Absatz im Blocksatz. Mit `marke` (z. B. „(1)“ oder „•“) hängend eingerückt: die Marke steht links, der Text
   * daneben. Lange Absätze laufen über die Seite weiter.
   */
  absatz(text: string, o: AbsatzOptionen = {}): void {
    const { einzug, optionen, hoehe } = this.absatzMass(text, o);
    const x = this.links + einzug;
    const zeile = this.zeilenhoehe();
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

  /**
   * Höhe, die `absatz` mit denselben Angaben braucht (mit Abstand danach). `marke: true` steht für „irgendeine
   * Randmarke“ (nur der Einzug zählt).
   */
  absatzHoehe(text: string, o: Omit<AbsatzOptionen, "marke"> & { marke?: string | boolean } = {}): number {
    const marke = o.marke === true ? "" : o.marke === false ? undefined : o.marke;
    const { hoehe } = this.absatzMass(text, { ...o, marke });
    this.schrift();
    return hoehe + (o.abstandDanach ?? 5);
  }

  /**
   * Genau eine Zeile: die erste Fassung, die in die Breite passt, sonst die letzte mit „…“ gekürzt (`waehleZeile`), z. B. die
   * Absenderzeile eines Schreibens. Bricht nie um.
   */
  eineZeile(fassungen: readonly string[], o: Pick<AbsatzOptionen, "groesse" | "farbe" | "abstandDanach"> = {}): void {
    this.schrift(false, o.groesse, o.farbe);
    const text = waehleZeile(fassungen, (t) => this.doc.widthOfString(t) <= this.breite);
    const hoehe = this.zeilenhoehe();
    this.stelleSicher(hoehe);
    const y = this.doc.y;
    this.doc.text(text, this.links, y, { lineBreak: false });
    this.doc.x = this.links;
    this.doc.y = y + hoehe;
    this.abstand(o.abstandDanach ?? 5);
    this.markiereInhalt();
    this.schrift();
  }

  /** Einzug, Satzangaben und Höhe eines Absatzes; setzt die Schrift des Absatzes. */
  private absatzMass(text: string, o: AbsatzOptionen) {
    const einzug = o.marke !== undefined ? (o.einzug ?? 22) : (o.einzug ?? 0);
    const optionen = { width: this.breite - einzug, align: o.ausrichtung ?? "justify", lineGap: ZEILENABSTAND } as const;
    this.schrift(o.fett, o.groesse, o.farbe);
    return { einzug, optionen, hoehe: this.doc.heightOfString(text || " ", optionen) };
  }

  /**
   * Setzt die Teile als Block, der zusammenbleibt: Passt er nicht mehr ganz auf die Restseite, beginnt er auf der
   * nächsten. Ist er höher als eine Seite, wird er wie sonst umbrochen. Für Schlussblöcke wie „letzter Absatz, Gruß,
   * Namen“ in allen Schreiben.
   */
  zusammenhalten(teile: readonly BlockTeil[]): void {
    setzeBlock(this, teile);
  }

  /** Höhe, die `zusammenhalten` für diese Teile braucht. */
  blockHoehe(teile: readonly BlockTeil[]): number {
    return blockHoehe(this, teile);
  }

  /** Nutzbare Höhe einer Seite zwischen den Rändern. */
  get seitenhoehe(): number {
    return this.unten - RAND.top;
  }

  /** Aufzählung; `nummeriert` setzt „1.“, „2.“ …, sonst Spiegelstriche. */
  liste(punkte: string[], o: { nummeriert?: boolean; einzug?: number; abstandDanach?: number; groesse?: number; ausrichtung?: "left" | "justify" } = {}): void {
    const basis = o.einzug ?? 22;
    punkte.forEach((p, i) => {
      const marke = o.nummeriert ? `${i + 1}.` : "–";
      this.absatzMitVersatz(p, marke, basis, i === punkte.length - 1 ? (o.abstandDanach ?? 5) : 2, o);
    });
  }

  private absatzMitVersatz(text: string, marke: string, versatz: number, abstandDanach: number, o: { groesse?: number; ausrichtung?: "left" | "justify" }): void {
    const markenBreite = 16;
    const x = this.links + versatz + markenBreite;
    const breite = this.breite - versatz - markenBreite;
    const optionen = { width: breite, align: o.ausrichtung ?? "justify", lineGap: ZEILENABSTAND } as const;
    this.schrift(false, o.groesse);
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
    zeichneTabelle(this, t);
  }

  // -------------------------------------------------------------------------
  // Bild
  // -------------------------------------------------------------------------

  /** Bild (PNG oder JPEG), proportional auf `breite` bzw. `maxHoehe` verkleinert, optional mit Bildunterschrift. */
  bild(daten: Uint8Array, o: { breite?: number; maxHoehe?: number; beschriftung?: string; mittig?: boolean } = {}): void {
    setzeBild(this, daten, o);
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
    return setzeBilder(this, bilder, o, zeichnen);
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
    return setzeUnterschriften(this, felder, o, zeichnen);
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
      if (r.wasserzeichen) this.zeichneWasserzeichen(r.wasserzeichen, seite.width, seite.height);

      this.schrift(false, GROESSE.klein, FARBE.gedaempft);
      const nummerText = r.nummeriert ? `Seite ${++nummer} von ${gesamt}` : "";
      const nummerBreite = r.seiteOben ? this.doc.widthOfString(nummerText) + 12 : 0;
      this.einzeilig(r.kopfzeile, RAND.left, 40, breite - nummerBreite, "left");
      if (r.seiteOben) this.einzeilig(nummerText, RAND.left, 40, breite, "right");
      this.doc.save().lineWidth(0.4).moveTo(RAND.left, 54).lineTo(RAND.left + breite, 54).stroke(FARBE.linie).restore();

      if (r.seiteOben) {
        seite.margins = raender;
        continue;
      }
      const yFuss = seite.height - RAND.bottom + 26;
      this.doc.save().lineWidth(0.4).moveTo(RAND.left, yFuss - 7).lineTo(RAND.left + breite, yFuss - 7).stroke(FARBE.linie).restore();
      this.schrift(false, GROESSE.klein, FARBE.gedaempft);
      if (r.fusszeile) this.einzeilig(r.fusszeile, RAND.left, yFuss, breite * 0.7, "left");
      if (nummerText) this.einzeilig(nummerText, RAND.left, yFuss, breite, "right");
      seite.margins = raender;
    }
  }

  private zeichneWasserzeichen(text: string, breite: number, hoehe: number): void {
    this.doc.save();
    this.schrift(true, 96, FARBE.gedaempft).fillOpacity(0.12);
    this.doc.rotate(-52, { origin: [breite / 2, hoehe / 2] });
    this.doc.text(text, breite / 2 - this.doc.widthOfString(text) / 2, hoehe / 2 - 58, { lineBreak: false });
    this.doc.restore();
    this.doc.fillOpacity(1);
  }

  /** Eine Zeile ohne Umbruch; zu lange Texte werden mit „…“ gekürzt. */
  private einzeilig(text: string, x: number, y: number, breite: number, ausrichtung: "left" | "right"): void {
    let t = text;
    while (t.length > 1 && this.doc.widthOfString(t) > breite) t = `${t.slice(0, -2)}…`;
    const w = this.doc.widthOfString(t);
    this.doc.text(t, ausrichtung === "right" ? x + breite - w : x, y, { lineBreak: false });
  }
}
