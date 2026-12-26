import { empfaengerAnschrift, mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import type { MvAngaben } from "./mietverhaeltnis";

/** Paket „schreiben“: Schreiben nach Mietende gehen an die Anschrift nach Auszug (Hinweis, wenn sie fehlt). */
export function anschriftHinweis(mv: MvAngaben["mv"], heute: Date): string | null {
  const neu = { strasse: mv.anschriftNachAuszugStrasse, plz: mv.anschriftNachAuszugPlz, ort: mv.anschriftNachAuszugOrt };
  return empfaengerAnschrift({ mietsache: mietsacheAnschrift(mv.wohnung, mv.wohnung.wohnobjekt), ende: mv.ende, neu }, heute).hinweis;
}
