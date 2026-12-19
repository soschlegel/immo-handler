// „Als App installieren“ (Paket „Hilfe und App-Installation“): Zustand und Texte als reine Funktionen.
// Die Browser-Anbindung (Ereignis `beforeinstallprompt`, Anzeigemodus) liegt in src/components/pwa/install-zustand.ts.

/**
 * - "unbekannt": vor dem ersten Rendern im Browser (Server, Hydration) – nichts anzeigen.
 * - "installiert": läuft als installierte App (`display-mode: standalone`).
 * - "angebot": der Browser bietet die Installation an (Chromium, `beforeinstallprompt` gemerkt) – Knopf.
 * - "kein-https": keine sichere Verbindung – Installation nicht möglich.
 * - "ios": iPhone/iPad (Safari kennt kein Ereignis) – Anleitung „Teilen → Zum Home-Bildschirm“.
 * - "firefox": Firefox am Computer bietet keine Installation an.
 * - "menue": sonst (Chromium ohne Angebot, Android-Browser, Safari am Mac) – über das Browser-Menü.
 */
export type InstallZustand = "unbekannt" | "installiert" | "angebot" | "kein-https" | "ios" | "firefox" | "menue";

export interface InstallUmgebung {
  /** Anzeigemodus `standalone` (bzw. `navigator.standalone` auf iOS). */
  standalone: boolean;
  /** Ein `beforeinstallprompt`-Ereignis ist gemerkt und noch nicht verbraucht. */
  angebot: boolean;
  /** `window.isSecureContext` (HTTPS oder localhost). */
  sicher: boolean;
  userAgent: string;
  maxTouchPoints: number;
}

/** iPhone, iPad, iPod; iPadOS meldet sich als Mac – mit Touch. */
export function istIos(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

export function installZustand(u: InstallUmgebung | null): InstallZustand {
  if (!u) return "unbekannt";
  if (u.standalone) return "installiert";
  if (u.angebot) return "angebot";
  if (!u.sicher) return "kein-https";
  if (istIos(u.userAgent, u.maxTouchPoints)) return "ios";
  if (/Firefox\//.test(u.userAgent) && !/Android/i.test(u.userAgent)) return "firefox";
  return "menue";
}

/** Dezenter Hinweis (Übersicht): nur wenn die Installation mit einem Tipp geht und er nicht weggeklickt wurde. */
export function hinweisZeigen(zustand: InstallZustand, weggeklickt: boolean): boolean {
  return !weggeklickt && (zustand === "angebot" || zustand === "ios");
}

/** Text zu jedem Zustand (Einstellungen, Hilfe). Bei "angebot" steht daneben der Knopf. */
export const INSTALL_TEXT: Record<Exclude<InstallZustand, "unbekannt">, string> = {
  installiert: "Die App ist installiert. Sie nutzen die Immobilienverwaltung gerade als App.",
  angebot: "Ihr Browser bietet die Installation direkt an: eigenes Symbol auf dem Startbildschirm, eigenes Fenster ohne Adressleiste.",
  "kein-https":
    "Installieren geht nur über eine sichere Verbindung (HTTPS). Rufen Sie die App über ihre https-Adresse auf.",
  ios: "Auf iPhone und iPad in Safari: Teilen-Symbol → „Zum Home-Bildschirm“ → „Hinzufügen“.",
  firefox:
    "Firefox bietet am Computer keine Installation an. Öffnen Sie die Seite in Chrome oder Edge und installieren Sie dort.",
  menue:
    "Ihr Browser bietet die Installation gerade nicht direkt an. Meist geht es über das Browser-Menü: Chrome und Edge ⋮ bzw. … → „App installieren“ (Android: „Zum Startbildschirm hinzufügen“), Safari am Mac: Ablage → „Zum Dock hinzufügen“. Ist die App schon installiert, bietet der Browser sie nicht erneut an.",
};

/** Schlüssel im localStorage: Hinweis „Als App installieren“ weggeklickt. */
export const HINWEIS_SCHLUESSEL = "immo-installieren-hinweis";
