"use client";

import { KeyRound } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import {
  entferneZugangAktion,
  entsperreZugangAktion,
  erzeugeEinladungAktion,
  sperreZugangAktion,
  type LinkErgebnis,
} from "@/app/(app)/mietverhaeltnisse/zugang-aktionen";
import { KopierKnopf } from "@/components/einstellungen/api-keys";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { START } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Meldung } from "@/components/ui/meldung";

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });

export interface ZugangAnzeige {
  art: "kein" | "einladung" | "aktiv" | "gesperrt";
  /** ms seit 1970 */
  linkBis: number | null;
}

function LinkErzeugen({ mieterId, beschriftung }: { mieterId: string; beschriftung: string }) {
  const [zustand, ausloesen, laeuft] = useActionState<LinkErgebnis, FormData>(erzeugeEinladungAktion, START);
  const [geschlossen, setGeschlossen] = useState<LinkErgebnis | null>(null);
  const zeigen = zustand.status === "link" && geschlossen !== zustand;
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const daten = new FormData(e.currentTarget);
          startTransition(() => ausloesen(daten));
        }}
      >
        <input type="hidden" name="mieterId" value={mieterId} />
        <Button type="submit" variante="sekundaer" groesse="klein" disabled={laeuft}>
          <KeyRound aria-hidden />
          {laeuft ? "Bitte warten …" : beschriftung}
        </Button>
      </form>
      {zustand.status === "fehler" && <Meldung className="mt-2 w-full">{zustand.meldung}</Meldung>}
      <Dialog
        offen={zeigen}
        onSchliessen={() => setGeschlossen(zustand)}
        titel="Einladungslink"
        beschreibung={zustand.status === "link" ? `für ${zustand.email}` : undefined}
      >
        {zustand.status === "link" && (
          <div className="flex flex-col gap-4">
            <Meldung ton="hinweis">
              Der Link wird nur jetzt angezeigt. Bitte kopieren und dem Mieter selbst schicken (es wird keine E-Mail
              verschickt). Er gilt bis {ZEIT.format(zustand.laeuftAbAm)}, funktioniert einmal und macht ältere Links
              ungültig.
            </Meldung>
            <Eingabefeld
              readOnly
              aria-label="Einladungslink"
              value={`${window.location.origin}${zustand.pfad}`}
              className="font-mono text-xs"
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <KopierKnopf text={`${window.location.origin}${zustand.pfad}`} beschriftung="Link kopieren" />
              <Button onClick={() => setGeschlossen(zustand)}>Fertig</Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

function Rueckfrage({
  mieterId,
  knopf,
  titel,
  text,
  aktion,
  gefahr,
}: {
  mieterId: string;
  knopf: string;
  titel: string;
  text: string;
  aktion: typeof sperreZugangAktion;
  gefahr?: boolean;
}) {
  return (
    <FormularDialog
      knopf={knopf}
      knopfVariante="geist"
      titel={titel}
      aktion={aktion}
      felder={[]}
      versteckt={{ mieterId }}
      absenden={knopf}
      absendenVariante={gefahr ? "gefahr" : "primaer"}
      vorspann={<p className="text-gedaempft">{text}</p>}
    />
  );
}

/** Zugang zum Mieter-Bereich für einen Mieter: Stand und Knöpfe (nur für Administratoren). */
export function ZugangSteuerung({
  mieterId,
  name,
  hatEmail,
  zugang,
}: {
  mieterId: string;
  name: string;
  hatEmail: boolean;
  zugang: ZugangAnzeige;
}) {
  const bis = zugang.linkBis ? ZEIT.format(zugang.linkBis) : null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-gedaempft">Zugang:</span>
      {zugang.art === "kein" && <Abzeichen>kein Zugang</Abzeichen>}
      {zugang.art === "einladung" && <Abzeichen ton="warnung">Einladung offen bis {bis}</Abzeichen>}
      {zugang.art === "aktiv" && <Abzeichen ton="erfolg">aktiv</Abzeichen>}
      {zugang.art === "aktiv" && bis && <Abzeichen ton="warnung">neuer Link offen bis {bis}</Abzeichen>}
      {zugang.art === "gesperrt" && <Abzeichen ton="fehler">gesperrt</Abzeichen>}
      <div className="flex w-full flex-wrap items-center gap-1">
        {(zugang.art === "kein" || zugang.art === "einladung") &&
          (hatEmail ? (
            <LinkErzeugen
              mieterId={mieterId}
              beschriftung={zugang.art === "kein" ? "Einladungslink erzeugen" : "Neuen Link erzeugen"}
            />
          ) : (
            <span className="text-gedaempft">Für einen Zugang braucht der Mieter eine E-Mail-Adresse.</span>
          ))}
        {zugang.art === "aktiv" && (
          <>
            <LinkErzeugen mieterId={mieterId} beschriftung="Passwort zurücksetzen" />
            <Rueckfrage
              mieterId={mieterId}
              knopf="Sperren"
              titel={`Zugang von ${name} sperren?`}
              text="Alle Sitzungen enden sofort, offene Links werden ungültig. Entsperren ist jederzeit möglich."
              aktion={sperreZugangAktion}
              gefahr
            />
          </>
        )}
        {zugang.art === "gesperrt" && (
          <>
            <Rueckfrage
              mieterId={mieterId}
              knopf="Entsperren"
              titel={`Zugang von ${name} entsperren?`}
              text="Der Mieter kann sich danach wieder mit seinem bisherigen Passwort anmelden."
              aktion={entsperreZugangAktion}
            />
            <Rueckfrage
              mieterId={mieterId}
              knopf="Entfernen"
              titel={`Zugang von ${name} entfernen?`}
              text="Der Zugang wird gelöscht. Danach lassen sich die E-Mail-Adresse ändern oder ein neuer Zugang anlegen."
              aktion={entferneZugangAktion}
              gefahr
            />
          </>
        )}
      </div>
    </div>
  );
}
