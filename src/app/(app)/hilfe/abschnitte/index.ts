// Abschnitte der Hilfe-Seite in Anzeige-Reihenfolge. Je Abschnitt eine Datei in diesem Ordner; ein Paket fügt
// eine Datei hinzu und eine Zeile in dieser Liste (AGENTS.md, Projektregeln).

import { Abrechnungsteile } from "./abrechnungsteile";
import { ApiKeys } from "./api-keys";
import { AppInstallieren } from "./app-installieren";
import { AufgabenVertraege } from "./aufgaben-vertraege";
import { BestandErfassen } from "./bestand-erfassen";
import { DokumenteAbrechnungen } from "./dokumente-abrechnungen";
import { EmailsGmail } from "./emails-gmail";
import { Finanzen } from "./finanzen";
import { KiEinrichten } from "./ki-einrichten";
import { Kontakte } from "./kontakte";
import { Kurzanleitung } from "./kurzanleitung";
import { MieterZugang } from "./mieter-zugang";
import { Mietvertrag } from "./mietvertrag";
import { Personen } from "./personen";
import { Suche } from "./suche";
import type { HilfeAbschnitt } from "./typ";
import { ZaehlerUebergabe } from "./zaehler-uebergabe";

export const HILFE_ABSCHNITTE: HilfeAbschnitt[] = [
  Kurzanleitung,
  BestandErfassen,
  Kontakte,
  DokumenteAbrechnungen,
  Abrechnungsteile,
  KiEinrichten,
  ApiKeys,
  Personen,
  MieterZugang,
  EmailsGmail,
  Finanzen,
  AppInstallieren,
  AufgabenVertraege,
  Suche,
  ZaehlerUebergabe,
  Mietvertrag,
];
