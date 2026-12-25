// Was mit einem Kontakt läuft (Kontaktkarte): je Art die neuesten Einträge mit Sprung zur vollen Liste auf derselben Seite
// (`?liste=schaeden&seite=2`). Leere Arten entfallen; ist alles leer, sagt eine Karte das.

import Link from "next/link";
import type { ReactNode } from "react";
import { ortHref } from "@/components/aufgaben/felder";
import { ortText } from "@/components/finanzen/felder";
import { STATUS_TON as SCHADEN_TON } from "@/components/schaeden/felder";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { STATUS_BEZEICHNUNG as AUFGABE_TEXT } from "@/lib/aufgaben";
import { formatiereDatum } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { euroText } from "@/lib/geld";
import { SCHADEN_STATUS_TEXT } from "@/lib/schaeden/arten";
import type { KontaktVerlauf, VerlaufArt } from "@/server/dienste/kontakt-verlauf";

const TITEL: Record<VerlaufArt, string> = { schaeden: "Schäden", aufgaben: "Aufgaben", buchungen: "Buchungen aus Schäden", emails: "E-Mails" };

function Eintrag({ href, titel, unter, rechts }: { href: string; titel: string; unter: string; rechts?: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-start justify-between gap-4 px-5 py-3 text-sm hover:bg-flaeche-2/50">
        <span className="min-w-0">
          <span className="block font-medium break-words">{titel}</span>
          <span className="block break-words text-gedaempft">{unter}</span>
        </span>
        {rechts && <span className="shrink-0">{rechts}</span>}
      </Link>
    </li>
  );
}

function eintraege(v: KontaktVerlauf, art: VerlaufArt): ReactNode {
  if (art === "schaeden") {
    return v.schaeden.map((s) => <Eintrag key={s.id} href={`/schaeden/${s.id}`} titel={s.titel} unter={`${ortText(s)} · gemeldet ${formatiereDatum(s.gemeldetAm)}`} rechts={<Abzeichen ton={SCHADEN_TON[s.status]}>{SCHADEN_STATUS_TEXT[s.status]}</Abzeichen>} />);
  }
  if (art === "aufgaben") {
    return v.aufgaben.map((a) => (
      <Eintrag key={a.id} href={ortHref(a)} titel={a.titel} unter={[ortText(a), a.faelligAm && `fällig ${formatiereDatum(a.faelligAm)}`].filter(Boolean).join(" · ")} rechts={<Abzeichen ton={a.status === "ERLEDIGT" ? "erfolg" : "neutral"}>{AUFGABE_TEXT[a.status]}</Abzeichen>} />
    ));
  }
  if (art === "buchungen") {
    return v.buchungen.map((b) => (
      <Eintrag
        key={b.id}
        href={`/schaeden/${b.schaden!.id}`}
        titel={b.beschreibung || KATEGORIE_BEZEICHNUNG[b.kategorie]}
        unter={`${formatiereDatum(b.datum)} · ${b.schaden!.titel}`}
        rechts={<span className="font-medium tabular-nums">{`${b.art === "AUSGABE" ? "−" : "+"}${euroText(b.betragCent)}`}</span>}
      />
    ));
  }
  return v.emails.map((e) => <Eintrag key={e.id} href={`/postfach/${e.id}`} titel={e.betreff || "(ohne Betreff)"} unter={`${formatiereDatum(e.datum)} · ${e.von}`} />);
}

function zahlText(v: KontaktVerlauf, art: VerlaufArt): string {
  const n = v.zahl[art];
  if (art !== "schaeden" && art !== "aufgaben") return String(n);
  return `${v.offen[art]} offen, ${n - v.offen[art]} erledigt`;
}

/** `alle`: nur diese Art als ganze Liste mit Blättern. */
export function VerlaufKarten({ kontaktId, v, alle }: { kontaktId: string; v: KontaktVerlauf; alle: VerlaufArt | null }) {
  const arten = (alle ? [alle] : (["schaeden", "aufgaben", "buchungen", "emails"] as const)).filter((a) => alle || v.zahl[a] > 0);
  const basis = `/kontakte/${kontaktId}`;
  if (arten.length === 0) {
    return (
      <Karte>
        <KarteKopf titel="Vorgänge" />
        <KarteInhalt>
          <p className="text-sm text-gedaempft">Noch nichts: Hier erscheinen Schäden, Aufgaben und E-Mails mit diesem Kontakt.</p>
        </KarteInhalt>
      </Karte>
    );
  }
  return (
    <>
      {arten.map((art) => (
        <Karte key={art} data-testid={`verlauf-${art}`}>
          <KarteKopf
            titel={`${TITEL[art]} (${zahlText(v, art)})`}
            aktionen={
              alle ? (
                <Link href={basis} className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
                  Zurück zur Übersicht
                </Link>
              ) : (
                v.zahl[art] > v[art].length && (
                  <Link href={`${basis}?liste=${art}`} className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
                    Alle {v.zahl[art]}
                  </Link>
                )
              )
            }
          />
          <ul className="divide-y divide-rand">{eintraege(v, art)}</ul>
          {alle && <Seitenwahl seite={v.seite} seiten={v.seiten} href={(seite) => `${basis}?liste=${art}&seite=${seite}`} className="px-5 py-4" />}
        </Karte>
      ))}
    </>
  );
}
