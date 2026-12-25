"use client";

// Mitteilungen auf diesem Gerät ein- und ausschalten: Erlaubnis des Browsers, Abonnement beim Push-Dienst, Anmelden bei der App.
// Gemeinsam für die Verwaltung (`GeraetMitteilungen`) und den Mieterbereich (`MieterMitteilungen`); die Aktionen gibt der Aufrufer.

import { useCallback, useEffect, useState } from "react";
import { START, type AktionsErgebnis } from "@/components/formular/typen";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { geraeteName, geraeteZustand, type GeraetAnzeige, type GeraeteLage, type GeraeteZustand } from "@/lib/erinnerungen/geraet";

function ausBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  const out = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

async function kennungVon(endpunkt: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpunkt));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

async function registrierung(): Promise<ServiceWorkerRegistration | undefined> {
  if (!("serviceWorker" in navigator)) return undefined;
  return (await navigator.serviceWorker.getRegistration("/")) ?? undefined;
}

async function ermittleLage(geraete: readonly GeraetAnzeige[]): Promise<GeraeteLage & { kennung: string | null }> {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const installiert = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const unterstuetzt = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const reg = unterstuetzt ? await registrierung() : undefined;
  const abo = reg ? await reg.pushManager.getSubscription() : null;
  const kennung = abo ? await kennungVon(abo.endpoint) : null;
  return {
    unterstuetzt,
    ios,
    installiert,
    registriert: Boolean(reg),
    erlaubnis: unterstuetzt ? (Notification.permission as GeraeteLage["erlaubnis"]) : "default",
    angemeldet: Boolean(kennung && geraete.some((g) => g.kennung === kennung)),
    kennung,
  };
}

export interface PushAktionen {
  anmelden: (abo: { endpoint: string; keys: { p256dh: string; auth: string }; geraet: string }) => Promise<AktionsErgebnis>;
  /** Formularfeld `id` */
  entfernen: (vorher: AktionsErgebnis, daten: FormData) => Promise<AktionsErgebnis>;
}

export interface GeraetPush {
  /** null, solange noch geprüft wird */
  zustand: GeraeteZustand | null;
  /** Kennung dieses Geräts in der Liste, wenn es ein Abonnement hat */
  kennung: string | null;
  laeuft: boolean;
  fehler: string | null;
  einschalten: () => Promise<void>;
  ausschalten: () => Promise<void>;
}

export function useGeraetPush({ schluessel, geraete, anmelden, entfernen }: { schluessel: string | null; geraete: readonly GeraetAnzeige[] } & PushAktionen): GeraetPush {
  const [lage, setLage] = useState<(GeraeteLage & { kennung: string | null }) | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const neuBestimmen = useCallback(() => {
    ermittleLage(geraete).then(setLage, () => setLage(null));
  }, [geraete]);
  useEffect(neuBestimmen, [neuBestimmen]);

  async function einschalten() {
    setFehler(null);
    setLaeuft(true);
    try {
      const reg = await registrierung();
      if (!reg || !schluessel) return;
      const erlaubnis = await Notification.requestPermission();
      if (erlaubnis !== "granted") return;
      let abo = await reg.pushManager.getSubscription();
      // Ein Abonnement mit einem anderen Schlüssel (z. B. nach neuer Installation) geht nicht weiter: ersetzen.
      if (abo && abo.options?.applicationServerKey) {
        const vorhanden = new Uint8Array(abo.options.applicationServerKey);
        const neu = ausBase64Url(schluessel);
        if (vorhanden.length !== neu.length || vorhanden.some((x, i) => x !== neu[i])) {
          await abo.unsubscribe();
          abo = null;
        }
      }
      abo ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ausBase64Url(schluessel) });
      const json = abo.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      const e = await anmelden({
        endpoint: json.endpoint ?? abo.endpoint,
        keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
        geraet: geraeteName(navigator.userAgent),
      });
      if (e.status === "fehler") setFehler(e.meldung);
      else zeigeRueckmeldung("Mitteilungen auf diesem Gerät eingeschaltet");
    } catch {
      setFehler("Das Einschalten hat nicht geklappt. Bitte die Seite neu laden und erneut versuchen.");
    } finally {
      setLaeuft(false);
      neuBestimmen();
    }
  }

  async function ausschalten() {
    setFehler(null);
    setLaeuft(true);
    try {
      const reg = await registrierung();
      const abo = reg ? await reg.pushManager.getSubscription() : null;
      const eigenes = lage?.kennung ? geraete.find((g) => g.kennung === lage.kennung) : undefined;
      if (abo) await abo.unsubscribe();
      if (eigenes) {
        const d = new FormData();
        d.set("id", eigenes.id);
        const e = await entfernen(START, d);
        if (e.status === "fehler") setFehler(e.meldung);
      }
      zeigeRueckmeldung("Mitteilungen auf diesem Gerät ausgeschaltet");
    } finally {
      setLaeuft(false);
      neuBestimmen();
    }
  }

  return { zustand: lage ? geraeteZustand(lage) : null, kennung: lage?.kennung ?? null, laeuft, fehler, einschalten, ausschalten };
}
