import { ListOrdered } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AbrechnungDialog } from "@/components/abrechnungen/abrechnung-dialog";
import {
  abrechnungFelder,
  abrechnungTitel,
  abrechnungWerte,
  ART_BEZEICHNUNG,
  ergebnisText,
  mvText,
  postenWerte,
  STATUS,
  STATUS_OPTIONEN,
} from "@/components/abrechnungen/felder";
import { KiVorschlagKarte } from "@/components/abrechnungen/ki-vorschlag-karte";
import { PostenTabelle } from "@/components/abrechnungen/posten-tabelle";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { summenAusPosten, vorauszahlungenVorschlag } from "@/lib/abrechnung";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { kiVorschlaegeFuerAbrechnung } from "@/server/dienste/abrechnung-ki";
import { abrechnungsAuswahl, holeAbrechnung } from "@/server/dienste/abrechnungen";
import { listeDokumente } from "@/server/dienste/dokumente";
import { kiVerfuegbar as kiVerfuegbarPruefen } from "@/server/ki/aufruf";
import { aendereAbrechnungAktion, loescheAbrechnungAktion, setzeStatusAktion } from "../aktionen";

export const metadata: Metadata = { title: "Abrechnung" };

export default async function AbrechnungSeite({ params }: PageProps<"/abrechnungen/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const a = await oder404(holeAbrechnung(akteur, id));
  const schreiben = darfSchreiben(akteur);
  const [dokumente, vorschlaege, kiVerfuegbar] = await Promise.all([
    listeDokumente(akteur, { art: "abrechnung", id: a.id }),
    kiVorschlaegeFuerAbrechnung(akteur, a.id),
    kiVerfuegbarPruefen(),
  ]);
  const versteckt = { id: a.id, baseVersion: String(a.version) };
  const summen = summenAusPosten(a.posten);
  const status = STATUS[a.status];
  const mieter = a.mietverhaeltnis?.mieter.map((m) => m.name).join(", ");

  let bearbeiten = null;
  if (schreiben) {
    const auswahl = await abrechnungsAuswahl(akteur, a.wohnung.id);
    const vorschlagVorauszahlungen = a.mietverhaeltnis
      ? vorauszahlungenVorschlag(a.mietverhaeltnis, { von: a.zeitraumVon, bis: a.zeitraumBis })
      : null;
    bearbeiten = (
      <AbrechnungDialog
        knopf="Bearbeiten"
        icon="stift"
        titel="Abrechnung bearbeiten"
        aktion={aendereAbrechnungAktion}
        felder={abrechnungFelder({
          mietverhaeltnisse: auswahl.mvs.map((m) => ({ wert: m.id, text: mvText(m) })),
          hausgeld: auswahl.hausgeld.filter((h) => h.id !== a.id).map((h) => ({ wert: h.id, text: `Hausgeld ${h.jahr}` })),
        })}
        werte={abrechnungWerte(a, vorschlagVorauszahlungen)}
        versteckt={versteckt}
        posten={postenWerte(a.posten)}
      />
    );
  }

  const offeneDokumente = a.dokumente.filter((d) => d.kiStatus !== "FERTIG");

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: "Abrechnungen", href: "/abrechnungen" },
              { text: `${a.wohnung.wohnobjekt.name} · ${a.wohnung.bezeichnung}`, href: `/wohnungen/${a.wohnung.id}?reiter=abrechnungen` },
              { text: abrechnungTitel(a) },
            ]}
          />
        }
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {abrechnungTitel(a)}
            <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
          </span>
        }
        beschreibung={`${a.wohnung.wohnobjekt.name} · ${a.wohnung.bezeichnung}${mieter ? ` · an ${mieter}` : ""}`}
        aktionen={
          <>
            {bearbeiten}
            {schreiben && (
              <FormularDialog
                knopf="Status ändern"
                titel="Status ändern"
                aktion={setzeStatusAktion}
                felder={[{ name: "status", beschriftung: "Status", typ: "auswahl", optionen: STATUS_OPTIONEN, breit: true }]}
                werte={{ status: a.status }}
                versteckt={versteckt}
              />
            )}
            {darfVerwalten(akteur) && <LoeschenDialog aktion={loescheAbrechnungAktion} id={a.id} was="Abrechnung" />}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Karte className="self-start">
          <KarteKopf titel="Angaben" />
          <KarteInhalt>
            <Datenliste
              eintraege={[
                { titel: "Art", wert: ART_BEZEICHNUNG[a.art] },
                { titel: "Zeitraum", wert: `${formatiereDatum(a.zeitraumVon)} – ${formatiereDatum(a.zeitraumBis)}` },
                ...(a.mietverhaeltnis
                  ? [
                      {
                        titel: "Mietverhältnis",
                        wert: (
                          <Link href={`/mietverhaeltnisse/${a.mietverhaeltnis.id}`} className="text-akzent underline-offset-4 hover:underline">
                            {mvText(a.mietverhaeltnis)}
                          </Link>
                        ),
                        breit: true,
                      },
                      {
                        titel: "Grundlage",
                        wert: a.grundlage && (
                          <Link href={`/abrechnungen/${a.grundlage.id}`} className="text-akzent underline-offset-4 hover:underline">
                            Hausgeld {a.grundlage.jahr}
                          </Link>
                        ),
                        breit: true,
                      },
                    ]
                  : []),
                ...(a.abgeleitete.length > 0
                  ? [
                      {
                        titel: "Grundlage für",
                        wert: a.abgeleitete.map((x, i) => (
                          <span key={x.id}>
                            {i > 0 && ", "}
                            <Link href={`/abrechnungen/${x.id}`} className="text-akzent underline-offset-4 hover:underline">
                              {abrechnungTitel(x)}
                            </Link>
                          </span>
                        )),
                        breit: true,
                      },
                    ]
                  : []),
                { titel: "Notiz", wert: a.notiz, breit: true },
              ]}
            />
          </KarteInhalt>
        </Karte>
        <Karte className="self-start">
          <KarteKopf titel="Beträge" />
          <KarteInhalt>
            <Datenliste
              eintraege={[
                { titel: "Gesamtkosten", wert: formatiereEuro(a.gesamtCent) },
                { titel: "Vorauszahlungen", wert: formatiereEuro(a.vorauszahlungenCent) },
                { titel: "Umlagefähig", wert: formatiereEuro(a.umlagefaehigCent) },
                { titel: "Nicht umlagefähig", wert: formatiereEuro(a.nichtUmlagefaehigCent) },
                {
                  titel: "Ergebnis",
                  wert: a.ergebnisCent !== null && (
                    <span className={a.ergebnisCent < 0 ? "font-semibold text-erfolg" : "font-semibold"}>
                      {ergebnisText(a.ergebnisCent)}
                    </span>
                  ),
                  breit: true,
                },
              ]}
            />
            {a.posten.length > 0 && a.gesamtCent !== null && a.gesamtCent !== summen.gesamtCent && (
              <p className="mt-4 text-xs text-warnung">
                Die Gesamtkosten weichen von der Summe der Posten ({formatiereEuro(summen.gesamtCent)}) ab.
              </p>
            )}
          </KarteInhalt>
        </Karte>

        <section aria-labelledby="posten-titel" className="min-w-0 lg:col-span-2">
          <h2 id="posten-titel" className="mb-3 text-base font-semibold tracking-tight">
            Posten
          </h2>
          {a.posten.length === 0 ? (
            <LeererZustand
              icon={ListOrdered}
              titel="Noch keine Posten"
              text={schreiben ? "Posten über „Bearbeiten“ erfassen oder aus einem KI-Vorschlag übernehmen." : undefined}
              className="py-8"
            />
          ) : (
            <PostenTabelle posten={a.posten} />
          )}
        </section>

        <div className="min-w-0 lg:col-span-2">
          <DokumentenListe
            dokumente={dokumente}
            ort={{ art: "abrechnung", id: a.id }}
            schreiben={schreiben}
            standardKategorie="ABRECHNUNG"
            ueberschrift="Dokumente"
          />
        </div>

        <KiVorschlagKarte
          vorschlaege={vorschlaege}
          offeneDokumente={offeneDokumente}
          versteckt={versteckt}
          vorhandenePosten={a.posten.length}
          schreiben={schreiben}
          kiVerfuegbar={kiVerfuegbar}
        />
      </div>
    </>
  );
}
