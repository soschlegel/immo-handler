import type { DokumentauswahlProps } from "@/components/ui/dokumentauswahl";
import type { AnsichtBereich } from "@/lib/ansicht/bereiche";
import type { TitelOrt } from "@/lib/dokumente/titel";
import type { OrtsOption, OrtsVorschlag } from "@/lib/orts-optionen";
import type { VorgangEintragArt } from "@/lib/vorgang/auswahl";

/** Ergebnis einer Server Action für ein Formular. */
export type AktionsErgebnis =
  | { status: "start" }
  | { status: "ok"; zeitpunkt: number; /** statt der üblichen Rückmeldung zeigen (z. B. „vorhandenes Dokument verknüpft“) */ hinweis?: string }
  | {
      status: "fehler";
      meldung: string;
      feldFehler?: Record<string, string>;
      /** Jemand hat inzwischen geändert; die Seite ist neu geladen, das Formular hat den neuen Stand (Version). */
      konflikt?: true;
    };

export type Aktion = (vorher: AktionsErgebnis, daten: FormData) => Promise<AktionsErgebnis>;

export const START: AktionsErgebnis = { status: "start" };

/** Beschreibung eines Formularfelds (serialisierbar, von Server- an Client-Komponenten übergebbar). */
export interface FeldDefinition {
  name: string;
  beschriftung: string;
  typ?: "text" | "email" | "tel" | "datum" | "euro" | "zahl" | "textbereich" | "auswahl" | "ort" | "vorgang" | "dokument" | "passwort" | "schalter" | "datei" | "mehrfach";
  /** Paket „kaution“: erlaubte Dateitypen bei `typ: "datei"` (z. B. „image/jpeg,image/png,image/webp“). */
  accept?: string;
  /** Paket „fotos“: bei `typ: "datei"` eine Datei oder mehrere Fotos, die zu einem PDF werden (`DateiOderFotos`). */
  fotosAlsPdf?: boolean;
  /** autocomplete-Wert, z. B. „current-password“ oder „one-time-code“. */
  autoVervollstaendigen?: string;
  pflicht?: boolean;
  hinweis?: string;
  platzhalter?: string;
  /** bei `typ: "textbereich"`: Höhe in Zeilen (Vorgabe 3) */
  zeilen?: number;
  /**
   * bei `typ: "mehrfach"` (Paket „kontakte“) je Wert ein Ankreuzfeld; Vorbelegung mit Komma getrennt, gesendet als
   * „<name>.<Nr.>.wert“, also in `formularDaten` eine Liste (ohne Haken fehlt sie);
   * bei `typ: "ort"` mit Gruppen (`ortsOptionen`), angezeigt über `Ortsauswahl` (Paket „optik“)
   */
  optionen?: OrtsOption[];
  /**
   * Paket „dokumente2“, bei `typ: "dokument"`: Einträge und Verwendung der `Dokumentauswahl`. `neu`: Der Dialog kann hochladen –
   * „Neu hochladen oder fotografieren“ stellt das Feld `feld` auf `wert` (z. B. „quelle“ auf „datei“).
   */
  auswahl?: Pick<DokumentauswahlProps, "dokumente" | "verwendung" | "kontext" | "quelle" | "mehr" | "wertTitel"> & { neu?: { feld: string; wert: string } };
  /**
   * Paket „dokumente2“, am Titel eines neuen Dokuments: unter dem Feld steht ein lesbarer Vorschlag mit Knopf. Der Ort steht
   * fest (`ort`) oder kommt aus dem Feld „ort“ des Formulars (`orte` je Wert).
   */
  titelVorschlag?: { ort?: TitelOrt | null; orte?: Record<string, TitelOrt>; kategorie?: string; dateiname?: string };
  /** Paket „dokumente“, bei `typ: "ort"`: Vorschläge zum Antippen über dem Feld */
  ortsVorschlaege?: OrtsVorschlag[];
  /** bei `typ: "ort"`: Überschrift des Blatts am Handy (Vorgabe „Ort wählen“) */
  auswahlTitel?: string;
  /** bei `typ: "ort"`: Text im Suchfeld */
  suchtext?: string;
  /** Paket „vorgang“, bei `typ: "vorgang"`: wozu der Vorgang gesucht wird; Id aus dem Feld „id“, Ort aus dem Feld „ort“ des Formulars */
  fuer?: VorgangEintragArt;
  /** Eintrag ohne Wert am Anfang einer Auswahl; bei `typ: "ort"` nur, wenn „nichts“ gültig ist (sonst `platzhalter`). */
  leer?: string;
  /** über die ganze Breite */
  breit?: boolean;
  /** Überschrift des Abschnitts auf einer Formularseite; gilt bis zum nächsten Feld mit `abschnitt`. Popup und Detailfeld zeigen keine. */
  abschnitt?: string;
  /**
   * Nur zeigen (und mitschicken), wenn das Feld `feld` einen der `werte` hat, z. B. Grundstücksfläche nur bei
   * der Art „Haus“. Verborgene Felder fehlen in den Formulardaten; beim Ändern bleibt der gespeicherte Wert.
   */
  nurWenn?: { feld: string; werte: string[] };
  /**
   * Paket „sperre3“: ausgegraut (fester Wert, Projektregel „Sperren erklären“); der gespeicherte Wert geht versteckt mit.
   * Grund und Weg stehen im `vorspann`. Nicht für „schalter“ und „datei“.
   */
  gesperrt?: boolean;
  /**
   * Paket „ansicht“: In Ansichten, die diesen Bereich ausblenden, ist das Feld nicht zu sehen; sein Wert geht versteckt mit, damit
   * Speichern nichts löscht. Nie für Pflichtfelder oder Felder, von denen andere abhängen (`teileFelder`).
   */
  bereich?: AnsichtBereich;
}
