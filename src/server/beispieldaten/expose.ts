// Beispieldaten, Teil Exposé (Paket „Exposé“): die leere „Whg. 2“ in der Musterstraße 5 mit Fotos, Grundriss,
// Angaben und Energieausweis, dazu Fotos und Energieausweis am „Haus am Waldrand“. Die Bilder entstehen hier per Code
// (schlichte Platzhalter: Farbflächen wie Wand, Boden, Fenster; ein Grundriss aus Linien) – keine fremden Fotos.
// Eigenes Kennzeichen (Exposé-Angaben der Whg. 2), damit ältere Beispieldaten diesen Teil nachträglich bekommen.

import { crc32, deflateSync } from "node:zlib";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeEnergieausweisAn } from "@/server/dienste/energieausweise";
import { fuegeExposeDateiHinzu, speichereExpose } from "@/server/dienste/expose";
import { beginneNeuvermietung } from "@/server/dienste/neuvermietungen";

type Rgb = [number, number, number];

/** Kleines Zeichenblatt (RGB) mit Rechtecken, als PNG ausgegeben. */
class Blatt {
  readonly daten: Buffer;
  constructor(
    readonly breite: number,
    readonly hoehe: number,
    grund: Rgb,
  ) {
    this.daten = Buffer.alloc(breite * hoehe * 3);
    this.rechteck(0, 0, breite, hoehe, grund);
  }

  rechteck(x: number, y: number, w: number, h: number, f: Rgb, verlauf = 0): void {
    for (let j = Math.max(0, y); j < Math.min(this.hoehe, y + h); j++) {
      const t = verlauf ? 1 - (verlauf * (j - y)) / h : 1;
      for (let i = Math.max(0, x); i < Math.min(this.breite, x + w); i++) {
        const o = (j * this.breite + i) * 3;
        this.daten[o] = Math.round(f[0] * t);
        this.daten[o + 1] = Math.round(f[1] * t);
        this.daten[o + 2] = Math.round(f[2] * t);
      }
    }
  }

  png(): Uint8Array {
    const abschnitt = (typ: string, inhalt: Buffer) => {
      const laenge = Buffer.alloc(4);
      laenge.writeUInt32BE(inhalt.length);
      const t = Buffer.concat([Buffer.from(typ, "ascii"), inhalt]);
      const pruef = Buffer.alloc(4);
      pruef.writeUInt32BE(crc32(t) >>> 0);
      return Buffer.concat([laenge, t, pruef]);
    };
    const kopf = Buffer.alloc(13);
    kopf.writeUInt32BE(this.breite, 0);
    kopf.writeUInt32BE(this.hoehe, 4);
    kopf[8] = 8;
    kopf[9] = 2;
    const zeilen: Buffer[] = [];
    for (let j = 0; j < this.hoehe; j++) {
      zeilen.push(Buffer.from([0]), this.daten.subarray(j * this.breite * 3, (j + 1) * this.breite * 3));
    }
    return new Uint8Array(
      Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        abschnitt("IHDR", kopf),
        abschnitt("IDAT", deflateSync(Buffer.concat(zeilen))),
        abschnitt("IEND", Buffer.alloc(0)),
      ]),
    );
  }
}

/** Platzhalter „Raum“: Wand, Boden, Fenster mit Himmel; Farben je Raum. */
export function raumBild(wand: Rgb, boden: Rgb, breite = 960, hoehe = 720, hochkant = false): Uint8Array {
  const b = new Blatt(hochkant ? hoehe : breite, hochkant ? breite : hoehe, wand);
  const W = b.breite;
  const H = b.hoehe;
  b.rechteck(0, Math.round(H * 0.7), W, H, boden, 0.25);
  b.rechteck(Math.round(W * 0.3), Math.round(H * 0.15), Math.round(W * 0.4), Math.round(H * 0.38), [235, 235, 230]);
  b.rechteck(Math.round(W * 0.32), Math.round(H * 0.18), Math.round(W * 0.36), Math.round(H * 0.32), [150, 195, 235], 0.3);
  b.rechteck(Math.round(W * 0.495), Math.round(H * 0.18), Math.round(W * 0.01), Math.round(H * 0.32), [235, 235, 230]);
  return b.png();
}

/** Platzhalter-Grundriss: weiße Fläche, Außen- und Innenwände als Linien, Türöffnungen als Lücken. */
export function grundrissBild(): Uint8Array {
  const b = new Blatt(1200, 800, [255, 255, 255]);
  const wand: Rgb = [30, 30, 30];
  const linie = (x: number, y: number, w: number, h: number) => b.rechteck(x, y, w, h, wand);
  linie(80, 80, 1040, 10);
  linie(80, 710, 1040, 10);
  linie(80, 80, 10, 640);
  linie(1110, 80, 10, 640);
  linie(520, 80, 6, 260); // Wohnen | Schlafen
  linie(520, 420, 6, 300);
  linie(80, 400, 300, 6); // Küche
  linie(460, 400, 60, 6);
  linie(800, 400, 320, 6); // Bad
  linie(800, 400, 6, 200);
  linie(800, 660, 6, 60);
  b.rechteck(200, 90, 160, 6, [120, 170, 220]); // Fenster
  b.rechteck(700, 90, 200, 6, [120, 170, 220]);
  b.rechteck(200, 710, 160, 6, [120, 170, 220]);
  return b.png();
}

const RAEUME: { titel: string; wand: Rgb; boden: Rgb; hochkant?: boolean }[] = [
  { titel: "Wohnzimmer mit Blick auf den Hof", wand: [236, 228, 214], boden: [170, 130, 90] },
  { titel: "Küche", wand: [224, 232, 226], boden: [140, 140, 140] },
  { titel: "Schlafzimmer", wand: [226, 226, 240], boden: [176, 140, 100] },
  { titel: "Bad mit Fenster", wand: [240, 240, 240], boden: [110, 120, 130], hochkant: true },
  { titel: "Flur", wand: [238, 232, 220], boden: [160, 120, 85] },
  { titel: "Kinderzimmer", wand: [242, 228, 200], boden: [176, 140, 100] },
  { titel: "Balkon", wand: [200, 210, 220], boden: [150, 150, 145] },
];

const BESCHREIBUNG = [
  "Die gut geschnittene Dreizimmerwohnung liegt im ersten Obergeschoss eines gepflegten Altbaus mit Stuck im Treppenhaus. Alle Zimmer gehen vom Flur ab; Wohn- und Schlafzimmer liegen zum ruhigen Hof.",
  "Die Wohnung wurde vor dem Einzug renoviert: Wände frisch gestrichen, Dielen abgeschliffen und geölt, neue Innentüren. Das Bad hat ein Fenster, eine Badewanne mit Duschabtrennung und ist bis 1,20 m gefliest.",
  "Zur Wohnung gehören ein Kellerabteil und die Mitbenutzung des Fahrradraums. Haustiere nach Absprache.",
].join("\n\n");

/** Einheit, deren Exposé-Angaben zeigen, dass dieser Teil schon angelegt ist. */
async function kennEinheit() {
  return db.wohnung.findFirst({ where: { bezeichnung: "Whg. 2", wohnobjekt: { name: "Musterstraße 5" } }, select: { id: true, wohnobjektId: true } });
}

export async function legeExposeAn(a: Akteur): Promise<void> {
  const w = await kennEinheit();
  if (!w || (await db.expose.findUnique({ where: { wohnungId: w.id }, select: { id: true } }))) return;

  for (const [i, r] of RAEUME.entries()) {
    await fuegeExposeDateiHinzu(a, w.id, "FOTO", { name: `raum-${i + 1}.png`, inhalt: raumBild(r.wand, r.boden, 960, 720, r.hochkant) }, r.titel);
  }
  const gr = await fuegeExposeDateiHinzu(a, w.id, "GRUNDRISS", { name: "grundriss-whg-2.png", inhalt: grundrissBild() }, "Grundriss Whg. 2");
  await beginneNeuvermietung(a, w.id, { kaltmiete: "690", kalteNebenkosten: "130", heizkosten: "80", kaution: "2.070", freiAb: `${new Date().getFullYear() + 1}-02-01`, tiere: "ABSPRACHE" });
  await speichereExpose(a, w.id, 0, {
    ueberschrift: "Helle 3-Zimmer-Altbauwohnung mit Balkon in Leipzig",
    beschreibung: BESCHREIBUNG,
    ausstattungText: "Dielenböden, Einbauküche mit Geschirrspüler (2023), Gas-Etagenheizung, Kabelanschluss und Glasfaser im Haus.",
    lageText:
      "Ruhige Seitenstraße im Waldstraßenviertel. Straßenbahn in 3 Minuten, Hauptbahnhof in 15 Minuten. Bäcker, Supermarkt und Grundschule in der Nähe, der Park ist zu Fuß erreichbar.",
    merkmale: ["BALKON", "EINBAUKUECHE", "KELLER", "BADEWANNE"],
    freieMerkmale: "Fahrradraum\nStuck im Treppenhaus",
    rundgangUrl: "https://rundgang.example.com/musterstrasse-5-whg-2",
    grundrissId: gr.id,
  });
  await legeEnergieausweisAn(a, {
    wohnobjektId: w.wohnobjektId,
    art: "VERBRAUCH",
    kennwert: "168,4",
    energietraeger: "Gas",
    baujahr: "1912",
    effizienzklasse: "F",
    gueltigBis: "2031-03-31",
  });

  // Haus am Waldrand: ein paar Fotos und der Ausweis am Haus (das Haus ist das Gebäude).
  const haus = await db.wohnung.findFirst({ where: { art: "HAUS", wohnobjekt: { name: "Haus am Waldrand" } }, select: { id: true } });
  if (haus) {
    const hausBilder: [string, Rgb, Rgb][] = [
      ["Ansicht vom Garten", [205, 225, 240], [90, 150, 80]],
      ["Wohnzimmer mit Kamin", [236, 228, 214], [150, 110, 75]],
      ["Küche", [228, 232, 226], [140, 140, 140]],
    ];
    for (const [i, [titel, wand, boden]] of hausBilder.entries()) {
      await fuegeExposeDateiHinzu(a, haus.id, "FOTO", { name: `haus-${i + 1}.png`, inhalt: raumBild(wand, boden) }, titel);
    }
    await speichereExpose(a, haus.id, 0, {
      beschreibung: "Freistehendes Einfamilienhaus am Waldrand mit großem Garten, Garage und ausgebautem Dachgeschoss.",
      merkmale: ["GARTEN", "GARAGE", "KELLER", "TERRASSE"],
    });
    await legeEnergieausweisAn(a, {
      wohnungId: haus.id,
      art: "BEDARF",
      kennwert: "142",
      energietraeger: "Öl",
      baujahr: "1978",
      effizienzklasse: "E",
      gueltigBis: "2029-09-30",
    });
  }
}
