"use client";

// Einladungslink erzeugen (Paket „interessenten“): Einstellungen, danach der Link genau einmal zum Kopieren. Die App verschickt nichts.

import { useState } from "react";
import { erzeugeLinkAktion } from "@/app/(app)/interessenten/aktionen";
import { KopierKnopf } from "@/components/einstellungen/api-keys";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { AktionsErgebnis, FeldDefinition } from "@/components/formular/typen";
import type { ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Meldung } from "@/components/ui/meldung";
import { formatiereZeitpunkt } from "@/lib/datum";

export function LinkDialog({ adresse, knopf, knopfVariante, titel, beschreibung, felder, werte, versteckt, einmalig }: { adresse: string; knopf: string; knopfVariante?: ButtonVariante; titel: string; beschreibung: string; felder: FeldDefinition[]; werte: Record<string, string>; versteckt: Record<string, string>; /** Link für genau eine Person (sonst offener Link) */ einmalig: boolean }) {
  const [link, setLink] = useState<{ url: string; bis: number } | null>(null);
  const aktion = async (_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> => {
    const r = await erzeugeLinkAktion({ status: "start" }, daten);
    if (r.status !== "link") return r;
    setLink({ url: `${window.location.origin}${r.pfad}`, bis: r.laeuftAbAm });
    return { status: "ok", zeitpunkt: Date.now() };
  };
  return (
    <>
      <FormularDialog adresse={adresse} mindestens="mittel" knopf={knopf} knopfVariante={knopfVariante} titel={titel} beschreibung={beschreibung} aktion={aktion} felder={felder} werte={werte} versteckt={versteckt} absenden="Link erzeugen" rueckmeldung={false} />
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
          </div>
        )}
      </Dialog>
    </>
  );
}
