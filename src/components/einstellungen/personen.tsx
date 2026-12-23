import { KeyRound } from "lucide-react";
import Link from "next/link";
import { aendereRolleAktion, ladeEinAktion, sperreAusAktion } from "@/app/(app)/einstellungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { EinladenDialog, type EinladenAuswahl } from "@/components/einstellungen/einladen-dialog";
import { buttonKlassen } from "@/components/ui/button";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ROLLEN_BEZEICHNUNG, VERWALTER_ROLLEN } from "@/server/access/regeln";
import type { Person } from "@/server/dienste/nutzer";
import { formatiereZeitpunkt } from "@/lib/datum";


const ROLLEN_OPTIONEN = [...VERWALTER_ROLLEN].reverse().map((r) => ({ wert: r, text: ROLLEN_BEZEICHNUNG[r] }));
const ROLLE_FELD: FeldDefinition = {
  name: "rolle",
  beschriftung: "Rolle",
  typ: "auswahl",
  pflicht: true,
  optionen: ROLLEN_OPTIONEN,
  breit: true,
  hinweis: "Betrachter sehen alles, Bearbeiter legen an und ändern, Administratoren löschen und verwalten.",
};

const ANBIETER: Record<string, string> = { github: "GitHub", google: "Google" };

/** Paket „zugang“: Zugriff gleich beim Einladen festlegen; Eigentümer und Freigaben danach auf der Seite der Person. */
const ZUGRIFF_FELD: FeldDefinition = {
  name: "eingeschraenkt",
  beschriftung: "Zugriff",
  typ: "auswahl",
  optionen: [
    { wert: "nein", text: "alles" },
    { wert: "ja", text: "eingeschränkt (nur eigene und freigegebene Objekte)" },
  ],
  breit: true,
  hinweis: "Bei „eingeschränkt“ gleich hier oder später unter „Zugriff“ die Eigentümer und Freigaben wählen. Für Administratoren gilt immer „alles“.",
};

/** Knopf „Person einladen“: Adresse, Rolle, Zugriff und (Paket „einstieg2“) bei „eingeschränkt“ gleich die Zuordnung. */
export function PersonEinladen(auswahl: EinladenAuswahl) {
  return (
    <EinladenDialog
      {...auswahl}
      felder={[
        { name: "email", beschriftung: "E-Mail-Adresse", typ: "email", pflicht: true, breit: true,
          hinweis: "Die beim Anbieter bestätigte Adresse, mit der sich die Person anmeldet." },
        ROLLE_FELD,
        ZUGRIFF_FELD,
      ]}
    />
  );
}

function Aktionen({ p }: { p: Person }) {
  // ADMIN_EMAILS-Adressen und die eigene Person: keine Knöpfe (der Dienst lehnt es ohnehin ab).
  if (p.quelle === "admin-emails") return null;
  // Mieter-Konten werden am Mietverhältnis verwaltet (Zugang sperren), nie hier zu Verwaltern gemacht.
  if (p.quelle === "mieter") return <span className="text-xs text-gedaempft">am Mietverhältnis</span>;
  if (p.istSelbst) return <span className="text-xs text-gedaempft">Sie</span>;
  if (p.quelle === "keine") {
    return (
      <FormularDialog
        knopf="Freischalten"
        titel={`${p.email} wieder freischalten?`}
        aktion={ladeEinAktion}
        felder={[ROLLE_FELD]}
        werte={{ rolle: "VIEWER" }}
        versteckt={{ email: p.email }}
        absenden="Freischalten"
      />
    );
  }
  return (
    <div className="flex flex-col items-end gap-1 sm:flex-row sm:justify-end">
      {p.einladungId && (
        // Paket „einstieg2“: als Knopf wie „Rolle ändern“ (Bewertung: der Link war leicht zu übersehen)
        <Link href={`/einstellungen/zugang/${p.einladungId}`} className={buttonKlassen(p.ohneZuordnung ? "sekundaer" : "geist", "klein")}>
          <KeyRound aria-hidden />
          Zugriff
        </Link>
      )}
      <FormularDialog
        knopf="Rolle ändern"
        knopfVariante="geist"
        icon="stift"
        titel={`Rolle von ${p.email} ändern`}
        beschreibung="Die neue Rolle gilt sofort, auch in einer bereits geöffneten Sitzung und für ihre API-Keys."
        aktion={aendereRolleAktion}
        felder={[ROLLE_FELD]}
        werte={{ rolle: p.rolle ?? "VIEWER" }}
        versteckt={{ email: p.email }}
      />
      <FormularDialog
        knopf="Aussperren"
        knopfVariante="geist"
        titel={`${p.email} aussperren?`}
        aktion={sperreAusAktion}
        felder={[]}
        versteckt={{ email: p.email }}
        absenden="Aussperren"
        absendenVariante="gefahr"
        vorspann={
          <p className="text-gedaempft">
            Die Freischaltung wird entfernt, alle Sitzungen enden sofort und alle aktiven API-Keys der Person werden
            widerrufen. Ihre bisherigen Einträge im AuditLog bleiben erhalten. Später lässt sie sich wieder einladen.
          </p>
        }
      />
    </div>
  );
}

function Status({ p }: { p: Person }) {
  if (!p.rolle) return <Abzeichen ton="warnung">Ausgesperrt</Abzeichen>;
  if (p.quelle === "mieter") return <Abzeichen ton="neutral">Mieter-Konto</Abzeichen>;
  return <Abzeichen ton={p.rolle === "ADMIN" ? "akzent" : "neutral"}>{ROLLEN_BEZEICHNUNG[p.rolle]}</Abzeichen>;
}

function Anmeldung({ p }: { p: Person }) {
  if (!p.nutzerId) return <>noch nie angemeldet</>;
  const anbieter = p.quelle === "mieter" ? "Passwort" : p.anbieter.map((a) => ANBIETER[a] ?? a).join(", ");
  const zuletzt = p.letzteAnmeldung ? `zuletzt ${formatiereZeitpunkt(p.letzteAnmeldung)}` : "Anmeldung nicht erfasst";
  return <>{anbieter ? `${anbieter} · ${zuletzt}` : zuletzt}</>;
}

/** Tabelle aller Personen mit Einladung, ADMIN_EMAILS-Eintrag oder Nutzerkonto. */
export function PersonenTabelle({ personen }: { personen: Person[] }) {
  return (
    <Tabelle>
      <TabellenKopf>
        <tr>
          <KopfZelle>Person</KopfZelle>
          <KopfZelle className="hidden sm:table-cell">Rolle</KopfZelle>
          <KopfZelle className="hidden md:table-cell">Anmeldung</KopfZelle>
          <KopfZelle className="hidden lg:table-cell" rechts>
            Aktive Keys
          </KopfZelle>
          <KopfZelle className="hidden sm:table-cell">
            <span className="sr-only">Aktionen</span>
          </KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {personen.map((p) => (
          <Zeile key={p.email}>
            <Zelle className="max-w-0 sm:max-w-none">
              <div className="truncate font-medium">{p.name ?? p.email}</div>
              {p.name && <div className="truncate text-xs text-gedaempft">{p.email}</div>}
              <div className="mt-0.5 text-xs text-gedaempft md:hidden">
                <Anmeldung p={p} />
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                <span className="sm:hidden">
                  <Status p={p} />
                </span>
                {p.quelle === "admin-emails" && <Abzeichen>aus ADMIN_EMAILS</Abzeichen>}
                {p.eingeschraenkt && <Abzeichen ton="warnung">eingeschränkt</Abzeichen>}
                {p.ohneZuordnung && <Abzeichen ton="warnung">ohne Zuordnung – sieht nichts</Abzeichen>}
              </div>
              {/* Schmal: Knöpfe unter der Person statt in einer eigenen Spalte (mehr Platz für die Adresse). */}
              <div className="mt-2 flex justify-start sm:hidden [&>div]:flex-row [&>div]:items-start">
                <Aktionen p={p} />
              </div>
            </Zelle>
            <Zelle className="hidden sm:table-cell">
              <Status p={p} />
            </Zelle>
            <Zelle className="hidden text-gedaempft md:table-cell">
              <Anmeldung p={p} />
            </Zelle>
            <Zelle className="hidden text-gedaempft lg:table-cell" rechts>
              {p.aktiveKeys}
            </Zelle>
            <Zelle rechts className="hidden w-px whitespace-nowrap sm:table-cell">
              <Aktionen p={p} />
            </Zelle>
          </Zeile>
        ))}
      </TabellenRumpf>
    </Tabelle>
  );
}

