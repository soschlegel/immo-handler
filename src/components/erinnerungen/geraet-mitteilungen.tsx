"use client";

import { BellRing, Send, Smartphone, Trash2 } from "lucide-react";
import { startTransition, useActionState, useCallback, useEffect, useState } from "react";
import {
  entferneGeraetAktion,
  meldeGeraetAnAktion,
  sendeProbemitteilungAktion,
  type ProbeErgebnis,
} from "@/app/(app)/einstellungen/erinnerungen/aktionen";
import { START } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { formatiereZeitpunkt } from "@/lib/datum";
import { geraeteName, geraeteZustand, ZUSTAND_TEXT, type GeraeteLage } from "@/lib/erinnerungen/geraet";

export interface GeraetZeile {
  id: string;
  name: string;
  dienst: string;
  kennung: string;
  erstelltAm: string;
  zuletztAm: string | null;
}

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

async function ermittleLage(geraete: readonly GeraetZeile[]): Promise<GeraeteLage & { kennung: string | null }> {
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

function EntfernenKnopf({ id }: { id: string }) {
  const [zustand, ausloesen, laeuft] = useActionState(entferneGeraetAktion, START);
  return (
    <form action={(d) => startTransition(() => ausloesen(d))}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="geist" groesse="klein" disabled={laeuft} aria-label="Gerät entfernen">
        <Trash2 aria-hidden />
        Entfernen
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs text-fehler">
          {zustand.meldung}
        </p>
      )}
    </form>
  );
}

/**
 * Mitteilungen auf diesem Gerät (Paket „erinnerungen“): Zustand mit nächstem Schritt, Ein- und Ausschalten
 * (Erlaubnis des Browsers, Abonnement beim Push-Dienst, Anmelden bei der App), Probemitteilung, Liste der Geräte.
 */
export function GeraetMitteilungen({ erlaubt, schluessel, geraete }: { erlaubt: boolean; schluessel: string | null; geraete: GeraetZeile[] }) {
  const [lage, setLage] = useState<(GeraeteLage & { kennung: string | null }) | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [probe, probeAusloesen, probeLaeuft] = useActionState(async (): Promise<ProbeErgebnis> => {
    const e = await sendeProbemitteilungAktion();
    if (e.status === "gesendet") zeigeRueckmeldung(e.ok > 0 ? `An ${e.ok} ${e.ok === 1 ? "Gerät" : "Geräte"} gesendet` : "Nicht zugestellt");
    return e;
  }, START);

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
      const e = await meldeGeraetAnAktion({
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
        const e = await entferneGeraetAktion(START, d);
        if (e.status === "fehler") setFehler(e.meldung);
      }
      zeigeRueckmeldung("Mitteilungen auf diesem Gerät ausgeschaltet");
    } finally {
      setLaeuft(false);
      neuBestimmen();
    }
  }

  const zustand = lage ? geraeteZustand(lage) : null;
  return (
    <div className="flex flex-col gap-4">
      {!erlaubt ? (
        <Meldung ton="hinweis">Mitteilungen am Gerät sind für diese Installation ausgeschaltet. Hinweise stehen weiter unter „Was steht an“.</Meldung>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border border-rand bg-flaeche p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 size-5 shrink-0 text-gedaempft" aria-hidden />
            <div>
              <p className="text-sm font-medium">Dieses Gerät</p>
              <p className="text-sm text-gedaempft" data-geraete-zustand={zustand ?? "pruefe"}>
                {zustand ? ZUSTAND_TEXT[zustand] : "Wird geprüft …"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {zustand === "aus" && (
              <Button groesse="klein" onClick={einschalten} disabled={laeuft}>
                <BellRing aria-hidden />
                {laeuft ? "Bitte warten …" : "Auf diesem Gerät einschalten"}
              </Button>
            )}
            {zustand === "an" && (
              <Button variante="sekundaer" groesse="klein" onClick={ausschalten} disabled={laeuft}>
                Auf diesem Gerät ausschalten
              </Button>
            )}
            {geraete.length > 0 && (
              <Button variante="sekundaer" groesse="klein" disabled={probeLaeuft} onClick={() => startTransition(() => probeAusloesen())}>
                <Send aria-hidden />
                Probemitteilung senden
              </Button>
            )}
          </div>
        </div>
      )}
      {fehler && <Meldung>{fehler}</Meldung>}
      {probe.status === "fehler" && <Meldung>{probe.meldung}</Meldung>}

      <div>
        <h3 className="mb-2 text-sm font-medium">Angemeldete Geräte</h3>
        {geraete.length === 0 ? (
          <p className="text-sm text-gedaempft">Noch kein Gerät. Mitteilungen gehen an jedes Gerät, auf dem Sie sie einschalten.</p>
        ) : (
          <ul className="divide-y divide-rand rounded-xl border border-rand bg-flaeche">
            {geraete.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {g.name}
                    {lage?.kennung === g.kennung && <Abzeichen ton="akzent">dieses Gerät</Abzeichen>}
                  </p>
                  <p className="text-xs text-gedaempft">
                    über {g.dienst} · angemeldet {formatiereZeitpunkt(g.erstelltAm)} · zuletzt benutzt {g.zuletztAm ? formatiereZeitpunkt(g.zuletztAm) : "noch nie"}
                  </p>
                </div>
                <EntfernenKnopf id={g.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
