import { Mail, Plug } from "lucide-react";
import { setzeImportzeitraumAktion, trenneGmailAktion } from "@/app/(app)/einstellungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import type { GmailVerbindungAnsicht, GmailZustand } from "@/server/dienste/gmail-verbindung";
import { IMPORT_ZEITRAEUME } from "@/server/dienste/gmail-verbindung";
import { GmailAbrufKnopf } from "./gmail-knoepfe";

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });

/** Feste Texte für das Ergebnis des Verbindens (Kennung aus dem Abfrageteil; nichts von außen wird angezeigt). */
export const GMAIL_MELDUNGEN: Record<string, { ton: "hinweis" | "fehler"; text: string }> = {
  verbunden: { ton: "hinweis", text: "Gmail ist verbunden. Der erste Abruf läuft im Hintergrund (Worker)." },
  getrennt: { ton: "hinweis", text: "Gmail ist getrennt; der Zugriff wurde bei Google widerrufen. E-Mails und Dokumente bleiben." },
  "getrennt-ohne-widerruf": {
    ton: "fehler",
    text: "Gmail ist getrennt, aber der Widerruf bei Google hat nicht geklappt. Bitte im Google-Konto unter Sicherheit › Drittanbieter-Zugriff den Zugriff der App entfernen.",
  },
  abgelehnt: { ton: "fehler", text: "Die Zustimmung bei Google wurde nicht erteilt." },
  cookie: { ton: "fehler", text: "Das Verbinden wurde nicht hier gestartet oder schon abgeschlossen. Bitte erneut „Gmail verbinden“ wählen." },
  abgelaufen: { ton: "fehler", text: "Das Verbinden hat zu lange gedauert. Bitte erneut „Gmail verbinden“ wählen." },
  nutzer: { ton: "fehler", text: "Das Verbinden wurde von einer anderen Person gestartet." },
  state: { ton: "fehler", text: "Die Antwort von Google passt nicht zum gestarteten Verbinden (state)." },
  code: { ton: "fehler", text: "Google hat keinen Code geliefert." },
  google: { ton: "fehler", text: "Google hat das Verbinden abgelehnt. Einzelheiten stehen im Server-Log." },
  erreichbar: { ton: "fehler", text: "Google war nicht erreichbar. Bitte später erneut versuchen." },
  verboten: { ton: "fehler", text: "Nur Administratoren dürfen Gmail verbinden." },
  anmelden: { ton: "fehler", text: "Die Sitzung war abgelaufen. Bitte anmelden und erneut verbinden." },
  fehler: { ton: "fehler", text: "Das Verbinden hat nicht geklappt." },
};

function zeitraumText(monate: number | null): string {
  return IMPORT_ZEITRAEUME.find((z) => z.monate === monate)?.text ?? `${monate} Monate`;
}

function ergebnisText(v: GmailVerbindungAnsicht): string | null {
  const e = v.letztesErgebnis;
  if (!e) return null;
  const teile = [`${e.neu ?? 0} neu`, `${e.vorhanden ?? 0} schon vorhanden`];
  if (e.anhaengeUebersprungen) teile.push(`${e.anhaengeUebersprungen} Anhang/Anhänge übersprungen`);
  if (e.vollstaendig === false) teile.push("Rest folgt im nächsten Lauf");
  return teile.join(", ");
}

function VerbindenKnopf({ text, primaer }: { text: string; primaer?: boolean }) {
  return (
    <form method="post" action="/api/gmail/verbinden">
      <button type="submit" className={buttonKlassen(primaer ? "primaer" : "sekundaer", "klein")}>
        <Plug aria-hidden />
        {text}
      </button>
    </form>
  );
}

function Verbindung({ v }: { v: GmailVerbindungAnsicht }) {
  return (
    <li className="flex flex-col gap-4 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium break-all">{v.adresse}</span>
            {v.neuVerbindenNoetig ? <Abzeichen ton="fehler">neu verbinden nötig</Abzeichen> : <Abzeichen ton="erfolg">verbunden</Abzeichen>}
            {v.abrufGeplant && !v.neuVerbindenNoetig && <Abzeichen ton="akzent">Abruf geplant</Abzeichen>}
          </div>
          <div className="mt-0.5 text-sm text-gedaempft">verbunden von {v.nutzer} · nur lesend</div>
        </div>
        <div className="flex flex-wrap items-start gap-1">
          {v.neuVerbindenNoetig && v.eigene && <VerbindenKnopf text="Neu verbinden" primaer />}
          <GmailAbrufKnopf id={v.id} deaktiviert={v.neuVerbindenNoetig} />
          <FormularDialog
            knopf="Importzeitraum"
            icon="stift"
            titel="Importzeitraum"
            beschreibung="Wie weit zurück beim ersten Abruf einer Adresse gesucht wird. Eine Änderung gilt beim nächsten Abruf für alle Adressen; schon gespeicherte Mails werden übersprungen."
            aktion={setzeImportzeitraumAktion}
            felder={[
              {
                name: "importzeitraum",
                beschriftung: "Zeitraum",
                typ: "auswahl",
                optionen: IMPORT_ZEITRAEUME.map((z) => ({ wert: z.wert, text: z.text })),
                pflicht: true,
              },
            ]}
            werte={{ importzeitraum: IMPORT_ZEITRAEUME.find((z) => z.monate === v.importMonate)?.wert ?? "12" }}
            versteckt={{ id: v.id, baseVersion: String(v.version) }}
          />
          <FormularDialog
            knopf="Trennen"
            knopfVariante="geist"
            icon="loeschen"
            titel={`Gmail ${v.adresse} trennen?`}
            aktion={trenneGmailAktion}
            felder={[]}
            versteckt={{ id: v.id }}
            absenden="Trennen"
            absendenVariante="gefahr"
            vorspann={
              <p className="text-gedaempft">
                Der Zugriff wird bei Google widerrufen und die Verbindung gelöscht. Bereits gespeicherte E-Mails und Dokumente
                bleiben erhalten.
              </p>
            }
          />
        </div>
      </div>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-xs font-medium text-gedaempft">Letzter Abruf</dt>
          <dd className="mt-0.5">{v.letzterAbrufAm ? ZEIT.format(v.letzterAbrufAm) : <span className="text-gedaempft">noch keiner</span>}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-gedaempft">Ergebnis</dt>
          <dd className="mt-0.5">{ergebnisText(v) ?? <span className="text-gedaempft">–</span>}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-gedaempft">Importzeitraum</dt>
          <dd className="mt-0.5">{zeitraumText(v.importMonate)}</dd>
        </div>
        {v.letzterFehler && (
          <div className="min-w-0 sm:col-span-2 lg:col-span-3">
            <dt className="text-xs font-medium text-gedaempft">Fehler</dt>
            <dd className="mt-0.5 text-xs font-medium break-words text-fehler">{v.letzterFehler}</dd>
          </div>
        )}
      </dl>
    </li>
  );
}

/** Abschnitt „Gmail“ in den Einstellungen (nur ADMIN). */
export function GmailAbschnittInhalt({ zustand, meldung }: { zustand: GmailZustand; meldung: string | null }) {
  const m = meldung ? GMAIL_MELDUNGEN[meldung] : undefined;
  return (
    <>
      {m && <Meldung ton={m.ton}>{m.text}</Meldung>}
      {!zustand.eingerichtet && (
        <Meldung ton="hinweis">
          Google ist auf dem Server nicht eingerichtet: Es fehlen AUTH_GOOGLE_ID und AUTH_GOOGLE_SECRET. Die Schritte
          stehen im README unter „Gmail verbinden“.
        </Meldung>
      )}
      {zustand.verbindungen.length > 0 ? (
        <Karte>
          <ul className="divide-y divide-rand">
            {zustand.verbindungen.map((v) => (
              <Verbindung key={v.id} v={v} />
            ))}
          </ul>
        </Karte>
      ) : (
        <LeererZustand
          icon={Mail}
          titel="Gmail ist nicht verbunden"
          text="Nach dem Verbinden holt der Worker alle 15 Minuten die Mails der hinterlegten Adressen – nur lesend."
          aktion={zustand.eingerichtet ? <VerbindenKnopf text="Gmail verbinden" primaer /> : undefined}
        />
      )}
      {zustand.eingerichtet && zustand.verbindungen.length > 0 && !zustand.verbindungen.some((v) => v.eigene) && (
        <div>
          <VerbindenKnopf text="Eigenes Gmail verbinden" />
        </div>
      )}
      <details className="group rounded-xl border border-rand bg-flaeche px-5 py-3 text-sm shadow-karte">
        <summary className="cursor-pointer list-none font-medium">
          Gesucht wird nach {zustand.adressen.length} {zustand.adressen.length === 1 ? "Adresse" : "Adressen"}
          <span className="ml-2 font-normal text-gedaempft group-open:hidden">anzeigen</span>
        </summary>
        {zustand.adressen.length === 0 ? (
          <p className="mt-3 text-gedaempft">
            Keine Adressen hinterlegt – dann wird nichts abgerufen. Adressen kommen aus Hausverwaltungen, Kontakten, Mietern
            und den E-Mail-Regeln im Postfach.
          </p>
        ) : (
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {zustand.adressen.map((a) => (
              <li key={a.adresse} className="min-w-0">
                <span className="font-mono text-xs break-all">{a.adresse}</span>{" "}
                <span className="text-xs text-gedaempft">({a.quellen.join(", ")})</span>
              </li>
            ))}
          </ul>
        )}
      </details>
    </>
  );
}
