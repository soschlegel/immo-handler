// „Sie sehen: …“ auf dem Konto für Personen mit eingeschränkter Sicht (Paket „zugang“).

import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { ZeilenLink } from "@/components/ui/verweis";
import { SICHT_TEXT } from "@/lib/zugang";
import { GmailAbschnittInhalt } from "@/components/einstellungen/gmail-abschnitt";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { istEingeschraenkt } from "@/server/access/sicht";
import { basisAdresse } from "@/server/basis-adresse";
import { callbackAdresse, gmailZustand } from "@/server/dienste/gmail-verbindung";
import { meinZugang } from "@/server/dienste/zugang";

export async function MeinZugangKarte({ akteur }: { akteur: Akteur }) {
  const z = await meinZugang(akteur);
  if (!z) return null;
  return (
    <Karte className="self-start">
      <KarteKopf
        titel="Ihr Zugriff"
        beschreibung={`Sie sehen nur eigene und für Sie freigegebene Objekte – ${z.zusammenfassung.replace(/^sieht/, "Sie sehen")}.`}
      />
      <ul className="divide-y divide-rand text-sm">
        {z.objekte.map((o) => (
          <li key={o.id}>
            <ZeilenLink art="zeile" href={`/wohnobjekte/${o.id}`} className="py-2.5">
              <span className="min-w-0 truncate">{o.name}</span>
              <Abzeichen ton={o.art === "eigen" ? "akzent" : "neutral"}>{SICHT_TEXT[o.art]}</Abzeichen>
            </ZeilenLink>
          </li>
        ))}
      </ul>
      <p className="px-5 py-3 text-xs text-gedaempft">Änderungen an Ihrem Zugriff nimmt ein Administrator vor.</p>
    </Karte>
  );
}

/**
 * Eigenes Gmail-Postfach (Zusatzrecht für eingeschränkte Bearbeiter mit Eigentümer, Paket „zugang“): Abgerufen wird
 * nur Post zu Adressen des eigenen Bereichs; nicht zugeordnete Mails sehen nur die Person und uneingeschränkte Personen.
 */
export async function EigenesGmailKarte({ akteur, meldung }: { akteur: Akteur; meldung: string | null }) {
  if (!istEingeschraenkt(akteur) || akteur.art !== "sitzung" || !darfSchreiben(akteur)) return null;
  const zustand = await gmailZustand(akteur).catch(() => null);
  if (!zustand) return null;
  return (
    <Karte id="gmail" className="self-start lg:col-span-2">
      <KarteKopf
        titel="Eigenes Gmail-Postfach"
        beschreibung="Nur lesend. Abgerufen werden ausschließlich Mails zu Adressen Ihrer Objekte (Hausverwaltungen, Kontakte, Mieter); Regeln gelten hier nicht. Nicht zugeordnete Mails sehen nur Sie und Personen mit uneingeschränktem Zugriff. Adressen, die Sie selbst eintragen, gelten für Postfächer anderer erst nach Bestätigung durch einen Administrator."
      />
      <div className="flex flex-col gap-4 px-5 py-4">
        <GmailAbschnittInhalt zustand={zustand} meldung={meldung} callback={callbackAdresse(await basisAdresse())} verwalter={false} />
      </div>
    </Karte>
  );
}
