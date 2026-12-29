// Karte „Neueste E-Mails“ der Übersicht; entfällt, solange es keine gibt (Postfach verbinden: Einstellungen und Hilfe).

import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { ZeilenLink } from "@/components/ui/verweis";
import { AlleLink, KURZE_KARTE } from "@/components/uebersicht/kurze-karte";
import type { neuesteEmails } from "@/server/dienste/emails";
import { absenderAnzeige, emailZuordnung, ZEITPUNKT } from "./anzeige";

export function NeuesteEmailsKarte({ mails }: { mails: Awaited<ReturnType<typeof neuesteEmails>> }) {
  if (mails.eintraege.length === 0) return null;
  return (
    <Karte>
      <KarteKopf titel="Neueste E-Mails" beschreibung={mails.nichtZugeordnet > 0 ? `${mails.nichtZugeordnet} ohne Ort` : undefined} aktionen={<AlleLink href="/postfach" text="Postfach" />} />
      <ul className={KURZE_KARTE}>
        {mails.eintraege.map((e) => {
          const ort = emailZuordnung(e);
          return (
            <li key={e.id}>
              <ZeilenLink art="zeile" href={`/postfach/${e.id}`}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{e.betreff || "(ohne Betreff)"}</span>
                  <span className="block truncate text-xs text-gedaempft">
                    {ZEITPUNKT.format(e.datum)} · {absenderAnzeige(e.von)}
                    {ort && ` · ${ort.text}`}
                  </span>
                </span>
                {!ort && <Abzeichen ton="warnung">nicht zugeordnet</Abzeichen>}
              </ZeilenLink>
            </li>
          );
        })}
      </ul>
    </Karte>
  );
}
