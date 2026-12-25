// Mitteilungen am Gerät aus Sicht des Browsers (Paket „erinnerungen“): Name des Geräts für die Liste und was das
// Gerät kann, mit dem nächsten Schritt. Reine Funktionen (Muster src/lib/pwa/installation.ts).
//
// - iPhone/iPad: Web Push nur in der zum Home-Bildschirm hinzugefügten App (ab iOS 16.4); im Browser-Tab nie.
// - Ohne Service Worker (Entwicklungsbetrieb, ohne HTTPS) gibt es kein Abonnement.
// - Erlaubnis „denied“ kann die Seite nicht selbst zurücknehmen: nur über die Website-Einstellungen des Browsers.

export function geraeteName(ua: string): string {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS/.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS/.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Browser";
  const system = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  return system ? `${browser} auf ${system}` : browser;
}

/** Ein angemeldetes Gerät, wie es die Oberfläche zeigt. */
export interface GeraetAnzeige {
  id: string;
  name: string;
  dienst: string;
  /** Anfang des SHA-256 des Endpunkts: der Browser erkennt daran „dieses Gerät“ (der Endpunkt selbst bleibt verborgen) */
  kennung: string;
  erstelltAm: string;
  zuletztAm: string | null;
}

export interface GeraeteLage {
  /** Push-Schnittstellen vorhanden (`PushManager`, `Notification`, Service Worker) */
  unterstuetzt: boolean;
  ios: boolean;
  /** als App gestartet (display-mode standalone) */
  installiert: boolean;
  /** Service Worker der App angemeldet */
  registriert: boolean;
  erlaubnis: "default" | "granted" | "denied";
  /** dieses Gerät hat ein Abonnement, das die App kennt */
  angemeldet: boolean;
}

export type GeraeteZustand = "ios-installieren" | "nicht-moeglich" | "ohne-dienst" | "blockiert" | "an" | "aus";

export function geraeteZustand(l: GeraeteLage): GeraeteZustand {
  if (l.ios && !l.installiert) return "ios-installieren";
  if (!l.unterstuetzt) return "nicht-moeglich";
  if (!l.registriert) return "ohne-dienst";
  if (l.erlaubnis === "denied") return "blockiert";
  return l.angemeldet && l.erlaubnis === "granted" ? "an" : "aus";
}

export const ZUSTAND_TEXT: Record<GeraeteZustand, string> = {
  "ios-installieren":
    "Auf dem iPhone und iPad meldet sich die App nur, wenn sie installiert ist: In Safari auf „Teilen“ tippen, „Zum Home-Bildschirm“ wählen, die App von dort öffnen und hier erneut einschalten.",
  "nicht-moeglich": "Dieser Browser kann keine Mitteilungen empfangen. Hinweise stehen weiter unter „Was steht an“ (Glocke).",
  "ohne-dienst":
    "Der Hintergrunddienst der App ist auf diesem Gerät nicht aktiv (nur in der Fassung über HTTPS). Bitte die Seite einmal neu laden; hilft das nicht, gibt es hier keine Mitteilungen.",
  blockiert:
    "Mitteilungen sind für diese Seite im Browser blockiert. Bitte in den Website-Einstellungen des Browsers (Schloss-Symbol neben der Adresse) erlauben und die Seite neu laden.",
  an: "Mitteilungen auf diesem Gerät sind eingeschaltet.",
  aus: "Mitteilungen auf diesem Gerät sind aus.",
};

/** Dieselben Zustände in den Worten des Mieterbereichs. */
export const MIETER_ZUSTAND_TEXT: Record<GeraeteZustand, string> = {
  "ios-installieren":
    "Auf dem iPhone und iPad geht das erst, wenn dieser Bereich als App auf dem Gerät liegt: In Safari auf „Teilen“ tippen, „Zum Home-Bildschirm“ wählen, die App von dort öffnen und hier wieder unter „Konto“ einschalten.",
  "nicht-moeglich": "Dieser Browser kann keine Mitteilungen empfangen. Neues steht weiter hier in Ihrem Bereich.",
  "ohne-dienst": "Auf diesem Gerät geht es gerade nicht. Bitte laden Sie die Seite einmal neu. Neues steht weiter hier in Ihrem Bereich.",
  blockiert: "Mitteilungen sind für diese Seite im Browser gesperrt. Bitte erlauben Sie sie in den Website-Einstellungen des Browsers (Symbol neben der Adresse) und laden Sie die Seite neu.",
  an: "Mitteilungen auf diesem Gerät sind eingeschaltet.",
  aus: "Mitteilungen auf diesem Gerät sind aus.",
};
