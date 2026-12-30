"use client";

import { KeyRound } from "lucide-react";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import {
  entferneZugangAktion,
  entsperreZugangAktion,
  erzeugeEinladungAktion,
  setzeZweitenFaktorZurueckAktion,
  sperreZugangAktion,
  type LinkErgebnis,
} from "@/app/(app)/mietverhaeltnisse/zugang-aktionen";
import { KopierKnopf } from "@/components/ui/kopier-knopf";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { START } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Meldung } from "@/components/ui/meldung";
import { formatiereZeitpunkt } from "@/lib/datum";


export interface ZugangAnzeige {
  art: "kein" | "einladung" | "aktiv" | "gesperrt";
  /** ms seit 1970 */
  linkBis: number | null;
  /** Der Mieter hat einen zweiten Faktor eingerichtet. */
  zweiterFaktor?: boolean;
}

/**
 * Knopf „Einladungslink erzeugen“ bzw. „Passwort zurücksetzen“. Hat der Mieter einen zweiten Faktor, fragt beim
 * Zurücksetzen erst ein Dialog nach, ob er zugleich entfernt werden soll (nur für Mieter-Konten, nur Administratoren).
 */
export function LinkErzeugen({
  mieterId,
  beschriftung,
  zweiterFaktor = false,
}: {
  mieterId: string;
  beschriftung: string;
  zweiterFaktor?: boolean;
}) {
  const [zustand, ausloesen, laeuft] = useActionState<LinkErgebnis, FormData>(erzeugeEinladungAktion, START);
  const [geschlossen, setGeschlossen] = useState<LinkErgebnis | null>(null);
  const [rueckfrage, setRueckfrage] = useState(false);
  const url = zustand.status === "link" ? `${zustand.basis ?? window.location.origin}${zustand.pfad}` : "";
  const zeigen = zustand.status === "link" && geschlossen !== zustand;
  const absenden = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const daten = new FormData(e.currentTarget);
    setRueckfrage(false);
    startTransition(() => ausloesen(daten));
  };
  return (
    <>
      {zweiterFaktor ? (
        <Button variante="sekundaer" groesse="klein" disabled={laeuft} onClick={() => setRueckfrage(true)}>
          <KeyRound aria-hidden />
          {laeuft ? "Bitte warten …" : beschriftung}
        </Button>
      ) : (
        <form method="post" onSubmit={absenden}>
          <input type="hidden" name="mieterId" value={mieterId} />
          <Button type="submit" variante="sekundaer" groesse="klein" disabled={laeuft}>
            <KeyRound aria-hidden />
            {laeuft ? "Bitte warten …" : beschriftung}
          </Button>
        </form>
      )}
      {zweiterFaktor && (
        <Dialog offen={rueckfrage} onSchliessen={() => setRueckfrage(false)} titel="Passwort zurücksetzen" className="max-w-lg">
          <form method="post" onSubmit={absenden} className="flex flex-col gap-4">
            <input type="hidden" name="mieterId" value={mieterId} />
            <p className="text-sm text-gedaempft">
              Es entsteht ein neuer Link, mit dem der Mieter ein neues Passwort setzt. Ältere Links werden ungültig.
            </p>
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" name="zweitenFaktorEntfernen" value="ja" className="mt-0.5 size-4 shrink-0 accent-akzent" />
              <span>
                <span className="font-medium">Zweiten Faktor entfernen</span>
                <span className="mt-0.5 block text-xs text-gedaempft">
                  Für den Fall, dass der Mieter keinen Zugriff mehr auf seine Authenticator-App und die
                  Wiederherstellungscodes hat. Alle Sitzungen enden sofort; danach meldet er sich nur mit Passwort an
                  und kann den zweiten Faktor neu einrichten.
                </span>
              </span>
            </label>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button variante="sekundaer" onClick={() => setRueckfrage(false)}>
                Abbrechen
              </Button>
              <Button type="submit">Link erzeugen</Button>
            </div>
          </form>
        </Dialog>
      )}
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
              verschickt). Er gilt bis {formatiereZeitpunkt(zustand.laeuftAbAm)}, funktioniert einmal und macht ältere Links
              ungültig.
            </Meldung>
            <Eingabefeld
              readOnly
              aria-label="Einladungslink"
              value={url}
              className="font-mono text-xs"
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <KopierKnopf text={url} beschriftung="Link kopieren" />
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
  const bis = zugang.linkBis ? formatiereZeitpunkt(zugang.linkBis) : null;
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
            <LinkErzeugen mieterId={mieterId} beschriftung="Passwort zurücksetzen" zweiterFaktor={zugang.zweiterFaktor} />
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
        {(zugang.art === "aktiv" || zugang.art === "gesperrt") && zugang.zweiterFaktor && (
          <Rueckfrage
            mieterId={mieterId}
            knopf="Zweiten Faktor zurücksetzen"
            titel={`Zweiten Faktor von ${name} zurücksetzen?`}
            text="Nur wenn der Mieter selbst darum bittet, etwa weil Authenticator-App und Wiederherstellungscodes weg sind. Bitte prüfen Sie vorher, dass die Anfrage wirklich von ihm kommt: Danach genügt sein Passwort, bis er unter „Konto“ einen neuen zweiten Faktor einrichtet. Das Passwort bleibt gleich. Er wird überall abgemeldet und schaltet Mitteilungen aufs Gerät neu ein."
            aktion={setzeZweitenFaktorZurueckAktion}
            gefahr
          />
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
