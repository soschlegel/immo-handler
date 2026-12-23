// Aufteilung der Objektseite (Paket „breitbild2“, Entscheidung des Eigentümers): Steht rechts viel (Einheiten, Finanzen am
// Objekt), wandern Vergleichsmiete, Energieausweis und Kontakte links unter den Steckbrief; sonst bleiben sie als Reihe
// darunter. Der Server entscheidet aus der Zahl der Einträge – nichts wird im Browser gemessen, nichts springt.
//
// Regel: Ohne die drei Karten fehlt links `rechts − Steckbrief`. Sie wandern, wenn dadurch die Lücke kleiner wird, also ab
// der Hälfte ihrer eigenen Höhe. Die Höhen sind Schätzwerte in px (abgelesen bei 1440 bis 1920 px Fensterbreite); sie
// müssen nicht genau sein, nur die Größenordnung treffen.

/** Stammdaten, Eigentümer und „Wer sieht dieses Objekt“ untereinander */
const STECKBRIEF = 560;
const EINHEITEN_RAHMEN = 90;
const EINHEIT = 60;
/** nur die Knöpfe zum Anlegen */
const FINANZEN_LEER = 60;
/** Kopf der Karte, Darlehen und Abschreibung (leer), Summen, Tabellenkopf */
const FINANZEN_RAHMEN = 440;
const BUCHUNG = 95;
const DARLEHEN = 80;
/** Vergleichsmiete, Energieausweis und leere Kontaktkarte untereinander */
const KARTEN = 760;
const KONTAKT = 90;

export interface ObjektInhalt {
  einheiten: number;
  /** gezeigte Buchungen am Objekt (höchstens eine Seite) */
  buchungen: number;
  darlehen: number;
  abschreibungen: number;
  kontakte: number;
}

export function kartenNachLinks(o: ObjektInhalt): boolean {
  // Darlehen und Abschreibung stehen nebeneinander: Es zählt die längere der beiden Listen.
  const daneben = Math.max(o.darlehen, o.abschreibungen);
  const finanzen = o.buchungen + daneben === 0 ? FINANZEN_LEER : FINANZEN_RAHMEN + o.buchungen * BUCHUNG + daneben * DARLEHEN;
  const rechts = EINHEITEN_RAHMEN + o.einheiten * EINHEIT + finanzen;
  return rechts - STECKBRIEF > (KARTEN + o.kontakte * KONTAKT) / 2;
}
