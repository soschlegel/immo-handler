// Versandwege eines Eigentümers (Paket „mailversand“): anlegen, ändern, löschen, Testnachricht. Nur für Personen, die ihn verwalten. Das
// SMTP-Passwort kommt hier nie an, nur ob eines gespeichert ist.

import { aendereVersandwegAktion, legeVersandwegAnAktion, loescheVersandwegAktion } from "@/app/(app)/eigentuemer/aktionen";
import { sendeTestnachrichtAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { MailKnopf } from "@/components/mail/mail-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { formularName } from "@/lib/formular/adresse";
import { MAIL_WEG_TEXT } from "@/lib/mail/regeln";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { holeVersandwege, type VersandwegAnsicht, type Versandwege } from "@/server/dienste/versandwege";

const GEMEINSAM: FeldDefinition[] = [
  { name: "absenderName", beschriftung: "Absendername", hinweis: "Steht vor der Adresse, z. B. „Hausverwaltung Muster“.", breit: true },
  { name: "antwortAdresse", beschriftung: "Antworten an (optional)", typ: "email", breit: true, hinweis: "Leer = Antworten gehen an die Absenderadresse." },
];
const BEZEICHNUNG: FeldDefinition = { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true, breit: true, platzhalter: "z. B. SMTP Verwaltung", hinweis: "Unter diesem Namen wählen Sie den Weg beim Senden." };

function smtpFelder(hinterlegt: boolean, nurWenn?: FeldDefinition["nurWenn"]): FeldDefinition[] {
  return [
    { name: "smtpHost", beschriftung: "Server", pflicht: true, platzhalter: "smtp.example.com", nurWenn },
    { name: "smtpPort", beschriftung: "Port", typ: "zahl", pflicht: true, platzhalter: "465", nurWenn },
    { name: "smtpSicherheit", beschriftung: "Verschlüsselung", typ: "auswahl", nurWenn, optionen: [{ wert: "TLS", text: "TLS (meist Port 465)" }, { wert: "STARTTLS", text: "STARTTLS (meist Port 587)" }], hinweis: "Unverschlüsselt sendet die App nicht." },
    { name: "smtpAdresse", beschriftung: "Absenderadresse", typ: "email", pflicht: true, nurWenn },
    { name: "smtpBenutzer", beschriftung: "Benutzername", autoVervollstaendigen: "off", nurWenn },
    { name: "smtpPasswort", beschriftung: "Passwort", typ: "passwort", autoVervollstaendigen: "new-password", nurWenn, hinweis: hinterlegt ? "Gespeichert. Leer lassen, um es zu behalten." : "Wird verschlüsselt gespeichert und nie wieder angezeigt." },
    ...(hinterlegt ? [{ name: "smtpPasswortEntfernen", beschriftung: "Gespeichertes Passwort entfernen", typ: "schalter" as const, breit: true, nurWenn }] : []),
  ];
}

function anlegenFelder(postfach: Versandwege["eigenesPostfach"]): FeldDefinition[] {
  return [
    BEZEICHNUNG,
    {
      name: "art",
      beschriftung: "Art",
      typ: "auswahl",
      breit: true,
      optionen: [{ wert: "SMTP", text: "SMTP – über einen Mailserver" }, ...(postfach?.bereit ? [{ wert: "GMAIL", text: `Gmail – mein Postfach ${postfach.adresse}` }] : [])],
      hinweis: postfach?.bereit ? "Über Ihr Gmail-Postfach senden nur Sie selbst; andere sehen diesen Weg nicht zur Auswahl." : undefined,
    },
    ...smtpFelder(false, { feld: "art", werte: ["SMTP"] }),
    ...GEMEINSAM,
  ];
}

function Weg({ w, testAn }: { w: VersandwegAnsicht; testAn: string }) {
  return (
    <li className="flex flex-col gap-2.5 px-5 py-4 text-sm" data-versandweg={w.bezeichnung}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium break-words">{w.bezeichnung}</span>
        <Abzeichen>{MAIL_WEG_TEXT[w.art]}</Abzeichen>
        {!w.aktiv ? <Abzeichen>ausgeschaltet</Abzeichen> : w.hindernis ? <Abzeichen ton="warnung">nicht nutzbar</Abzeichen> : <Abzeichen ton="erfolg">nutzbar</Abzeichen>}
      </div>
      <div className="text-gedaempft">
        <p className="break-words">{w.absenderName ? `${w.absenderName} <${w.adresse}>` : w.adresse}</p>
        {w.antwortAn && <p className="break-words">Antworten an {w.antwortAn}</p>}
        {w.smtp && (
          <p className="break-words">
            {w.smtp.host}:{w.smtp.port}, {w.smtp.sicherheit}
            {w.smtp.benutzer && `, ${w.smtp.benutzer}`}, {w.smtp.passwortHinterlegt ? "Passwort gespeichert" : "ohne Passwort"}
          </p>
        )}
        {w.art === "GMAIL" && <p>{w.fremd ? `Nur ${w.person} sendet über dieses Postfach.` : "Nur Sie senden über dieses Postfach."}</p>}
      </div>
      {w.aktiv && w.hindernis && <p className="lesebreite font-medium text-warnung">Nicht nutzbar: {w.hindernis}.</p>}
      <div className="flex flex-wrap items-start gap-2">
        {!w.fremd && !w.hindernis && <MailKnopf aktion={sendeTestnachrichtAktion} versteckt={{ versandwegId: w.id }} text="Testnachricht an mich" laeuftText="Wird gesendet …" senden okText={`Gesendet an ${testAn}. Bitte im Posteingang nachsehen, auch im Spam-Ordner.`} />}
        {!w.fremd && (
          <FormularDialog
            adresse={formularName("versandweg", w.id)}
            mindestens="mittel"
            knopf="Bearbeiten"
            icon="stift"
            titel="Versandweg bearbeiten"
            aktion={aendereVersandwegAktion}
            felder={[BEZEICHNUNG, ...(w.smtp ? smtpFelder(w.smtp.passwortHinterlegt) : []), ...GEMEINSAM, { name: "aktiv", beschriftung: "Zum Senden verwenden", typ: "schalter", breit: true, hinweis: "Ohne Haken bleibt der Weg gespeichert, steht aber nicht zur Wahl." }]}
            werte={{
              bezeichnung: w.bezeichnung,
              absenderName: w.absenderName ?? "",
              antwortAdresse: w.antwortAn ?? "",
              aktiv: w.aktiv ? "ja" : "nein",
              ...(w.smtp && { smtpHost: w.smtp.host, smtpPort: String(w.smtp.port), smtpSicherheit: w.smtp.sicherheit, smtpAdresse: w.adresse, smtpBenutzer: w.smtp.benutzer ?? "" }),
            }}
            versteckt={{ id: w.id, baseVersion: String(w.version) }}
          />
        )}
        <LoeschenDialog aktion={loescheVersandwegAktion} id={w.id} was="Versandweg" text="Gesendete E-Mails behalten ihre Angaben. Entwürfe mit diesem Weg brauchen einen anderen; Objekte, an denen er Standard ist, zeigen einen Hinweis." />
      </div>
    </li>
  );
}

export async function VersandwegeKarte({ akteur, eigentuemerId }: { akteur: Akteur; eigentuemerId: string }) {
  const v = await holeVersandwege(akteur, eigentuemerId);
  if (!v) return null;
  return (
    <Karte id="versandwege" className="scroll-mt-20 self-start" data-testid="versandwege">
      <KarteKopf
        titel="Versandwege"
        beschreibung="Worüber E-Mails zu den Objekten dieses Eigentümers hinausgehen. Gesendet wird nur nach Vorschau und Klick."
        aktionen={<FormularDialog adresse="versandweg-neu" knopf="Anlegen" icon="plus" titel="Versandweg anlegen" aktion={legeVersandwegAnAktion} felder={anlegenFelder(v.eigenesPostfach)} werte={{ art: "SMTP", smtpSicherheit: "TLS" }} versteckt={{ eigentuemerId }} absenden="Anlegen" />}
      />
      {v.wege.length === 0 ? (
        <KarteInhalt className="text-sm text-gedaempft">Noch keiner. Ohne Versandweg lässt sich zu diesen Objekten nichts per E-Mail senden.</KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand">
          {v.wege.map((w) => (
            <Weg key={w.id} w={w} testAn={v.testAn} />
          ))}
        </ul>
      )}
      {!v.eigenesPostfach?.bereit && (
        <p className="border-t border-rand px-5 py-3 text-xs text-gedaempft">
          Auch Ihr eigenes Gmail-Postfach kann ein Versandweg sein: dafür unter{" "}
          <Verweis imText href={darfVerwalten(akteur) ? "/einstellungen/automatik#gmail" : "/konto#gmail"}>{darfVerwalten(akteur) ? "Einstellungen › Automatik › Gmail" : "Konto › Gmail"}</Verweis>{" "}
          {v.eigenesPostfach ? "„Senden erlauben“ wählen." : "verbinden und „Senden erlauben“ wählen."}
        </p>
      )}
    </Karte>
  );
}
