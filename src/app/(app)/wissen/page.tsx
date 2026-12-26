import { BookOpen, Search, SearchX, StickyNote } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Auszug } from "@/components/suche/auszug";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { ZeilenLink } from "@/components/ui/verweis";
import { NotizenKarte } from "@/components/wissen/notizen-karte";
import { heute as heuteBerechnen } from "@/lib/datum";
import { bereiteSuchanfrageAuf, MAX_LAENGE } from "@/lib/suche";
import { WISSEN_HINWEIS } from "@/lib/wissen/typ";
import { artikelHref, findeArtikel, nachThemen, pruefungFaellig } from "@/lib/wissen/wissen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { MAX_ANZAHL, suche } from "@/server/dienste/suche";
import { darfWissenNotizen, listeWissenNotizen } from "@/server/dienste/wissen";

export const metadata: Metadata = { title: "Wissen" };

export default async function WissenSeite({ searchParams }: PageProps<"/wissen">) {
  const akteur = await akteurFuerSeite();
  const { q: roh } = await searchParams;
  const q = typeof roh === "string" ? roh : "";
  const anfrage = bereiteSuchanfrageAuf(q);
  const treffer = anfrage.ok ? ((await suche(akteur, { q, quelle: "wissen", anzahl: MAX_ANZAHL })).gruppen[0]?.treffer ?? []) : null;
  const notizen = await listeWissenNotizen(akteur);
  const heute = heuteBerechnen();
  const je = (id: string) => notizen.filter((n) => n.artikelId === id);

  return (
    <>
      <Seitenkopf titel="Wissen" beschreibung="Fachliches fürs Vermieten in kurzen Artikeln mit Stand und Quellen, dazu Ihre eigenen Notizen. Zur Bedienung der App gibt es die Hilfe." />
      <form method="get" action="/wissen" role="search" className="mb-6 flex max-w-2xl gap-2">
        <Eingabefeld type="search" name="q" defaultValue={q} placeholder="z. B. Karenzzeit, Kappungsgrenze, Kabel" aria-label="Wissen durchsuchen" maxLength={MAX_LAENGE} className="min-w-0 flex-1" />
        <button type="submit" className={buttonKlassen("primaer")}>
          <Search aria-hidden />
          Suchen
        </button>
        {q && (
          <Link href="/wissen" className={buttonKlassen("geist")}>
            Zurücksetzen
          </Link>
        )}
      </form>
      {q.trim() && !anfrage.ok && <Meldung className="mb-6">{anfrage.meldung}</Meldung>}

      {treffer ? (
        treffer.length === 0 ? (
          <LeererZustand icon={SearchX} titel="Nichts gefunden" text="Kein Artikel und keine Notiz passt dazu. Versuchen Sie ein anderes oder kürzeres Wort." />
        ) : (
          <Karte data-testid="wissen-treffer">
            <KarteKopf titel={treffer.length === 1 ? "1 Treffer" : `${treffer.length} Treffer`} />
            <ul className="divide-y divide-rand">
              {treffer.map((t) => {
                const Symbol = findeArtikel(t.id) ? BookOpen : StickyNote;
                return (
                  <li key={t.id} data-linkzeile className="px-5 py-3">
                    <ZeilenLink href={t.link}>{t.titel}</ZeilenLink>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gedaempft">
                      <Symbol className="size-3.5 shrink-0" aria-hidden />
                      {t.untertitel}
                    </p>
                    {t.auszug && <Auszug abschnitte={t.auszug} />}
                  </li>
                );
              })}
            </ul>
          </Karte>
        )
      ) : (
        <div className="spalten-breit">
          {nachThemen().map((t) => (
            <Karte key={t.id}>
              <KarteKopf titel={t.titel} />
              <ul className="divide-y divide-rand">
                {t.artikel.map((a) => {
                  const eigene = je(a.id);
                  return (
                    <li key={a.id} data-linkzeile className="px-5 py-3">
                      <ZeilenLink href={artikelHref(a.id)}>{a.titel}</ZeilenLink>
                      <p className="mt-0.5 pr-4 text-sm text-gedaempft">{a.kurz}</p>
                      {eigene.length > 0 && (
                        <p className="mt-1.5 flex flex-wrap gap-1.5">
                          <Abzeichen>{eigene.length === 1 ? "1 Notiz" : `${eigene.length} Notizen`}</Abzeichen>
                          {eigene.some((n) => pruefungFaellig(n.pruefenAm, heute)) && <Abzeichen ton="warnung">Notiz prüfen</Abzeichen>}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Karte>
          ))}
          <NotizenKarte notizen={notizen.filter((n) => !findeArtikel(n.artikelId))} artikelId={null} schreiben={darfWissenNotizen(akteur)} heute={heute} />
        </div>
      )}
      <p className="lesebreite mt-6 text-xs text-gedaempft">{WISSEN_HINWEIS}</p>
    </>
  );
}
