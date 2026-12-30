// Abschnitte der Hilfe-Seite. Je Abschnitt eine Datei in diesem Ordner; ein Paket fügt eine Datei hinzu und eine
// Zeile in dieser Liste (AGENTS.md, Projektregeln). Die Gruppe steht im Abschnitt selbst (`gruppe`); angezeigt wird
// nach Gruppen (src/lib/hilfe/gliederung.ts), innerhalb einer Gruppe in der Reihenfolge dieser Liste.

import { Abrechnungsteile } from "./abrechnungsteile";
import { AnsichtUndLinks } from "./ansicht";
import { ApiKeys } from "./api-keys";
import { AppInstallieren } from "./app-installieren";
import { AufgabenVertraege } from "./aufgaben-vertraege";
import { Belege } from "./belege";
import { BestandErfassen } from "./bestand-erfassen";
import { DokumenteAbrechnungen } from "./dokumente-abrechnungen";
import { Eigentuemer } from "./eigentuemer";
import { Auswertungen } from "./auswertungen";
import { EingeschraenkterZugang } from "./eingeschraenkter-zugang";
import { EmailsGmail } from "./emails-gmail";
import { Vorgaenge } from "./vorgaenge";
import { ErsterTagNachtragen } from "./erster-tag-nachtragen";
import { Erinnerungen } from "./erinnerungen";
import { ErsteSchritte } from "./erste-schritte";
import { Expose } from "./expose";
import { Interessenten } from "./interessenten";
import { Neuvermietung } from "./neuvermietung";
import { ExposeVergleichsmiete } from "./expose-vergleichsmiete";
import { SanierungBesichtigung } from "./sanierung-besichtigung";
import { Kaufrechner } from "./kaufrechner";
import { Finanzen } from "./finanzen";
import { Haeuser } from "./haeuser";
import { SteuerReport } from "./steuer-report";
import { KiEinrichten } from "./ki-einrichten";
import { Kontakte } from "./kontakte";
import { Kontoabgleich } from "./kontoabgleich";
import { Kuendigung } from "./kuendigung";
import { Kurzanleitung } from "./kurzanleitung";
import { MieterZugang } from "./mieter-zugang";
import { MailVersand } from "./mail-versand";
import { Unterschriftsbild } from "./unterschriftsbild";
import { MieteMietkonto } from "./miete-mietkonto";
import { Kaution } from "./kaution";
import { Mahnwesen } from "./mahnwesen";
import { Mieterhoehung } from "./mieterhoehung";
import { Mietvertrag } from "./mietvertrag";
import { Nebenkostenabrechnung } from "./nebenkostenabrechnung";
import { Personen } from "./personen";
import { Rechtliches } from "./rechtliches";
import { Schaeden } from "./schaeden";
import { SchreibenAnMieter } from "./schreiben-an-mieter";
import { Suche } from "./suche";
import { Texterkennung } from "./texterkennung";
import type { HilfeAbschnitt } from "./typ";
import { WissenAbschnitt } from "./wissen";
import { Wohnungsgeber } from "./wohnungsgeber";
import { ZaehlerUebergabe } from "./zaehler-uebergabe";

export const HILFE_ABSCHNITTE: HilfeAbschnitt[] = [
  ErsteSchritte,
  Kurzanleitung,
  AnsichtUndLinks,
  AppInstallieren,
  Suche,
  WissenAbschnitt,
  BestandErfassen,
  Haeuser,
  Expose,
  Kontakte,
  Eigentuemer,
  Unterschriftsbild,
  DokumenteAbrechnungen,
  Texterkennung,
  Abrechnungsteile,
  EmailsGmail,
  Vorgaenge,
  MailVersand,
  Finanzen,
  Auswertungen,
  SteuerReport,
  Belege,
  Kaufrechner,
  ExposeVergleichsmiete,
  SanierungBesichtigung,
  AufgabenVertraege,
  MieteMietkonto,
  Kaution,
  Mahnwesen,
  Mieterhoehung,
  Nebenkostenabrechnung,
  MieterZugang,
  ZaehlerUebergabe,
  Neuvermietung,
  Interessenten,
  Mietvertrag,
  Wohnungsgeber,
  Kuendigung,
  Schaeden,
  Personen,
  EingeschraenkterZugang,
  KiEinrichten,
  ApiKeys,
  Rechtliches,
  Erinnerungen,
  Kontoabgleich,
  SchreibenAnMieter,
  ErsterTagNachtragen,
];

/** Beim ersten Aufruf geöffnet (ohne Anker in der Adresse). */
export const HILFE_START_OFFEN = ["erste-schritte", "kurzanleitung"];
