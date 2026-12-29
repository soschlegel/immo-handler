// Satz der Funktionsdoku (pdfkit): Bausteine Titel, Absatz, Punkte, Bild und Bilderreihe. Ein Block (Abschnitt)
// wird vorher gemessen und beginnt auf einer neuen Seite, wenn er nicht mehr passt – so reißt kein Abschnitt. Ist er höher als eine Seite,
// läuft er über mehrere; gebrochen wird dann nur zwischen Absätzen, Punkten und Bildern, nie mitten darin.
import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const FARBE = { text: "#1f2937", grau: "#6b7280", akzent: "#0f766e", linie: "#d1d5db" };
const RAND = 56;
const ZEILE = { lineGap: 2.5 };

function masse(datei) {
  const b = fs.readFileSync(datei);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** @param {{ ziel: string, bilder: string, titel: string }} o */
export function neuesDokument({ ziel, bilder, titel }) {
  const doc = new PDFDocument({ size: "A4", margin: RAND, info: { Title: titel, Author: "Immobilienverwaltung" } });
  const fertig = new Promise((ok, fehler) => {
    const strom = fs.createWriteStream(ziel);
    strom.on("finish", ok);
    strom.on("error", fehler);
    doc.pipe(strom);
  });
  const BREITE = doc.page.width - 2 * RAND;
  const UNTEN = doc.page.height - RAND;
  let messen = false;
  let gemessen = 0;
  let laeuftUm = false;
  /** Nur in Abschnitten über mehrere Seiten: neue Seite, wenn der nächste Baustein nicht mehr ganz passt. */
  const platz = (hoehe) => {
    if (laeuftUm && doc.y + hoehe > UNTEN && doc.y > RAND + 1) doc.addPage();
  };

  const datei = (name) => {
    const d = path.join(bilder, `${name}.png`);
    if (!fs.existsSync(d)) throw new Error(`Bild fehlt: ${d}`);
    return d;
  };
  const hoeheBild = (name, breite, maxHoehe) => {
    const { w, h } = masse(datei(name));
    return Math.min((h / w) * breite, maxHoehe);
  };
  /** Zeichnet ein Bild oben angeschnitten auf `hoehe` mit dünnem Rahmen an (x, y). */
  const zeichne = (name, x, y, breite, hoehe) => {
    doc.save().roundedRect(x, y, breite, hoehe, 4).clip().image(datei(name), x, y, { width: breite }).restore();
    doc.roundedRect(x, y, breite, hoehe, 4).lineWidth(0.6).stroke(FARBE.linie);
  };

  const s = {
    doc,
    RAND,
    BREITE,
    FARBE,
    /** Bild in voller Breite (oder `breite` ab `x`), oben angeschnitten auf höchstens maxHoehe Punkte. */
    bild(name, maxHoehe, breite = BREITE, x = RAND) {
      const hoehe = hoeheBild(name, breite, maxHoehe);
      if (messen) return void (gemessen += hoehe + 14);
      platz(hoehe);
      const y = doc.y;
      zeichne(name, x, y, breite, hoehe);
      doc.y = y + hoehe + 14;
      doc.x = RAND;
    },
    /** Bilder nebeneinander: [{ name, anteil }], Höhe je Bild höchstens maxHoehe; darunter je eine Bildunterschrift. */
    bilderReihe(liste, maxHoehe, abstand = 16) {
      const summe = liste.reduce((n, b) => n + b.anteil, 0);
      const frei = BREITE - abstand * (liste.length - 1);
      const teile = liste.map((b) => ({ ...b, breite: (frei * b.anteil) / summe }));
      const hoehe = Math.max(...teile.map((b) => hoeheBild(b.name, b.breite, maxHoehe)));
      doc.font("Helvetica").fontSize(9);
      const unter = Math.max(...teile.map((b) => (b.text ? doc.heightOfString(b.text, { width: b.breite }) : 0)));
      if (messen) return void (gemessen += hoehe + unter + 20);
      platz(hoehe + unter + 5);
      const y = doc.y;
      let x = RAND;
      for (const b of teile) {
        zeichne(b.name, x, y, b.breite, hoeheBild(b.name, b.breite, maxHoehe));
        if (b.text) doc.fillColor(FARBE.grau).text(b.text, x, y + hoehe + 5, { width: b.breite });
        x += b.breite + abstand;
      }
      doc.y = y + hoehe + unter + 20;
      doc.x = RAND;
    },
    /** Text links (fn bekommt die Textbreite), Bild rechts daneben; Höhe = die größere von beiden. */
    seitlich(fn, name, bildBreite, maxHoehe, abstand = 24) {
      const textBreite = BREITE - bildBreite - abstand;
      const bildHoehe = hoeheBild(name, bildBreite, maxHoehe) + 14;
      if (messen) {
        const vorher = gemessen;
        fn(textBreite);
        gemessen = vorher + Math.max(gemessen - vorher, bildHoehe) + 10;
        return;
      }
      platz(bildHoehe);
      const y0 = doc.y;
      fn(textBreite);
      const yText = doc.y;
      zeichne(name, RAND + textBreite + abstand, y0, bildBreite, bildHoehe - 14);
      doc.y = Math.max(y0 + bildHoehe, yText) + 10;
      doc.x = RAND;
    },
    titel(text) {
      if (messen) return void (gemessen += 15 * 0.6 * 1.15 + 15 * 1.15 + 15 * 0.35 * 1.15);
      platz(110); // Überschrift nie allein am Seitenende
      doc.moveDown(0.6);
      doc.font("Helvetica-Bold").fontSize(15).fillColor(FARBE.akzent).text(text, RAND, doc.y);
      doc.moveDown(0.35);
    },
    absatz(text, breite = BREITE) {
      doc.font("Helvetica").fontSize(10.5);
      if (messen) return void (gemessen += doc.heightOfString(text, { width: breite, ...ZEILE }) + 10.5 * 0.5 * 1.15);
      platz(doc.heightOfString(text, { width: breite, ...ZEILE }));
      doc.fillColor(FARBE.text).text(text, RAND, doc.y, { width: breite, ...ZEILE });
      doc.moveDown(0.5);
    },
    punkte(liste, breite = BREITE) {
      doc.font("Helvetica").fontSize(10.5);
      if (messen) {
        for (const p of liste) gemessen += doc.heightOfString(p, { width: breite - 14, ...ZEILE }) + 10.5 * 0.25 * 1.15;
        gemessen += 10.5 * 0.4 * 1.15;
        return;
      }
      for (const p of liste) {
        platz(doc.heightOfString(p, { width: breite - 14, ...ZEILE }));
        const y = doc.y;
        doc.circle(RAND + 4, y + 5.5, 1.6).fill(FARBE.akzent);
        doc.fillColor(FARBE.text).text(p, RAND + 14, y, { width: breite - 14, ...ZEILE });
        doc.moveDown(0.25);
      }
      doc.moveDown(0.4);
      doc.x = RAND;
    },
    unterschrift(text) {
      doc.font("Helvetica").fontSize(9);
      if (messen) return void (gemessen += doc.heightOfString(text, { width: BREITE }) + 4);
      platz(doc.heightOfString(text, { width: BREITE }));
      doc.fillColor(FARBE.grau).text(text, RAND, doc.y, { width: BREITE });
      doc.moveDown(0.3);
    },
    /** Ein Abschnitt bleibt zusammen: passt er nicht mehr auf die Seite, beginnt er auf einer neuen (höher als eine Seite: er läuft um). */
    block(fn) {
      messen = true;
      gemessen = 0;
      fn();
      messen = false;
      if (doc.y + gemessen > UNTEN && doc.y > RAND + 1) doc.addPage();
      laeuftUm = gemessen > UNTEN - RAND;
      fn();
      laeuftUm = false;
    },
    ende() {
      doc.end();
      return fertig;
    },
  };
  return s;
}
