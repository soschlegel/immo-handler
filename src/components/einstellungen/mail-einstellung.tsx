// Einstellungen › E-Mail-Versand (Paket „mailversand“). Das SMTP-Passwort kommt hier nie an, nur ob eines gespeichert ist.

import { MailCheck } from "lucide-react";
import { setzeMailEinstellungAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import type { MailEinstellung } from "@/server/dienste/mail-einstellung";

const SICHERHEIT_TEXT = { TLS: "TLS (meist Port 465)", STARTTLS: "STARTTLS (meist Port 587)" } as const;
const WEG_TEXT = { GMAIL: "Gmail", SMTP: "SMTP-Server" } as const;

function felder(e: MailEinstellung): FeldDefinition[] {
  const gmail = { feld: "weg", werte: ["GMAIL"] };
  const smtp = { feld: "weg", werte: ["SMTP"] };
  const waehlbar = e.postfaecher.filter((p) => p.sendenErlaubt);
  return [
    { name: "weg", beschriftung: "Versandweg", typ: "auswahl", leer: "Aus – die App sendet nichts", optionen: [{ wert: "GMAIL", text: "Gmail – über das verbundene Postfach" }, { wert: "SMTP", text: "SMTP – über einen Mailserver" }], breit: true },
    {
      name: "gmailVerbindungId",
      beschriftung: "Postfach",
      typ: "auswahl",
      leer: "Bitte wählen",
      optionen: waehlbar.map((p) => ({ wert: p.id, text: p.adresse })),
      breit: true,
      nurWenn: gmail,
      hinweis: waehlbar.length === 0 ? "Noch für kein Postfach erlaubt. Bitte zuerst unten „Senden erlauben“." : "Diese Adresse ist der Absender.",
    },
    { name: "smtpHost", beschriftung: "Server", pflicht: true, platzhalter: "smtp.example.com", nurWenn: smtp },
    { name: "smtpPort", beschriftung: "Port", typ: "zahl", pflicht: true, platzhalter: "465", nurWenn: smtp },
    { name: "smtpSicherheit", beschriftung: "Verschlüsselung", typ: "auswahl", optionen: (["TLS", "STARTTLS"] as const).map((s) => ({ wert: s, text: SICHERHEIT_TEXT[s] })), nurWenn: smtp, hinweis: "Unverschlüsselt sendet die App nicht." },
    { name: "smtpAdresse", beschriftung: "Absenderadresse", typ: "email", pflicht: true, nurWenn: smtp },
    { name: "smtpBenutzer", beschriftung: "Benutzername", autoVervollstaendigen: "off", nurWenn: smtp },
    { name: "smtpPasswort", beschriftung: "Passwort", typ: "passwort", autoVervollstaendigen: "new-password", nurWenn: smtp, hinweis: e.smtp.passwortHinterlegt ? "Gespeichert. Leer lassen, um es zu behalten." : "Wird verschlüsselt gespeichert und nie wieder angezeigt." },
    ...(e.smtp.passwortHinterlegt ? [{ name: "smtpPasswortEntfernen", beschriftung: "Gespeichertes Passwort entfernen", typ: "schalter" as const, breit: true, nurWenn: smtp }] : []),
    { name: "absenderName", beschriftung: "Absendername", hinweis: "Steht vor der Adresse, z. B. „Hausverwaltung Muster“.", breit: true },
    { name: "antwortAdresse", beschriftung: "Antworten an (optional)", typ: "email", breit: true, hinweis: "Leer = Antworten gehen an die Absenderadresse." },
  ];
}

export function MailEinstellungKarte({ e }: { e: MailEinstellung }) {
  const s = e.stand;
  return (
    <Karte data-testid="mail-einstellung">
      <KarteKopf
        titel={
          <span className="flex flex-wrap items-center gap-2">
            Versandweg
            <Abzeichen ton={s.bereit ? "erfolg" : e.weg ? "warnung" : "neutral"}>{s.bereit ? "eingerichtet" : e.weg ? "unvollständig" : "aus"}</Abzeichen>
          </span>
        }
        aktionen={
          <FormularDialog
            adresse="mailversand"
            knopf={e.weg ? "Ändern" : "Einrichten"}
            knopfVariante={e.weg ? "sekundaer" : "primaer"}
            icon="stift"
            titel="E-Mail-Versand"
            aktion={setzeMailEinstellungAktion}
            felder={felder(e)}
            werte={{
              weg: e.weg ?? "",
              gmailVerbindungId: e.gmailVerbindungId ?? "",
              smtpHost: e.smtp.host ?? "",
              smtpPort: e.smtp.port ? String(e.smtp.port) : "",
              smtpSicherheit: e.smtp.sicherheit ?? "TLS",
              smtpBenutzer: e.smtp.benutzer ?? "",
              smtpAdresse: e.smtp.adresse ?? "",
              absenderName: e.absenderName ?? "",
              antwortAdresse: e.antwortAdresse ?? "",
            }}
            versteckt={{ baseVersion: String(e.version) }}
          />
        }
      />
      <KarteInhalt className="flex flex-col gap-4">
        {!s.bereit && <p className="text-sm text-gedaempft">{s.grund}</p>}
        {e.weg && (
          <Datenliste
            eintraege={[
              { titel: "Weg", wert: WEG_TEXT[e.weg] },
              { titel: "Absender", wert: s.bereit ? `${s.absender.name ? `${s.absender.name} · ` : ""}${s.absender.adresse}` : null, breit: true },
              ...(e.weg === "SMTP"
                ? [
                    { titel: "Server", wert: e.smtp.host && `${e.smtp.host}:${e.smtp.port}` },
                    { titel: "Verschlüsselung", wert: e.smtp.sicherheit },
                    { titel: "Anmeldung", wert: e.smtp.benutzer ? `${e.smtp.benutzer}, Passwort ${e.smtp.passwortHinterlegt ? "gespeichert" : "fehlt"}` : "ohne" },
                  ]
                : []),
              { titel: "Antworten an", wert: e.antwortAdresse ?? "Absenderadresse" },
            ]}
          />
        )}
      </KarteInhalt>
    </Karte>
  );
}

/** Der eigene Schritt „Senden erlauben“: erneute Zustimmung bei Google für das eigene, schon verbundene Postfach. */
export function SendenErlauben({ e }: { e: MailEinstellung }) {
  if (e.postfaecher.length === 0) {
    return (
      <Meldung ton="hinweis">
        Es ist kein Gmail-Postfach verbunden. <Verweis imText href="/einstellungen/automatik#gmail">Gmail verbinden</Verweis>
      </Meldung>
    );
  }
  return (
    <Karte>
      <ul className="divide-y divide-rand">
        {e.postfaecher.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-medium break-all">{p.adresse}</span>
              <Abzeichen ton={p.sendenErlaubt ? "erfolg" : "neutral"}>{p.sendenErlaubt ? "Senden erlaubt" : "nur lesend"}</Abzeichen>
            </span>
            {p.sendenErlaubt ? null : p.eigene ? (
              <form method="post" action="/api/gmail/verbinden">
                <input type="hidden" name="senden" value="ja" />
                <button type="submit" className={buttonKlassen("sekundaer", "klein")}>
                  <MailCheck aria-hidden />
                  Senden erlauben
                </button>
              </form>
            ) : (
              <span className="text-gedaempft">Erlauben kann es nur, wer das Postfach verbunden hat.</span>
            )}
          </li>
        ))}
      </ul>
    </Karte>
  );
}
