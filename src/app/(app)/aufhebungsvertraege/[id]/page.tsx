import { FileSignature, FileText } from "lucide-react";
import { mvAbschnittHref, mvReiterHref } from "@/lib/mietverhaeltnis-reiter";
import type { Metadata } from "next";
import Link from "next/link";
import { AufhebungFormular } from "@/components/aufhebung/aufhebung-formular";
import { aufhebungFelder, aufhebungFormularWerte } from "@/components/aufhebung/felder";
import { BeendenDialog } from "@/components/formular/beenden-dialog";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Vertragsdokumente } from "@/components/mietvertrag/vertragsdokumente";
import { VertragsVorschau } from "@/components/mietvertrag/vorschau";
import { mietzeitFrageDaten } from "@/components/stammdaten/werte";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { pruefeAufhebung } from "@/lib/aufhebung/angaben";
import { AUFHEBUNG_VORLAGE, setzeAufhebungsvertrag } from "@/lib/aufhebung/vorlage";
import { datumZuEingabe, formatiereDatum, formatiereZeitpunkt, heute } from "@/lib/datum";
import { ZUSTAND_TEXT } from "@/lib/mietvertrag/unterschrift";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { holeAufhebungsvertrag } from "@/server/dienste/aufhebungsvertraege";
import { abrechnungenZurMietzeit } from "@/server/dienste/versand-mietzeit";
import { waehlbareVertragsdokumente } from "@/server/dienste/vertragsdokumente";
import { kopiereAufhebungsvertragAktion, uebernimmAufhebungsendeAktion, verwerfeAufhebungsvertragAktion } from "../aktionen";

export const metadata: Metadata = { title: "Aufhebungsvertrag" };

function Kopieren({ id }: { id: string }) {
  return (
    <FormularDialog
      knopf="Als neuen Entwurf kopieren"
      icon="plus"
      titel="Als neuen Entwurf kopieren?"
      aktion={kopiereAufhebungsvertragAktion}
      felder={[]}
      versteckt={{ id }}
      absenden="Kopieren"
      vorspann={<p className="text-sm text-gedaempft">Der neue Entwurf nutzt die aktuelle Vorlage {AUFHEBUNG_VORLAGE.version}. Die Anschrift der Mietsache kommt neu aus der Einheit, alles Übrige bleibt wie hier.</p>}
    />
  );
}

export default async function AufhebungsvertragSeite({ params }: PageProps<"/aufhebungsvertraege/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  if (!darfSchreiben(akteur)) {
    return (
      <>
        <Seitenkopf titel="Aufhebungsvertrag" />
        <LeererZustand icon={FileSignature} titel="Kein Zugriff" text="Aufhebungsverträge erstellen und ansehen können Bearbeiter und Administratoren." />
      </>
    );
  }
  const a = await oder404(holeAufhebungsvertrag(akteur, id));
  const mv = a.mietverhaeltnis;
  const erzeugt = a.status === "ERZEUGT";
  const { zustand } = a.akte;
  const vertrag = setzeAufhebungsvertrag(a.angaben);
  const felder = aufhebungFelder(a.angaben);
  // Offene Angaben mit der Beschriftung ihres Felds; Listen ohne Eintrag (keine Vermieter/Mieter) nennt die Prüfung selbst.
  const offen = Object.entries(pruefeAufhebung(a.angaben)).map(([feld, meldung]) => {
    const f = felder.find((x) => x.name === feld);
    return f ? (meldung === "Bitte angeben." ? f.beschriftung : `${f.beschriftung} (${meldung.replace(/\.$/, "")})`) : meldung.replace(/\.$/, "");
  });
  const endeGesetzt = a.ende !== null && mv.ende?.getTime() === a.ende.getTime() && a.gesetztesEnde !== null;
  const [waehlbar, abrechnungen] = await Promise.all([waehlbareVertragsdokumente(akteur, mv.id), abrechnungenZurMietzeit(akteur, mv.id)]);

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: mv.wohnung.wohnobjekt.name, href: `/wohnobjekte/${mv.wohnung.wohnobjekt.id}` },
              { text: mv.wohnung.bezeichnung, href: `/wohnungen/${mv.wohnung.id}?reiter=mietverhaeltnisse` },
              { text: "Mietverhältnis", href: mvAbschnittHref(mv.id, "kuendigung") },
              { text: "Aufhebungsvertrag" },
            ]}
          />
        }
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Aufhebungsvertrag
            <Abzeichen ton={zustand === "unterschrieben" ? "erfolg" : zustand === "erzeugt" ? "neutral" : "warnung"}>{ZUSTAND_TEXT[zustand]}</Abzeichen>
          </span>
        }
        beschreibung={`${mv.mieter.map((m) => m.name).join(", ")} · ${mv.wohnung.bezeichnung}, ${mv.wohnung.wohnobjekt.name}`}
        aktionen={
          <>
            <Kopieren id={a.id} />
            {!erzeugt && <LoeschenDialog art="verwerfen" was="Entwurf" aktion={verwerfeAufhebungsvertragAktion} id={a.id} text="Der Entwurf wird gelöscht. Das lässt sich nicht rückgängig machen." />}
          </>
        }
      />
      <Meldung ton="hinweis" className="mb-6">
        Muster der App (Vorlage {a.vorlageVersion}) ohne Rechtsberatung – bitte vor der Verwendung prüfen lassen. Der Vertrag kommt erst zustande, wenn alle Vermieter und alle Mieter unterschrieben haben. Mehr in der{" "}
        <Verweis imText href="/hilfe#kuendigung">Hilfe</Verweis>
        .
      </Meldung>
      <div className="raster-breit">
        {erzeugt ? (
          <div className="flex min-w-0 flex-col gap-6">
            <Karte>
              <KarteKopf titel="Vertrag erzeugt" beschreibung={`${a.erzeugtAm ? formatiereZeitpunkt(a.erzeugtAm) : ""} · Vorlage ${a.vorlageVersion}. Für Änderungen als neuen Entwurf kopieren.`} />
              <KarteInhalt className="flex flex-wrap gap-2">
                {a.dokument ? (
                  <>
                    <DateiVerweis art="schlicht" href={`/api/dokumente/${a.dokument.id}/datei`} className={buttonKlassen("primaer", "klein")}>
                      <FileText aria-hidden />
                      PDF öffnen (Fassung ohne Unterschrift)
                    </DateiVerweis>
                    <Link href={`/dokumente/${a.dokument.id}`} className={buttonKlassen("sekundaer", "klein")}>
                      Dokument ansehen
                    </Link>
                  </>
                ) : (
                  <p className="text-sm text-gedaempft">Das erzeugte Dokument wurde gelöscht.</p>
                )}
              </KarteInhalt>
            </Karte>
            <Karte data-testid="exemplar-karte">
              <KarteKopf titel={`Unterschriebenes Exemplar · ${ZUSTAND_TEXT[zustand]}`} beschreibung="Scan oder Foto des unterschriebenen Vertrags. Haben alle unterschrieben, lässt sich das Mietende übernehmen." />
              <KarteInhalt>
                <Vertragsdokumente vertrag={a.akte} aufhebung kompakt mietverhaeltnisId={mv.id} schreiben waehlbar={waehlbar} heute={datumZuEingabe(heute())} />
              </KarteInhalt>
            </Karte>
            {a.ende && (
              <Karte id="mietende">
                <KarteKopf titel="Mietende" />
                <KarteInhalt className="flex flex-col items-start gap-3 text-sm">
                  {endeGesetzt ? (
                    <>
                      <p>Das Mietende am {formatiereDatum(a.ende)} ist am Mietverhältnis eingetragen.</p>
                      <Link href={`${mvReiterHref(mv.id, "vertrag")}&formular=auszug-aufgaben#kuendigung`} className={buttonKlassen("primaer", "klein")}>
                        Weiter: Aufgaben zum Auszug
                      </Link>
                    </>
                  ) : zustand === "unterschrieben" ? (
                    <>
                      <p>
                        Laut Vertrag endet das Mietverhältnis am {formatiereDatum(a.ende)}. Am Mietverhältnis steht {mv.ende ? `der ${formatiereDatum(mv.ende)}` : "noch kein Ende"}.
                      </p>
                      <BeendenDialog
                        mietzeit={mietzeitFrageDaten(mv, abrechnungen)}
                        knopf="Mietende übernehmen"
                        knopfVariante="primaer"
                        titel="Mietende übernehmen?"
                        aktion={uebernimmAufhebungsendeAktion}
                        felder={[]}
                        versteckt={{ id: a.id, ende: datumZuEingabe(a.ende) }}
                        absenden="Übernehmen"
                        vorspann={<p className="text-sm">Am Mietverhältnis wird der {formatiereDatum(a.ende)} als letzter Tag eingetragen.</p>}
                      />
                    </>
                  ) : (
                    <p className="text-gedaempft">Vereinbart ist der {formatiereDatum(a.ende)}. Übernehmen lässt er sich, sobald oben ein Exemplar mit den Unterschriften von Vermieter und Mieter angehängt ist.</p>
                  )}
                </KarteInhalt>
              </Karte>
            )}
          </div>
        ) : (
          <AufhebungFormular id={a.id} version={a.version} felder={felder} werte={aufhebungFormularWerte(a.angaben)} offen={offen} />
        )}
        <Karte className="min-w-0">
          <KarteKopf titel="Vertragstext" beschreibung={erzeugt ? "Zusammengesetzt aus den gespeicherten Angaben; maßgeblich ist das PDF." : "Vorschau des gespeicherten Stands. Fehlende Angaben sind markiert."} />
          <KarteInhalt>
            <VertragsVorschau vertrag={vertrag} />
          </KarteInhalt>
        </Karte>
      </div>
    </>
  );
}
