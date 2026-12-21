import {
  Building2,
  Calculator,
  ClipboardCheck,
  Contact,
  DoorOpen,
  FileSignature,
  FileText,
  Landmark,
  Mail,
  Receipt,
  Search,
  SearchX,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ortOptionen } from "@/components/emails/optionen";
import { Auszug } from "@/components/suche/auszug";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { bereiteSuchanfrageAuf, MAX_LAENGE } from "@/lib/suche";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { listeOrte } from "@/server/dienste/dokumente";
import { suche, type SuchErgebnis } from "@/server/dienste/suche";
import { SUCH_ORT_ARTEN, type SuchOrt } from "@/server/suche/orte";
import { QUELLEN_INFO } from "@/server/suche/quellen";

export const metadata: Metadata = { title: "Suche" };

type Suche = Record<string, string | string[] | undefined>;

const SYMBOLE: Record<string, LucideIcon> = {
  dokumente: FileText,
  emails: Mail,
  mieter: UserRound,
  kontakte: Contact,
  wohnobjekte: Building2,
  wohnungen: DoorOpen,
  hausverwaltungen: Landmark,
  abrechnungen: Calculator,
  buchungen: Receipt,
  aufgaben: ClipboardCheck,
  vertraege: FileSignature,
};

function wert(s: Suche, name: string): string {
  const w = s[name];
  return typeof w === "string" ? w.slice(0, 1000) : "";
}

function leseSuchOrt(text: string): SuchOrt | null {
  const [art, id, ...rest] = text.split(":");
  return (SUCH_ORT_ARTEN as readonly string[]).includes(art) && id && rest.length === 0 ? { art: art as SuchOrt["art"], id } : null;
}

export default async function SucheSeite({ searchParams }: PageProps<"/suche">) {
  const akteur = await akteurFuerSeite();
  const s = (await searchParams) as Suche;
  const q = wert(s, "q");
  const quelle = QUELLEN_INFO.some((x) => x.name === wert(s, "quelle")) ? wert(s, "quelle") : "";
  const ortWert = wert(s, "ort");
  const ort = leseSuchOrt(ortWert);

  // Die Suche findet auch Kaufkandidaten (gekennzeichnet); der Ort-Filter bietet sie darum an.
  const orte = await listeOrte(akteur, { auchKandidaten: true });
  const optionen = ortOptionen(orte, false);
  const aufbereitet = bereiteSuchanfrageAuf(q);

  let ergebnis: SuchErgebnis | null = null;
  let fehler: string | null = null;
  if (q.trim() && !aufbereitet.ok) fehler = aufbereitet.meldung;
  else if (aufbereitet.ok) {
    try {
      ergebnis = await suche(akteur, { q, quelle: quelle || undefined, ort });
    } catch (e) {
      if (!(e instanceof EingabeFehler || e instanceof NichtGefundenFehler)) throw e;
      fehler = e.message;
    }
  }

  const link = (p: Record<string, string>) => `/suche?${new URLSearchParams(Object.entries(p).filter(([, v]) => v)).toString()}`;
  const anzahl = ergebnis?.gruppen.reduce((n, g) => n + g.treffer.length, 0) ?? 0;

  return (
    <>
      <Seitenkopf
        titel="Suche"
        beschreibung="Volltext über Dokumente (auch den ausgelesenen Text), E-Mails, Mieter, Kontakte, Objekte, Abrechnungen, Buchungen, Aufgaben und Verträge."
      />

      <Karte className="mb-6 p-4">
        <form method="get" action="/suche" role="search" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <label className="flex flex-col gap-1.5 text-sm font-medium sm:col-span-2 lg:col-span-3">
            Suchbegriff
            <Eingabefeld type="search" name="q" defaultValue={q} placeholder="z. B. Wärmezähler, Müller, Hausgeld 2025" autoFocus={!q} maxLength={MAX_LAENGE} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Quelle
            <Auswahl name="quelle" optionen={QUELLEN_INFO.map((x) => ({ wert: x.name, text: x.bezeichnung }))} leer="alle" defaultValue={quelle} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium lg:col-span-2">
            Ort
            <Auswahl name="ort" optionen={optionen} leer="überall" defaultValue={ort ? ortWert : ""} />
          </label>
          <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2 lg:col-span-6">
            {(q || quelle || ort) && (
              <Link href="/suche" className={buttonKlassen("geist", "klein")}>
                Zurücksetzen
              </Link>
            )}
            <button type="submit" className={buttonKlassen("primaer", "klein")}>
              <Search aria-hidden />
              Suchen
            </button>
          </div>
        </form>
      </Karte>

      {fehler && <Meldung className="mb-4">{fehler}</Meldung>}

      {!q.trim() && (
        <LeererZustand
          icon={Search}
          titel="Wonach suchen Sie?"
          text="Mindestens zwei Zeichen. Wortformen werden gefunden (Häuser findet Haus), bei Namen genügt der Anfang. „Wortgruppe“ in Anführungszeichen, -wort schließt aus."
        />
      )}

      {ergebnis && anzahl === 0 && (
        <LeererZustand
          icon={SearchX}
          titel="Nichts gefunden"
          text={
            quelle || ort
              ? "Keine Treffer mit diesen Filtern. Vielleicht ohne Quelle oder Ort suchen?"
              : "Keine Treffer. Andere Wörter oder einen kürzeren Begriff versuchen."
          }
        />
      )}

      {ergebnis && anzahl > 0 && (
        <div className="flex flex-col gap-6">
          {ergebnis.gruppen.map((g) => {
            const Symbol = SYMBOLE[g.quelle] ?? Search;
            return (
              <Karte key={g.quelle}>
                <KarteKopf
                  titel={
                    <span className="inline-flex items-center gap-2">
                      <Symbol className="size-4 text-gedaempft" aria-hidden />
                      {g.bezeichnung}
                    </span>
                  }
                  aktionen={
                    g.mehr && !quelle ? (
                      <Link href={link({ q, quelle: g.quelle, ort: ort ? ortWert : "" })} className={buttonKlassen("geist", "klein")}>
                        mehr
                      </Link>
                    ) : undefined
                  }
                />
                <ul className="divide-y divide-rand">
                  {g.treffer.map((t) => (
                    <li key={t.id} className="px-5 py-3">
                      <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                        <Link href={t.link} className="min-w-0 font-medium break-words text-text hover:text-akzent hover:underline">
                          {t.titel}
                        </Link>
                        {t.datum && <span className="shrink-0 text-xs text-gedaempft">{formatiereDatum(leseDatum(t.datum))}</span>}
                      </div>
                      {(t.untertitel || t.ort) && (
                        <p className="mt-0.5 text-xs break-words text-gedaempft">
                          {t.untertitel}
                          {t.untertitel && t.ort && " · "}
                          {t.ort && (
                            <Link href={t.ort.link} className="hover:text-akzent hover:underline">
                              {t.ort.bezeichnung}
                            </Link>
                          )}
                        </p>
                      )}
                      {t.auszug && <Auszug abschnitte={t.auszug} />}
                    </li>
                  ))}
                </ul>
                {g.mehr && quelle && (
                  <p className="border-t border-rand px-5 py-3 text-sm text-gedaempft">
                    Es gibt weitere Treffer – bitte die Suche genauer fassen oder nach Ort filtern.
                  </p>
                )}
              </Karte>
            );
          })}
        </div>
      )}
    </>
  );
}
