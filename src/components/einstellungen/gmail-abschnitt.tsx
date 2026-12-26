import { Mail, MailCheck, Plug } from "lucide-react";
import { setzeImportzeitraumAktion, trenneGmailAktion } from "@/app/(app)/einstellungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import type { UnbestaetigteAdresse } from "@/server/dienste/email-bestaetigung";
import type { GmailVerbindungAnsicht, GmailZustand } from "@/server/dienste/gmail-verbindung";
import { IMPORT_ZEITRAEUME } from "@/server/dienste/gmail-verbindung";
import { EmailBestaetigenListe } from "./email-bestaetigen";
import { GmailAbrufKnopf } from "./gmail-knoepfe";
import { formatiereZeitpunkt } from "@/lib/datum";


/**
 * Feste Texte für das Ergebnis des Verbindens (Kennung aus dem Abfrageteil; nichts von außen wird angezeigt).
 * `{callback}` wird durch die eigene Weiterleitungs-URI ersetzt (aus AUTH_URL bzw. der Anfrage, nicht von Google).
 */
const GMAIL_MELDUNGEN: Record<string, { ton: "hinweis" | "fehler"; text: string }> = {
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
  scope: {
    ton: "fehler",
    text: "Der Lesezugriff auf Gmail wurde nicht erteilt. Bitte erneut „Gmail verbinden“ wählen und auf der Zustimmungsseite von Google das Häkchen bei „E-Mails ansehen“ setzen.",
  },
  api: {
    ton: "fehler",
    text: "Die Gmail API ist im Google-Projekt nicht aktiviert. Bitte in der Google Cloud Console im Projekt dieser App unter „APIs und Dienste“ die „Gmail API“ aktivieren, einige Minuten warten und erneut verbinden.",
  },
  "refresh-token": {
    ton: "fehler",
    text: "Google hat kein Refresh-Token geliefert (die App hatte schon Zugriff). Bitte im Google-Konto unter Sicherheit › Drittanbieter-Zugriff den Zugriff der App entfernen und erneut verbinden.",
  },
  client: {
    ton: "fehler",
    text: "Google kennt die App nicht oder das Secret passt nicht. Bitte AUTH_GOOGLE_ID und AUTH_GOOGLE_SECRET auf dem Server mit dem OAuth-Client in der Google Cloud Console vergleichen.",
  },
  weiterleitung: {
    ton: "fehler",
    text: "Die Weiterleitungs-URI ist in der Google-App nicht eingetragen. Bitte in der Google Cloud Console beim OAuth-Client „{callback}“ als autorisierte Weiterleitungs-URI eintragen (AUTH_URL muss dazu passen).",
  },
  "code-ungueltig": {
    ton: "fehler",
    text: "Google hat den Code nicht angenommen (abgelaufen oder schon benutzt). Bitte erneut „Gmail verbinden“ wählen. Bleibt es dabei, AUTH_GOOGLE_SECRET und die Weiterleitungs-URI „{callback}“ in der Google Cloud Console prüfen.",
  },
  // Paket „mailversand“: „Senden erlauben“
  "senden-erlaubt": { ton: "hinweis", text: "Google erlaubt der App jetzt das Senden aus diesem Postfach. Als Versandweg legen Sie es auf der Seite eines Eigentümers an; nutzen können es nur Sie." },
  "senden-fehlt": {
    ton: "fehler",
    text: "Das Senden wurde nicht erlaubt; der Lesezugriff bleibt wie bisher. Bitte erneut „Senden erlauben“ wählen und bei Google das Häkchen bei „E-Mails senden“ setzen.",
  },
  "anderes-konto": { ton: "fehler", text: "Bei Google wurde ein anderes Konto gewählt als das verbundene Postfach. Es hat sich nichts geändert. Bitte erneut „Senden erlauben“ und das verbundene Postfach wählen." },
  google: { ton: "fehler", text: "Google hat das Verbinden abgelehnt. Einzelheiten stehen im Server-Log." },
  erreichbar: { ton: "fehler", text: "Google war nicht erreichbar. Bitte später erneut versuchen." },
  verboten: { ton: "fehler", text: "Nur Administratoren dürfen Gmail verbinden." },
  anmelden: { ton: "fehler", text: "Die Sitzung war abgelaufen. Bitte anmelden und erneut verbinden." },
  fehler: { ton: "fehler", text: "Das Verbinden hat nicht geklappt." },
};

/** Meldungen, die Einrichtung auf dem Server betreffen: Personen ohne Verwaltungsrecht sehen nur einen allgemeinen Text. */
const NUR_FUER_VERWALTER = new Set(["scope", "api", "refresh-token", "client", "weiterleitung", "code-ungueltig", "google"]);
const MELDUNG_ALLGEMEIN = {
  ton: "fehler" as const,
  text: "Das Verbinden hat nicht geklappt. Bitte erneut versuchen; bleibt es dabei, bitte an einen Administrator wenden.",
};

function zeitraumText(monate: number | null): string {
  return IMPORT_ZEITRAEUME.find((z) => z.monate === monate)?.text ?? `${monate} Monate`;
}

function ergebnisText(v: GmailVerbindungAnsicht): string | null {
  const e = v.letztesErgebnis;
  if (!e) return null;
  const teile = [`${e.neu ?? 0} neu`, `${e.vorhanden ?? 0} schon vorhanden`];
  if (e.anhaengeUebersprungen) teile.push(`${e.anhaengeUebersprungen} Anhang/Anhänge übersprungen`);
  if (e.bilderUebersprungen) teile.push(`${e.bilderUebersprungen} eingebettete(s) Bild(er) nicht abgelegt`);
  if (e.anhaengeDoppelt) teile.push(`${e.anhaengeDoppelt} Anhang/Anhänge schon vorhanden`);
  if (e.nachrichtenUebersprungen) teile.push(`${e.nachrichtenUebersprungen} nicht lesbare Nachricht(en) übersprungen (${Object.entries(e.uebersprungenGruende ?? {}).map(([g, n]) => `${n}× ${g}`).join(", ")}; neuer Versuch nach 7 Tagen)`);
  if (e.vollstaendig === false) teile.push("Abruf wird fortgesetzt");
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
          <div className="mt-0.5 text-sm text-gedaempft">verbunden von {v.nutzer} · {v.sendenErlaubt ? "lesen und senden" : "nur lesend"}</div>
        </div>
        <div className="flex flex-wrap items-start gap-1">
          {v.neuVerbindenNoetig && v.eigene && <VerbindenKnopf text="Neu verbinden" primaer />}
          {v.eigene && !v.neuVerbindenNoetig && !v.sendenErlaubt && (
            // Paket „mailversand“: eigener Schritt mit erneuter Zustimmung bei Google; der Abruf läuft unverändert weiter
            <form method="post" action="/api/gmail/verbinden">
              <input type="hidden" name="senden" value="ja" />
              <button type="submit" className={buttonKlassen("sekundaer", "klein")}>
                <MailCheck aria-hidden />
                Senden erlauben
              </button>
            </form>
          )}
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
          <dd className="mt-0.5">{v.letzterAbrufAm ? formatiereZeitpunkt(v.letzterAbrufAm) : <span className="text-gedaempft">noch keiner</span>}</dd>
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

/**
 * Abschnitt „Gmail“ in Einstellungen › Automatik (ADMIN, `verwalter`) und auf dem Konto eingeschränkter Bearbeiter
 * (eigene Verbindung, ohne Hinweise zur Server-Einrichtung und ohne Regeln). `callback` = eigene Weiterleitungs-URI
 * für die Meldungen; `unbestaetigt` = Adressen, die auf die Bestätigung eines Administrators warten.
 */
export function GmailAbschnittInhalt({
  zustand,
  meldung,
  callback,
  verwalter = true,
  unbestaetigt = [],
}: {
  zustand: GmailZustand;
  meldung: string | null;
  callback: string;
  verwalter?: boolean;
  unbestaetigt?: UnbestaetigteAdresse[];
}) {
  const bekannt = meldung && Object.hasOwn(GMAIL_MELDUNGEN, meldung) ? GMAIL_MELDUNGEN[meldung] : undefined;
  const m = bekannt && !verwalter && NUR_FUER_VERWALTER.has(meldung as string) ? MELDUNG_ALLGEMEIN : bekannt;
  return (
    <>
      {m && <Meldung ton={m.ton}>{m.text.replaceAll("{callback}", callback)}</Meldung>}
      {!zustand.eingerichtet &&
        (verwalter ? (
          <Meldung ton="hinweis">
            Google ist auf dem Server nicht eingerichtet: Es fehlen AUTH_GOOGLE_ID und AUTH_GOOGLE_SECRET. Die Schritte
            stehen im README unter „Gmail verbinden“.
          </Meldung>
        ) : (
          <Meldung ton="hinweis">Gmail ist auf dem Server nicht eingerichtet. Bitte an einen Administrator wenden.</Meldung>
        ))}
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
      <div className="rounded-xl border border-rand bg-flaeche px-5 py-3 text-sm shadow-karte">
        <details className="group">
          <summary className="cursor-pointer list-none font-medium">
            Gesucht wird nach {zustand.adressen.length} {zustand.adressen.length === 1 ? "Adresse" : "Adressen"}
            <span className="ml-2 font-normal text-gedaempft group-open:hidden">anzeigen</span>
          </summary>
          {zustand.adressen.length === 0 ? (
            <p className="mt-3 text-gedaempft">Keine Adressen hinterlegt – dann wird nichts abgerufen.</p>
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
        {/* Sichtbar ohne Aufklappen. Regeln gibt es nur für Personen mit uneingeschränktem Zugriff. */}
        {verwalter ? (
          <p className="mt-2 max-w-3xl text-xs text-gedaempft">
            Die Adressen stammen von Mietern, Kontakten und Hausverwaltungen (deren E-Mail) und aus den Regeln im Postfach.
            Weitere Adressen oder ganze Domains legen Sie als Regel an:{" "}
            <Verweis imText href="/postfach/regeln">Postfach › Regeln</Verweis>
            . Adressen, die eine Person mit eingeschränktem Zugriff eingetragen hat, zählen erst nach Ihrer Bestätigung.
          </p>
        ) : (
          <p className="mt-2 max-w-3xl text-xs text-gedaempft">
            Die Adressen stammen von Mietern, Kontakten und Hausverwaltungen Ihrer Objekte (deren E-Mail). Weitere
            Adressen tragen Sie dort ein.
          </p>
        )}
      </div>
      {verwalter && unbestaetigt.length > 0 && <EmailBestaetigenListe adressen={unbestaetigt} />}
    </>
  );
}
