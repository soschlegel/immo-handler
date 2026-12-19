import { History, KeyRound, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { KeyAnlegen, KeyWiderrufen, KopierKnopf } from "@/components/einstellungen/api-keys";
import { GmailAbschnittInhalt } from "@/components/einstellungen/gmail-abschnitt";
import { KiEndpunktListe } from "@/components/einstellungen/ki-abschnitt";
import { KiEndpunktDialog } from "@/components/einstellungen/ki-endpunkte";
import { PersonEinladen, PersonenTabelle } from "@/components/einstellungen/personen";
import { BetreiberHinweis, VermieterListe, VermieterZustand } from "@/components/einstellungen/vermieter-abschnitt";
import { AppInstallation } from "@/components/pwa/app-installation";
import { Meldung } from "@/components/ui/meldung";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { akteurFuerSeite } from "@/server/access/akteur";
import { listeApiKeys, MAX_AKTIVE_KEYS } from "@/server/dienste/api-keys";
import { gmailZustand } from "@/server/dienste/gmail-verbindung";
import { kiZustand, listeKiEndpunkte } from "@/server/dienste/ki-endpunkte";
import { listePersonen } from "@/server/dienste/nutzer";
import { listeVermieterangaben, vermieterZustand } from "@/server/dienste/vermieterangaben";
import { listeWohnobjekte } from "@/server/dienste/wohnobjekte";
import { keyStatus, type KeyStatus } from "@/server/schnittstellen/key-format";

export const metadata: Metadata = { title: "Einstellungen" };

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });
const TAG = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium" });

const STATUS: Record<KeyStatus, { text: string; ton: AbzeichenTon }> = {
  aktiv: { text: "Aktiv", ton: "erfolg" },
  abgelaufen: { text: "Abgelaufen", ton: "warnung" },
  widerrufen: { text: "Widerrufen", ton: "neutral" },
};

/** Öffentliche Adresse der App: AUTH_URL, sonst aus der Anfrage. */
async function basisAdresse(): Promise<string> {
  if (process.env.AUTH_URL) return process.env.AUTH_URL.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function Abschnitt({
  titel,
  beschreibung,
  aktionen,
  children,
  id,
}: {
  titel: string;
  beschreibung: ReactNode;
  aktionen?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">{titel}</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-gedaempft">{beschreibung}</p>
        </div>
        {aktionen && <div className="shrink-0">{aktionen}</div>}
      </div>
      {children}
    </section>
  );
}

function Codeblock({ titel, code }: { titel: string; code: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{titel}</h3>
        <KopierKnopf text={code} />
      </div>
      <pre className="overflow-x-auto rounded-lg border border-rand bg-flaeche-2/60 px-3.5 py-3 font-mono text-xs leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

export default async function EinstellungenSeite({ searchParams }: PageProps<"/einstellungen">) {
  const akteur = await akteurFuerSeite();
  const { gmail: gmailMeldung } = await searchParams;
  // Verwaltung nur in der Web-Sitzung als ADMIN (Dienste prüfen das ebenfalls).
  const istAdmin = akteur.art === "sitzung" && akteur.nutzer.rolle === "ADMIN";
  const [keys, basis, personen, kiEndpunkte, ki, gmail, vermieter, objekte, vermieterStand] = await Promise.all([
    listeApiKeys(akteur),
    basisAdresse(),
    istAdmin ? listePersonen(akteur) : null,
    istAdmin ? listeKiEndpunkte(akteur) : null,
    istAdmin ? kiZustand(akteur) : null,
    istAdmin ? gmailZustand(akteur) : null,
    istAdmin ? listeVermieterangaben(akteur) : null,
    istAdmin ? listeWohnobjekte(akteur) : null,
    vermieterZustand(akteur),
  ]);
  const jetzt = new Date();
  const mcpAdresse = `${basis}/api/mcp`;

  const curl = `curl -H "Authorization: Bearer immo_…" \\\n  ${basis}/api/v1/wohnobjekte`;
  const mcpKonfiguration = JSON.stringify(
    { mcpServers: { immo: { type: "http", url: mcpAdresse, headers: { Authorization: "Bearer immo_…" } } } },
    null,
    2,
  );

  return (
    <>
      <Seitenkopf
        titel="Einstellungen"
        beschreibung={
          istAdmin
            ? "API-Keys für Programme und KI-Assistenten, Personen, Gmail, KI-Auswertung, App-Installation und AuditLog."
            : "API-Keys für Programme und KI-Assistenten, Vermieter und App-Installation."
        }
      />
      <div className="flex flex-col gap-10">
        <Abschnitt
          titel="API-Keys"
          beschreibung={
            istAdmin
              ? `Als Administrator sehen und widerrufen Sie die Keys aller Personen. Höchstens ${MAX_AKTIVE_KEYS} aktive Keys je Person.`
              : `Ein Key handelt in Ihrem Namen, höchstens mit Ihren Rechten. Höchstens ${MAX_AKTIVE_KEYS} aktive Keys.`
          }
          // Immer an derselben Stelle: sonst verschwindet der Dialog mit dem neuen Key beim Neuladen der Seite,
          // wenn der erste Key angelegt wird (Leerer Zustand → Tabelle).
          aktionen={<KeyAnlegen primaer={keys.length === 0} />}
        >
          {keys.length === 0 ? (
            <LeererZustand
              icon={KeyRound}
              titel="Noch kein API-Key"
              text="Mit einem Key lesen Programme und KI-Assistenten den Bestand; mit Schreibrecht legen sie auch an und ändern."
            />
          ) : (
            <Tabelle>
              <TabellenKopf>
                <tr>
                  <KopfZelle>Name</KopfZelle>
                  <KopfZelle className="hidden sm:table-cell">Rechte</KopfZelle>
                  <KopfZelle className="hidden md:table-cell">Angelegt</KopfZelle>
                  <KopfZelle className="hidden md:table-cell">Läuft ab</KopfZelle>
                  <KopfZelle className="hidden lg:table-cell">Zuletzt genutzt</KopfZelle>
                  <KopfZelle>Status</KopfZelle>
                  <KopfZelle>
                    <span className="sr-only">Aktionen</span>
                  </KopfZelle>
                </tr>
              </TabellenKopf>
              <TabellenRumpf>
                {keys.map((k) => {
                  const status = keyStatus(k, jetzt);
                  const fremd = k.nutzerId !== akteur.nutzer.id;
                  const rechte = k.scope === "WRITE" ? "Schreiben" : "Lesen";
                  return (
                    <Zeile key={k.id}>
                      <Zelle>
                        <div className="font-medium">{k.name}</div>
                        <div className="font-mono text-xs text-gedaempft">{k.praefix}…</div>
                        <div className="text-xs text-gedaempft sm:hidden">{rechte}</div>
                        {fremd && <div className="text-xs text-gedaempft">{k.nutzer.name ?? k.nutzer.email}</div>}
                      </Zelle>
                      <Zelle className="hidden sm:table-cell">
                        <Abzeichen ton={k.scope === "WRITE" ? "akzent" : "neutral"}>{rechte}</Abzeichen>
                      </Zelle>
                      <Zelle className="hidden whitespace-nowrap text-gedaempft md:table-cell">
                        {TAG.format(k.erstelltAm)}
                      </Zelle>
                      <Zelle className="hidden whitespace-nowrap text-gedaempft md:table-cell">
                        {k.laeuftAbAm ? TAG.format(new Date(k.laeuftAbAm.getTime() - 1)) : "nie"}
                      </Zelle>
                      <Zelle className="hidden whitespace-nowrap text-gedaempft lg:table-cell">
                        {k.zuletztGenutztAm ? ZEIT.format(k.zuletztGenutztAm) : "noch nie"}
                      </Zelle>
                      <Zelle>
                        <Abzeichen ton={STATUS[status].ton}>{STATUS[status].text}</Abzeichen>
                      </Zelle>
                      <Zelle rechts>{status !== "widerrufen" && <KeyWiderrufen id={k.id} name={k.name} />}</Zelle>
                    </Zeile>
                  );
                })}
              </TabellenRumpf>
            </Tabelle>
          )}
        </Abschnitt>

        <Abschnitt
          titel="Verbinden"
          beschreibung={
            <>
              Den Key bei jeder Anfrage als <code className="font-mono text-xs">Authorization: Bearer …</code> mitschicken.
              Mehr dazu in der{" "}
              <Link href="/hilfe" className="underline underline-offset-4 hover:text-akzent">
                Hilfe
              </Link>
              .
            </>
          }
        >
          <Karte>
            <KarteInhalt className="grid gap-5">
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">MCP-Adresse (Streamable HTTP)</h3>
                  <KopierKnopf text={mcpAdresse} />
                </div>
                <p className="truncate rounded-lg border border-rand bg-flaeche-2/60 px-3.5 py-2.5 font-mono text-xs">
                  {mcpAdresse}
                </p>
              </div>
              <Codeblock titel="REST-Beispiel (curl)" code={curl} />
              <Codeblock titel="MCP-Konfiguration (z. B. .mcp.json für Claude Code)" code={mcpKonfiguration} />
            </KarteInhalt>
          </Karte>
        </Abschnitt>

        {personen && (
          <Abschnitt
            titel="Personen und Einladungen"
            beschreibung="Wer sich anmelden darf und mit welcher Rolle. Änderungen gelten sofort; Aussperren beendet alle Sitzungen und widerruft die API-Keys der Person."
            aktionen={<PersonEinladen />}
          >
            <PersonenTabelle personen={personen} />
          </Abschnitt>
        )}

        {gmail && (
          <Abschnitt
            id="gmail"
            titel="Gmail"
            beschreibung="Ein Administrator verbindet sein Gmail-Postfach nur lesend. Abgerufen werden ausschließlich Mails der hinterlegten Adressen; andere Mails werden nie gelesen oder gespeichert. Nichts wird gesendet, markiert oder gelöscht."
          >
            <GmailAbschnittInhalt zustand={gmail} meldung={typeof gmailMeldung === "string" ? gmailMeldung : null} />
          </Abschnitt>
        )}

        {kiEndpunkte && ki && (
          <Abschnitt
            titel="KI"
            beschreibung="Welche KI Dokumente auswertet: Anthropic mit API-Key oder ein lokales bzw. anderes Modell über eine OpenAI-kompatible Adresse (Ollama, LM Studio). Höchstens ein Endpunkt ist aktiv."
            aktionen={<KiEndpunktDialog primaer={kiEndpunkte.length === 0} />}
          >
            <Meldung ton="hinweis">
              {ki.satz}
              {ki.quelle === "umgebung" && (
                <span className="mt-0.5 block text-xs font-normal">
                  Gilt, solange hier kein Endpunkt eingerichtet ist (ANTHROPIC_API_KEY und ANTHROPIC_MODEL auf dem Server).
                </span>
              )}
            </Meldung>
            {kiEndpunkte.length > 0 ? (
              <KiEndpunktListe endpunkte={kiEndpunkte} />
            ) : (
              <LeererZustand
                icon={Sparkles}
                titel="Noch kein KI-Endpunkt"
                text="Ohne Endpunkt gilt ANTHROPIC_API_KEY aus der Umgebung, falls gesetzt; sonst ist „An die KI senden“ ausgeschaltet."
              />
            )}
            <p className="max-w-3xl text-xs text-gedaempft">
              An die KI geht nur das Dokument, für das jemand „An die KI senden“ wählt – die Datei (PDF oder Bild) bzw. bei
              Endpunkten ohne Dateien der ausgelesene Text –, dazu eine feste Anweisung. Keine anderen Daten, keine
              Werkzeuge; das Ergebnis ist nur ein Vorschlag. Der API-Key wird verschlüsselt gespeichert und nie wieder
              angezeigt. Adressen im eigenen Netz und localhost sind bewusst erlaubt, weil nur Administratoren sie
              einstellen.
            </p>
          </Abschnitt>
        )}

        <Abschnitt
          id="vermieter"
          titel="Vermieter"
          beschreibung="Name, Anschrift und Bankverbindung des Vermieters für neue Mietverträge und als Betreiber für Impressum und Datenschutzerklärung. Abweichende Angaben je Wohnobjekt sind möglich."
        >
          <BetreiberHinweis admin={Boolean(vermieter)} standard={vermieter?.find((v) => v.wohnobjektId === null) ?? null} />
          {vermieter && objekte ? (
            <VermieterListe angaben={vermieter} wohnobjekte={objekte.map((o) => ({ id: o.id, name: o.name }))} />
          ) : (
            <VermieterZustand zustand={vermieterStand} />
          )}
        </Abschnitt>

        <Abschnitt
          id="app"
          titel="App"
          beschreibung={
            <>
              Die Immobilienverwaltung als App auf dem Startbildschirm oder Desktop: eigenes Symbol, eigenes Fenster.
              Anleitung für alle Geräte in der{" "}
              <Link href="/hilfe#app-installieren" className="underline underline-offset-4 hover:text-akzent">
                Hilfe
              </Link>
              .
            </>
          }
        >
          <Karte>
            <KarteInhalt>
              <AppInstallation />
            </KarteInhalt>
          </Karte>
        </Abschnitt>

        {istAdmin && (
          <Abschnitt
            titel="AuditLog"
            beschreibung="Alle Änderungen mit Zeitpunkt, Person und Kanal (Web, API-Key oder System für Hintergrundjobs). Einträge lassen sich nicht ändern oder löschen."
            aktionen={
              <Link href="/einstellungen/audit" className={buttonKlassen("sekundaer", "klein")}>
                <History aria-hidden />
                AuditLog öffnen
              </Link>
            }
          >
            {null}
          </Abschnitt>
        )}
      </div>
    </>
  );
}
