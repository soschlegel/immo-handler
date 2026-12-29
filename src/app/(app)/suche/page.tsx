import { Compass, Search, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { ortOptionen } from "@/components/emails/optionen";
import { Auszug } from "@/components/suche/auszug";
import { Schnellziele } from "@/components/suche/schnellziele";
import { QUELLEN_SYMBOLE } from "@/components/suche/symbole";
import { Auswahl } from "@/components/ui/auswahl";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { ZeilenLink } from "@/components/ui/verweis";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { bereiteSuchanfrageAuf, MAX_LAENGE } from "@/lib/suche";
import { istZielQuelle } from "@/lib/such-rang";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { listeOrte } from "@/server/dienste/dokumente";
import { funktionenFuer, schnellzieleFuer, type FunktionsVorschlag } from "@/server/dienste/schnellsuche";
import { suche, type SuchErgebnis } from "@/server/dienste/suche";
import { SUCH_ORT_ARTEN, type SuchOrt } from "@/server/suche/orte";
import { QUELLEN_INFO } from "@/server/suche/quellen";

export const metadata: Metadata = { title: "Suche" };

type Suche = Record<string, string | string[] | undefined>;

/** Funktionen der App zur Eingabe, mit direkten Sprüngen an genannte Orte (Paket „suche“). */
function FunktionenKarte({ funktionen }: { funktionen: FunktionsVorschlag[] }) {
  return (
    <Karte>
      <KarteKopf
        titel={
          <span className="inline-flex items-center gap-2">
            <Compass className="size-4 text-gedaempft" aria-hidden />
            Funktionen
          </span>
        }
      />
      <ul className="divide-y divide-rand">
        {funktionen.map((f) => (
          <li key={f.id} data-linkzeile className="px-5 py-3">
            <ZeilenLink href={f.link}>{f.titel}</ZeilenLink>
            {f.wo && <p className="mt-0.5 text-xs text-gedaempft">{f.wo}</p>}
            <Schnellziele ziele={f.orte} zu={f.titel} />
            {f.weitere && <p className="mt-2 text-xs text-gedaempft">Weitere Einheiten: Bezeichnung oder Namen dazuschreiben.</p>}
          </li>
        ))}
      </ul>
    </Karte>
  );
}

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

  const treffer = ergebnis?.gruppen.flatMap((g) => g.treffer) ?? [];
  const [schnellziele, funktionen] = await Promise.all([
    schnellzieleFuer(akteur, treffer),
    // Mit einem Filter ist nach Einträgen gefragt, nicht nach Funktionen.
    ergebnis && !quelle && !ort ? funktionenFuer(akteur, q, treffer.filter((t) => istZielQuelle(t.quelle))) : { funktionen: [], zuerst: false },
  ]);
  const funktionenKarte = funktionen.funktionen.length > 0 && <FunktionenKarte funktionen={funktionen.funktionen} />;

  const link = (p: Record<string, string>) => `/suche?${new URLSearchParams(Object.entries(p).filter(([, v]) => v)).toString()}`;
  const anzahl = treffer.length;

  return (
    <>
      <Seitenkopf
        titel="Suche"
        beschreibung="Wohnungen, Mieter und Kontakte zuerst, dann Dokumente (auch der ausgelesene Text), E-Mails, Abrechnungen, Buchungen, Aufgaben, Verträge und Wissen. Findet auch Funktionen wie „Schlüssel eintragen“."
      />

      <Karte className="mb-6 p-4">
        <form method="get" action="/suche" role="search" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <label className="flex flex-col gap-1.5 text-sm font-medium sm:col-span-2 lg:col-span-3">
            Suchbegriff
            <Eingabefeld type="search" name="q" defaultValue={q} placeholder="z. B. WE 1, Müller, Schlüssel eintragen" autoFocus={!q} maxLength={MAX_LAENGE} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Quelle
            <Auswahl name="quelle" optionen={QUELLEN_INFO.map((x) => ({ wert: x.name, text: x.bezeichnung }))} leer="alle" defaultValue={quelle} />
          </label>
          <OrtsFeld beschriftung="Ort" name="ort" optionen={optionen} leer="Alle Objekte" sofort defaultValue={ort ? ortWert : ""} className="lg:col-span-2" />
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

      {ergebnis && anzahl === 0 && !funktionenKarte && (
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

      {ergebnis && (anzahl > 0 || funktionenKarte) && (
        <div className="flex flex-col gap-6">
          {funktionen.zuerst && funktionenKarte}
          {ergebnis.gruppen.map((g, i) => {
            // Funktionen nach den Zielen, aber vor Dokumenten und E-Mails
            const davor = !funktionen.zuerst && !istZielQuelle(g.quelle) && (i === 0 || istZielQuelle(ergebnis.gruppen[i - 1].quelle));
            const Symbol = QUELLEN_SYMBOLE[g.quelle] ?? Search;
            return (
              <Fragment key={g.quelle}>
              {davor && funktionenKarte}
              <Karte>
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
                    <li key={t.id} data-linkzeile className="px-5 py-3">
                      <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                        <ZeilenLink href={t.link} className="min-w-0">{t.titel}</ZeilenLink>
                        {t.datum && <span className="shrink-0 text-xs text-gedaempft">{formatiereDatum(leseDatum(t.datum))}</span>}
                      </div>
                      {(t.untertitel || t.ort) && (
                        <p className="mt-0.5 text-xs break-words text-gedaempft">
                          {t.untertitel}
                          {t.untertitel && t.ort && " · "}
                          {t.ort?.bezeichnung}
                        </p>
                      )}
                      {t.auszug && <Auszug abschnitte={t.auszug} />}
                      <Schnellziele ziele={schnellziele.get(`${t.quelle}:${t.id}`) ?? []} zu={t.titel} />
                    </li>
                  ))}
                </ul>
                {g.mehr && quelle && (
                  <p className="border-t border-rand px-5 py-3 text-sm text-gedaempft">
                    Es gibt weitere Treffer – bitte die Suche genauer fassen oder nach Ort filtern.
                  </p>
                )}
              </Karte>
              </Fragment>
            );
          })}
          {!funktionen.zuerst && ergebnis.gruppen.every((g) => istZielQuelle(g.quelle)) && funktionenKarte}
        </div>
      )}
    </>
  );
}
