"use client";

// Einladungslink erzeugen (Paket „interessenten“): Einstellungen, danach der Link und gegebenenfalls die PIN genau einmal zum Kopieren.
// Die App verschickt nichts. Dazu „Neue PIN“ für einen bestehenden Link.

import { useState, type ReactNode } from "react";
import { erzeugeLinkAktion, neueLinkPinAktion } from "@/app/(app)/interessenten/aktionen";
import { KopierKnopf } from "@/components/ui/kopier-knopf";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { AktionsErgebnis, FeldDefinition } from "@/components/formular/typen";
import type { ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Meldung } from "@/components/ui/meldung";
import { formatiereZeitpunkt } from "@/lib/datum";

/** PIN mit eigenem Kopier-Knopf, damit Link und PIN nicht zusammen in einer Nachricht landen. */
function PinAnzeige({ pin }: { pin: string }) {
  return (
    <div className="flex flex-col gap-2 border-t border-rand pt-4">
      <p className="lesebreite text-sm">
        <span className="font-medium">PIN zu diesem Link.</span> Bitte auf einem anderen Weg weitergeben als den Link, zum Beispiel den Link per E-Mail und die PIN am Telefon. Auch sie wird nur jetzt angezeigt.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Eingabefeld readOnly aria-label="PIN" value={pin} className="w-40 font-mono text-lg tracking-[0.3em]" onFocus={(e) => e.currentTarget.select()} />
        <KopierKnopf text={pin} beschriftung="PIN kopieren" />
      </div>
    </div>
  );
}

/** „Neue PIN“: Die alte gilt sofort nicht mehr, eine Sperre ist damit aufgehoben. */
export function NeuePinDialog({ id }: { id: string }) {
  const [pin, setPin] = useState<string | null>(null);
  const aktion = async (_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> => {
    const r = await neueLinkPinAktion({ status: "start" }, daten);
    if (r.status !== "pin") return r;
    setPin(r.pin);
    return { status: "ok", zeitpunkt: Date.now() };
  };
  return (
    <>
      <FormularDialog
        knopf="Neue PIN"
        knopfVariante="geist"
        titel="Neue PIN erzeugen?"
        aktion={aktion}
        felder={[]}
        versteckt={{ id }}
        absenden="PIN erzeugen"
        rueckmeldung={false}
        vorspann={<p className="text-gedaempft">Die bisherige PIN gilt sofort nicht mehr. Der Link bleibt derselbe, eine Sperre ist damit aufgehoben. Wer das Formular gerade offen hat, muss die neue PIN eingeben.</p>}
      />
      <Dialog offen={pin !== null} onSchliessen={() => setPin(null)} titel="Neue PIN" className="max-w-xl">
        {pin && <PinAnzeige pin={pin} />}
      </Dialog>
    </>
  );
}

export function LinkDialog({ adresse, knopf, knopfVariante, titel, beschreibung, felder, werte, versteckt, einmalig, vorspann, absenden = "Link erzeugen" }: { vorspann?: ReactNode; absenden?: string; adresse: string; knopf: string; knopfVariante?: ButtonVariante; titel: string; beschreibung: string; felder: FeldDefinition[]; werte: Record<string, string>; versteckt: Record<string, string>; /** Link für genau eine Person (sonst offener Link) */ einmalig: boolean }) {
  const [link, setLink] = useState<{ url: string; bis: number; pin: string | null } | null>(null);
  const aktion = async (_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> => {
    const r = await erzeugeLinkAktion({ status: "start" }, daten);
    if (r.status !== "link") return r;
    setLink({ url: `${r.basis ?? window.location.origin}${r.pfad}`, bis: r.laeuftAbAm, pin: r.pin });
    return { status: "ok", zeitpunkt: Date.now() };
  };
  return (
    <>
      <FormularDialog adresse={adresse} mindestens="mittel" knopf={knopf} knopfVariante={knopfVariante} titel={titel} beschreibung={beschreibung} aktion={aktion} felder={felder} werte={werte} versteckt={versteckt} absenden={absenden} rueckmeldung={false} vorspann={vorspann} />
      <Dialog offen={link !== null} onSchliessen={() => setLink(null)} titel="Link zum Weitergeben" className="max-w-xl">
        {link && (
          <div className="flex flex-col gap-4">
            <Meldung ton="hinweis">
              Der Link wird nur jetzt angezeigt. Bitte kopieren und selbst weitergeben; die App verschickt nichts. Er gilt bis {formatiereZeitpunkt(link.bis)} Uhr{einmalig ? " und macht einen älteren Link für denselben Zeitpunkt ungültig. Wer ihn hat, sieht die Angaben, die darüber gemacht wurden – bitte nur an die Person selbst geben." : ". Jede Absendung legt einen neuen Interessenten an; frühere Absendungen zeigt er nie."}
            </Meldung>
            <Eingabefeld readOnly aria-label="Einladungslink" value={link.url} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <div className="flex justify-end">
              <KopierKnopf text={link.url} beschriftung="Link kopieren" />
            </div>
            {link.pin && <PinAnzeige pin={link.pin} />}
          </div>
        )}
      </Dialog>
    </>
  );
}
