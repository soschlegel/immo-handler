import { aenderePasswortAktion, brichTotpAbAktion, schalteTotpAbAktion, starteTotpAktion } from "@/app/(auth)/konto-aktionen";
import { DatenFormular } from "@/components/formular/daten-formular";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereDatum } from "@/lib/datum";
import { PASSWORT_MIN } from "@/server/anmeldung/passwort";
import type { KontoStand } from "@/server/dienste/konto";
import { TotpBestaetigen } from "./totp-bestaetigen";

/** Geheimnis in Vierergruppen zum Abtippen. */
function gruppiert(geheimnis: string): string {
  return geheimnis.replace(/(.{4})/g, "$1 ").trim();
}

export function ZweiterFaktorKarte({ stand }: { stand: KontoStand }) {
  return (
    <Karte className="self-start">
      <KarteKopf
        titel="Zweiter Faktor"
        aktionen={stand.totpAktiv ? <Abzeichen ton="erfolg">aktiv</Abzeichen> : <Abzeichen>aus</Abzeichen>}
      />
      <KarteInhalt className="space-y-4 text-sm leading-relaxed">
        {stand.totpAktiv ? (
          <>
            <p>
              Eingerichtet am {formatiereDatum(stand.totpAktivSeit)}. Bei jeder Anmeldung fragt die Seite zusätzlich nach
              dem Code aus Ihrer Authenticator-App. Unbenutzte Wiederherstellungscodes: {stand.offeneCodes}.
            </p>
            <FormularDialog
              knopf="Zweiten Faktor abschalten"
              titel="Zweiten Faktor abschalten?"
              aktion={schalteTotpAbAktion}
              felder={[
                {
                  name: "code",
                  beschriftung: "Code aus der App oder Wiederherstellungscode",
                  pflicht: true,
                  breit: true,
                  autoVervollstaendigen: "one-time-code",
                },
              ]}
              absenden="Abschalten"
              absendenVariante="gefahr"
            />
          </>
        ) : stand.einrichtung ? (
          <>
            <ol className="list-decimal space-y-2 pl-5">
              <li>Authenticator-App öffnen (z. B. Aegis, Google Authenticator, 1Password) und den QR-Code scannen.</li>
              <li>Den angezeigten 6-stelligen Code unten eingeben.</li>
            </ol>
            <div className="flex flex-col items-start gap-4 sm:flex-row">
              <div
                className="w-44 shrink-0 overflow-hidden rounded-lg border border-rand bg-white p-1"
                role="img"
                aria-label="QR-Code zum Einrichten der Authenticator-App"
                // SVG entsteht auf dem Server aus der eigenen otpauth-Adresse (keine fremden Daten).
                dangerouslySetInnerHTML={{ __html: stand.einrichtung.qrSvg }}
              />
              <div className="min-w-0 text-xs text-gedaempft">
                <p>Ohne Kamera: In der App „Schlüssel eingeben“ wählen und diesen Schlüssel eintragen (zeitbasiert, 6 Stellen, 30 Sekunden):</p>
                <p className="mt-2 font-mono text-sm break-all text-text">{gruppiert(stand.einrichtung.geheimnis)}</p>
              </div>
            </div>
            <TotpBestaetigen />
            <DatenFormular aktion={brichTotpAbAktion} felder={[]} absenden="Einrichtung abbrechen" absendenVariante="geist" />
          </>
        ) : (
          <>
            <p>
              Schützt Ihr Konto zusätzlich zum {stand.passwort ? "Passwort" : "Anmeldeanbieter"}: Nach der Anmeldung
              fragt die Seite nach einem 6-stelligen Code aus einer Authenticator-App auf Ihrem Telefon.
            </p>
            <DatenFormular aktion={starteTotpAktion} felder={[]} absenden="Zweiten Faktor einrichten" />
          </>
        )}
      </KarteInhalt>
    </Karte>
  );
}

export function PasswortKarte() {
  return (
    <Karte className="self-start">
      <KarteKopf titel="Passwort ändern" />
      <KarteInhalt className="space-y-3 text-sm">
        <p className="text-gedaempft">Nach dem Ändern werden alle anderen angemeldeten Geräte abgemeldet.</p>
        <DatenFormular
          aktion={aenderePasswortAktion}
          felder={[
            { name: "alt", beschriftung: "Bisheriges Passwort", typ: "passwort", pflicht: true, breit: true, autoVervollstaendigen: "current-password" },
            {
              name: "neu",
              beschriftung: "Neues Passwort",
              typ: "passwort",
              pflicht: true,
              breit: true,
              autoVervollstaendigen: "new-password",
              hinweis: `Mindestens ${PASSWORT_MIN} Zeichen.`,
            },
            { name: "wiederholung", beschriftung: "Neues Passwort wiederholen", typ: "passwort", pflicht: true, breit: true, autoVervollstaendigen: "new-password" },
          ]}
          absenden="Passwort ändern"
        />
      </KarteInhalt>
    </Karte>
  );
}
