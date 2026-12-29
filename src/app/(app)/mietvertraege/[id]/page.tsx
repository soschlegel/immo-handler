import { FileSignature, FileText } from "lucide-react";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { MietvertragFormular } from "@/components/mietvertrag/mietvertrag-formular";
import { VertragsVorschau } from "@/components/mietvertrag/vorschau";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { datumZuEingabe, formatiereZeitpunkt, heute } from "@/lib/datum";
import { werteAus } from "@/lib/mietvertrag/angaben";
import { VORLAGE } from "@/lib/mietvertrag/vorlage";
import { setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { holeMietvertragsentwurf } from "@/server/dienste/mietvertraege";
import { kopiereMietvertragsentwurfAktion, setzeUnterschriftErinnerungAktion, verwerfeMietvertragsentwurfAktion } from "../aktionen";
import { Vertragsdokumente, ZustandAbzeichen } from "@/components/mietvertrag/vertragsdokumente";
import { fassungText, ZUSTAND_TEXT } from "@/lib/mietvertrag/unterschrift";
import { holeMailStand } from "@/server/dienste/mail-listen";
import { holeUnterschriftWahl } from "@/server/dienste/unterschrift-einsetzen";
import { SchreibenSendenKnopf, VersandVermerke } from "@/components/mail/mail-am-dokument";
import { HerkunftVerweise } from "@/components/neuvermietung/herkunft-verweise";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { holeHerkunft } from "@/server/dienste/mietverhaeltnis-herkunft";
import { ladeVertragsakte } from "@/server/dienste/vertragsakte";
import { waehlbareVertragsdokumente } from "@/server/dienste/vertragsdokumente";

export const metadata: Metadata = { title: "Mietvertrag" };


function Kopieren({ id, primaer, unterschrieben }: { id: string; primaer?: boolean; unterschrieben?: boolean }) {
  return (
    <FormularDialog
      knopf="Als neuen Entwurf kopieren"
      knopfVariante={primaer ? "primaer" : "sekundaer"}
      icon="plus"
      titel="Als neuen Entwurf kopieren?"
      aktion={kopiereMietvertragsentwurfAktion}
      felder={[]}
      versteckt={{ id }}
      absenden="Kopieren"
      vorspann={
        <div className="space-y-2 text-sm">
          <p className="text-gedaempft">
            Der neue Entwurf nutzt die aktuelle Vorlage {VORLAGE.version}. Anschrift der Mietsache und Konto kommen neu aus der Einheit, alles
            Übrige bleibt wie hier.
          </p>
          {unterschrieben && (
            <Meldung>
              Dieser Vertrag ist unterschrieben. Er bleibt unverändert; ein daraus neu erzeugter Vertrag ersetzt ihn nicht
              und gilt erst, wenn er erneut von beiden Seiten unterschrieben ist.
            </Meldung>
          )}
        </div>
      }
    />
  );
}

export default async function MietvertragSeite({ params }: PageProps<"/mietvertraege/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  if (!darfSchreiben(akteur)) {
    return (
      <>
        <Seitenkopf titel="Mietvertrag" />
        <LeererZustand icon={FileSignature} titel="Kein Zugriff" text="Mietverträge erstellen und ansehen können Bearbeiter und Administratoren." />
      </>
    );
  }
  const e = await oder404(holeMietvertragsentwurf(akteur, id));
  const mv = e.mietverhaeltnis;
  const erzeugt = e.status === "ERZEUGT";
  const mieter = mv.mieter.map((m) => m.name).join(", ");
  // Paket „vertrag“: Zustand, Exemplar, Nachträge; für Entwürfe die Warnung beim Erzeugen
  const [akte, waehlbar, unterschrift, mail, herkunft] = await Promise.all([
    ladeVertragsakte(akteur, mv.id),
    waehlbareVertragsdokumente(akteur, mv.id),
    erzeugt ? null : holeUnterschriftWahl(akteur, { wohnungId: mv.wohnung.id }),
    holeMailStand(akteur, [e.dokument?.id]),
    sichtbarFuer(akteur)("interessenten") ? holeHerkunft(akteur, mv.id) : null,
  ]);
  const fassung = fassungText(e.dokument?.mitUnterschriftsbild);
  const schonUnterschrieben = !erzeugt && akte.geltend !== null;
  const vertrag = akte.vertraege.find((v) => v.id === e.id) ?? null;
  const zustand = vertrag?.zustand ?? (erzeugt ? "erzeugt" : "entwurf");
  const vorschlag = akte.erinnerung?.art === "verknuepfen" && akte.erinnerung.vertragId === e.id ? akte.erinnerung.dokumentId : null;
  const heuteText = datumZuEingabe(heute());
  // Paket „nacharbeit3“: ältere Entwürfe können noch die Anschrift des Wohnobjekts tragen
  const anschriftZeile = (a: { strasse: string; plz: string; ort: string }) => `${a.strasse.trim()}, ${a.plz.trim()} ${a.ort.trim()}`;
  const heutigeAnschrift = anschriftZeile(e.mietsacheHeute);
  const anschriftAbweichend = anschriftZeile(e.angaben.mietsache) !== heutigeAnschrift;

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: mv.wohnung.wohnobjekt.name, href: `/wohnobjekte/${mv.wohnung.wohnobjekt.id}` },
              { text: mv.wohnung.bezeichnung, href: `/wohnungen/${mv.wohnung.id}?reiter=mietverhaeltnisse` },
              { text: "Mietverhältnis", href: mvAbschnittHref(mv.id, "mietvertrag") },
              { text: "Mietvertrag" },
            ]}
          />
        }
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Mietvertrag
            <Abzeichen ton={erzeugt ? "erfolg" : "warnung"}>{erzeugt ? "erzeugt" : "Entwurf"}</Abzeichen>
            <ZustandAbzeichen zustand={zustand} />
          </span>
        }
        beschreibung={
          <>
            {`${mieter} · ${mv.wohnung.bezeichnung}, ${mv.wohnung.wohnobjekt.name}`}
            {herkunft && (
              <span className="mt-1 block">
                Entstanden aus: <HerkunftVerweise h={herkunft} ohneBedingungen={e.bedingungen !== null} />
              </span>
            )}
          </>
        }
        aktionen={
          !erzeugt && (
            <>
              <Kopieren id={e.id} />
              <LoeschenDialog
                art="verwerfen"
                was="Entwurf"
                aktion={verwerfeMietvertragsentwurfAktion}
                id={e.id}
                text="Der Entwurf wird gelöscht. Das lässt sich nicht rückgängig machen."
              />
            </>
          )
        }
      />

      {!erzeugt && !e.vermieterVorhanden && (
        <Meldung className="mb-6">
          Dieser Einheit ist kein Eigentümer zugeordnet und es sind keine Angaben des Betreibers hinterlegt; bitte
          Vermieter und Bankverbindung unten eintragen.{" "}
          {darfVerwalten(akteur) ? (
            <Verweis href={`/wohnungen/${e.mietverhaeltnis.wohnung.id}`}>Eigentümer an der Einheit zuordnen</Verweis>
          ) : (
            "Ein Administrator kann Eigentümer am Objekt oder an der Einheit zuordnen."
          )}
        </Meldung>
      )}

      {!erzeugt && e.kontoVerborgen && !e.angaben.zahlung.iban.trim() && (
        <Meldung ton="hinweis" className="mb-6">
          Für diese Einheit ist ein Konto für die Miete hinterlegt, das Sie nicht sehen dürfen. Bitte einen
          Administrator, es im Abschnitt „Zahlung und Kaution“ einzutragen.
        </Meldung>
      )}

      {!erzeugt && anschriftAbweichend && (
        <Meldung ton="hinweis" className="mb-6">
          Die Anschrift der Mietsache im Entwurf weicht von der Einheit ab: dort steht {heutigeAnschrift}. Soll sie in den
          Vertrag, bitte im Abschnitt „Mietsache“ ändern.
        </Meldung>
      )}

      {erzeugt ? (
        <div className="flex flex-col gap-6">
          <Karte>
            <KarteKopf
              titel="Vertrag erzeugt"
              beschreibung={`${e.erzeugtAm ? formatiereZeitpunkt(e.erzeugtAm) : ""} · Vorlage ${e.vorlageVersion}. Der Entwurf ist gesperrt; für Änderungen als neuen Entwurf kopieren.`}
            />
            <KarteInhalt className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                {e.dokument ? (
                  <>
                    <DateiVerweis art="schlicht" href={`/api/dokumente/${e.dokument.id}/datei`} className={buttonKlassen("primaer", "klein")}>
                      <FileText aria-hidden />
                      PDF öffnen ({e.dokument.mitUnterschriftsbild ? "mit Unterschriftsbild" : fassung})
                    </DateiVerweis>
                    <SchreibenSendenKnopf dokumentId={e.dokument.id} stand={mail} />
                    <Link href={`/dokumente/${e.dokument.id}`} className={buttonKlassen("sekundaer", "klein")}>
                      Dokument ansehen
                    </Link>
                  </>
                ) : (
                  <p className="text-sm text-gedaempft">Das erzeugte Dokument wurde gelöscht.</p>
                )}
                <Kopieren id={e.id} unterschrieben={zustand === "unterschrieben"} />
              </div>
              {e.dokument && <VersandVermerke dokumentId={e.dokument.id} stand={mail} />}
            </KarteInhalt>
          </Karte>
          {vertrag && (
            <Karte data-testid="exemplar-karte">
              <KarteKopf
                titel={`Unterschriebenes Exemplar · ${ZUSTAND_TEXT[zustand]}`}
                beschreibung={`Scan oder Foto des von beiden Seiten unterschriebenen Vertrags. Das erzeugte PDF oben bleibt als ${fassung} erhalten.`}
              />
              <KarteInhalt className="flex flex-col gap-4">
                {vorschlag && !vertrag.exemplar && (
                  <Meldung ton="hinweis">
                    Am Mietverhältnis liegt ein später abgelegtes Dokument der Kategorie Mietvertrag. Unterschriebenes
                    Exemplar verknüpfen? Es ist im Dialog schon gewählt.
                  </Meldung>
                )}
                <Vertragsdokumente vertrag={vertrag} mietverhaeltnisId={mv.id} schreiben waehlbar={waehlbar} heute={heuteText} vorschlagId={vorschlag} />
                {zustand !== "unterschrieben" && (
                  <div className="border-t border-rand pt-3 text-sm">
                    {vertrag.erinnerungAus ? (
                      <div className="flex flex-wrap items-center gap-2 text-gedaempft">
                        Keine Erinnerung „noch nicht unterschrieben“ (abgeschaltet).
                        <FormularDialog
                          knopf="Wieder erinnern"
                          titel="Wieder erinnern?"
                          aktion={setzeUnterschriftErinnerungAktion}
                          felder={[]}
                          versteckt={{ id: e.id, aus: "nein" }}
                          absenden="Einschalten"
                          rueckmeldung="Eingeschaltet"
                        />
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 text-gedaempft">
                        Ohne vollständig unterschriebenes Exemplar erinnert „Was steht an“ 14 Tage nach dem Erzeugen.
                        <FormularDialog
                          knopf="Erinnerung abschalten"
                          titel="Erinnerung abschalten?"
                          beschreibung="Für Verträge, die nicht unterschrieben werden oder durch einen anderen Vertrag ersetzt sind."
                          aktion={setzeUnterschriftErinnerungAktion}
                          felder={[]}
                          versteckt={{ id: e.id, aus: "ja" }}
                          absenden="Abschalten"
                          vorspann={<p className="text-sm text-gedaempft">Wird nicht unterschrieben / anderer Vertrag gilt. Lässt sich hier wieder einschalten.</p>}
                        />
                      </div>
                    )}
                  </div>
                )}
              </KarteInhalt>
            </Karte>
          )}
          <Karte>
            <KarteKopf titel="Vertragstext" beschreibung={
                e.vorlageVersion === VORLAGE.version
                  ? "Zusammengesetzt aus den gespeicherten Angaben; maßgeblich ist das PDF."
                  : `Aus den gespeicherten Angaben mit der heutigen Vorlage ${VORLAGE.version} zusammengesetzt. Der Vertrag entstand mit Vorlage ${e.vorlageVersion}; es gilt der Text im PDF.`
              } />
            <KarteInhalt>
              <VertragsVorschau vertrag={setzeVertrag(werteAus(e.angaben).werte)} />
            </KarteInhalt>
          </Karte>
        </div>
      ) : (
        <MietvertragFormular id={e.id} version={e.version} angaben={e.angaben} heute={datumZuEingabe(heute())} konten={e.konten} schonUnterschrieben={schonUnterschrieben} bedingungen={e.bedingungen} haushaltsstrom={e.haushaltsstrom} unterschrift={unterschrift} schluesselDerEinheit={e.schluesselDerEinheit} />
      )}
    </>
  );
}
