import type { Metadata } from "next";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { NotizenKarte } from "@/components/wissen/notizen-karte";
import { ArtikelText } from "@/components/wissen/wissen-text";
import { formatiereDatum, heute as heuteBerechnen, leseDatum } from "@/lib/datum";
import { WISSEN_HINWEIS } from "@/lib/wissen/typ";
import { artikelHref, findeArtikel, nachThemen, pruefungFaellig } from "@/lib/wissen/wissen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { darfWissenNotizen, holeWissenArtikel, listeWissenNotizen } from "@/server/dienste/wissen";

export async function generateMetadata({ params }: PageProps<"/wissen/[id]">): Promise<Metadata> {
  return { title: findeArtikel((await params).id)?.titel ?? "Wissen" };
}

const EINTRAG = "block rounded-md px-2 py-1 text-sm leading-snug text-gedaempft transition-colors hover:bg-flaeche-2 hover:text-text";

export default async function WissensArtikelSeite({ params }: PageProps<"/wissen/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const a = await oder404(holeWissenArtikel(akteur, id));
  const notizen = await listeWissenNotizen(akteur, { artikelId: a.id });
  const heute = heuteBerechnen();
  const faellig = notizen.filter((n) => pruefungFaellig(n.pruefenAm, heute));
  const thema = nachThemen().find((t) => t.id === a.thema)!;
  const inhalt = [...a.abschnitte.map((x) => ({ id: x.id, titel: x.titel })), { id: "quellen", titel: "Quellen" }, { id: "notizen", titel: `Eigene Notizen${notizen.length ? ` (${notizen.length})` : ""}` }];

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Wissen", href: "/wissen" }, { text: thema.titel }]} />}
        titel={a.titel}
        beschreibung={a.kurz}
      />
      <div className="@container">
      <div className="wissen-artikel">
        <nav aria-label="Inhalt des Artikels" className="wissen-inhalt">
          <p className="mb-1 px-2 text-xs font-medium text-gedaempft">Auf dieser Seite</p>
          <ul>
            {inhalt.map((x) => (
              <li key={x.id}>
                <a href={`#${x.id}`} className={EINTRAG}>{x.titel}</a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
          {faellig.length > 0 && (
            <Meldung ton="hinweis">
              {faellig.length === 1 ? `Bitte prüfen: Ihre Notiz „${faellig[0].titel}“ galt bis ${formatiereDatum(faellig[0].pruefenAm)}.` : `Bitte prüfen: ${faellig.length} Ihrer Notizen sind über ihr Datum hinaus.`}{" "}
              <Verweis imText href="#notizen">Zu den Notizen</Verweis>
            </Meldung>
          )}
          <Karte>
            <article aria-label={a.titel} className="divide-y divide-rand">
              <p className="px-5 py-3 text-xs text-gedaempft sm:px-6">
                Stand {formatiereDatum(leseDatum(a.stand))} · {WISSEN_HINWEIS}
              </p>
              {a.abschnitte.map((x) => (
                <section key={x.id} id={x.id} aria-labelledby={`${x.id}-titel`} className="scroll-mt-20 px-5 py-5 sm:px-6 lg:scroll-mt-6">
                  <h2 id={`${x.id}-titel`} className="mb-3 text-base font-semibold tracking-tight">{x.titel}</h2>
                  <ArtikelText text={x.text} />
                </section>
              ))}
              <section id="quellen" aria-labelledby="quellen-titel" className="scroll-mt-20 px-5 py-5 sm:px-6 lg:scroll-mt-6">
                <h2 id="quellen-titel" className="mb-3 text-base font-semibold tracking-tight">Quellen</h2>
                <ul className="flex flex-col gap-2 text-sm">
                  {a.quellen.map((q) => (
                    <li key={`${q.adresse} ${q.fundstelle}`} className="lesebreite break-words">
                      <Verweis href={q.adresse} target="_blank" rel="noopener noreferrer">{q.bezeichnung}</Verweis>
                      <span className="block text-xs text-gedaempft">
                        {q.fundstelle} · gelesen am {formatiereDatum(leseDatum(q.gelesenAm))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </article>
          </Karte>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <NotizenKarte notizen={notizen} artikelId={a.id} schreiben={darfWissenNotizen(akteur)} heute={heute} />
          <Karte>
            <KarteKopf titel="Mehr zum Thema" beschreibung={thema.titel} />
            <KarteInhalt>
              <ul className="flex flex-col gap-2 text-sm">
                {thema.artikel
                  .filter((x) => x.id !== a.id)
                  .map((x) => (
                    <li key={x.id}>
                      <Verweis href={artikelHref(x.id)}>{x.titel}</Verweis>
                    </li>
                  ))}
              </ul>
            </KarteInhalt>
          </Karte>
        </div>
      </div>
      </div>
    </>
  );
}
