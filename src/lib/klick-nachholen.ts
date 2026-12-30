// Frühe Klicks nachholen (Paket „klicks“): Nach dem vollen Laden ist eine Seite sichtbar, bevor React sie übernommen hat (Hydrierung) –
// am alten Handy über eine Sekunde. Links, Formulare und `<details>` wirken schon, Knöpfe mit reiner Client-Logik nicht: Der Klick ginge verloren.
//
// Regel: Nachgeholt wird nur, was ein ERLAUBNIS-Kennzeichen trägt (`data-nachholen`). Das setzen allein die gemeinsamen Bausteine, die nur etwas
// öffnen oder aufklappen, über `NACHHOLEN` bzw. `useNachholen` (src/components/ui/nachholen.ts; die Liste prüft klick-nachholen.test.ts).
// Alles andere – Knöpfe, die etwas schreiben, Absenden, Links, Eingaben, alles in einem `<form>` – bleibt unberührt. Ein vergessenes
// Kennzeichen kostet so höchstens einen Klick, nie einen ungewollten Eintrag.
//
// Ablauf: Das Skript im Kopf der Seite (`KLICK_SKRIPT`, src/components/rahmen/klick-nachholen.tsx) fängt den Klick ab, solange der Knopf noch nicht
// bereit ist – React bekommt ihn dann sicher nicht –, merkt den letzten und zeigt am Knopf, dass er angenommen ist. Bereit meldet sich der Knopf
// selbst über seine `ref`: React ruft sie erst, wenn das Element übernommen ist. Das ist verlässlicher als `__reactProps$…` am Element (steht
// schon da, bevor Klicks ankommen) und braucht kein Internum von React. Dann wird genau einmal geklickt. Fehlt das Skript oder meldet
// sich niemand, geschieht nichts: Der Klick verfällt nach zehn Sekunden.
//
// Grenze: Ein nachgeholter Klick ist keine echte Geste (`isTrusted` ist falsch). Was der Browser nur auf eine Geste hin tut, kann ausbleiben: die
// Tastatur am iPhone beim Fokus auf ein Feld, die Dateiauswahl, neue Fenster, Kamera. Solche Knöpfe bekommen das Kennzeichen nicht.

/** So lange wartet ein früher Klick höchstens. */
export const KLICK_GUELTIG_MS = 10_000;
/** So lange gilt ein zweites Tippen auf dieselbe Stelle nach dem Nachholen als Ungeduld und nicht als neuer Klick. */
export const NACHTIPPEN_MS = 400;

type Knopf = Element & { klickBereit?: boolean };

/** Stand des Skripts im Kopf der Seite */
export interface FrueherKlick {
  el: Knopf | null;
  /** `performance.now()` beim Klick */
  zeit: number;
  /** Adresse beim Klick */
  ort: string;
  /** Ende der Sperre gegen Nachtippen (`performance.now()`) */
  bis: number;
  /** zuletzt nachgeholter Knopf, für das Nachtippen */
  zuletzt: Knopf | null;
  /** vergisst den Klick und nimmt die Anzeige am Knopf weg */
  weg: () => void;
}

declare global {
  interface Window {
    __frueherKlick?: FrueherKlick;
  }
}

/** Läuft vor allem anderen, ohne React und ohne Bündel; deshalb schlichtes JavaScript als Text. */
export const KLICK_SKRIPT = `(function(){
var F=window.__frueherKlick={el:null,zeit:0,ort:"",bis:0,zuletzt:null,weg:weg},uhr=0,x=0,y=0;
function weg(){var e=F.el;clearTimeout(uhr);F.el=null;if(e){e.removeAttribute("data-klick-wartet");e.removeAttribute("aria-busy")}}
addEventListener("click",function(e){
if(!e.isTrusted)return;
var t=e.target,el=t&&t.closest?t.closest("[data-nachholen]"):null;
if(e.timeStamp<F.bis&&(el&&el===F.zuletzt||Math.abs(e.clientX-x)<24&&Math.abs(e.clientY-y)<24)){e.preventDefault();e.stopImmediatePropagation();return}
weg();
if(!el||el.klickBereit||el.disabled||el.closest("form")||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
e.stopImmediatePropagation();
F.el=el;F.zeit=e.timeStamp;F.ort=location.pathname+location.search;x=e.clientX;y=e.clientY;
el.setAttribute("data-klick-wartet","");el.setAttribute("aria-busy","true");
uhr=setTimeout(weg,${KLICK_GUELTIG_MS});
},true);
addEventListener("pagehide",weg);
})()`;

let appBereit = false;
const wartend: Knopf[] = [];

/** Holt den gemerkten Klick nach, wenn er noch gilt: dieselbe Seite, Knopf da und bedienbar, inzwischen kein Dialog davor. */
export function holeNach(f: FrueherKlick, jetzt = performance.now()): boolean {
  const el = f.el;
  f.weg();
  if (!el?.isConnected || jetzt - f.zeit > KLICK_GUELTIG_MS || f.ort !== location.pathname + location.search) return false;
  if ((el as HTMLButtonElement).disabled || el.closest("[inert], form") || document.querySelector("dialog[open]")) return false;
  f.zuletzt = el;
  f.bis = jetzt + NACHTIPPEN_MS;
  (el as HTMLElement).click();
  return true;
}

function gibFrei(el: Knopf) {
  el.klickBereit = true;
  // Einen Schritt später: Erst dann sind auch die Effekte dieses Teils der Seite gelaufen (z. B. das Anmelden im Detailfeld).
  setTimeout(() => {
    const f = window.__frueherKlick;
    if (f && f.el === el) holeNach(f);
  }, 0);
}

/** `ref` eines Knopfs: React hat ihn übernommen. Bis die ganze App bereit ist, wartet er noch (`meldeAppBereit`). */
export function meldeKnopfBereit(el: Element | null): void {
  if (!el) return;
  if (appBereit) gibFrei(el);
  else wartend.push(el);
}

/** Die Effekte der ersten Übernahme laufen gerade: Danach kennt der Router `history.pushState`, und Klicks wirken vollständig. */
export function meldeAppBereit(): void {
  setTimeout(() => {
    appBereit = true;
    wartend.splice(0).forEach(gibFrei);
  }, 0);
}
