import { KurzListe } from "@/components/ui/kurz-liste";
import { SICHTBAR, SICHTBAR_HAUPTLISTE } from "@/lib/kurzliste";
import { CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { angebotHref } from "@/components/interessenten/angebot-hinweis";
import { besichtigungText } from "@/components/interessenten/felder";
import { InteressentenListe } from "@/components/interessenten/interessenten-liste";
import { LinkListe } from "@/components/interessenten/linkliste";
import { OffenerLink } from "@/components/interessenten/offener-link";
import { AngebotKarte } from "@/components/neuvermietung/angebot-karte";
import { BedingungenKarte } from "@/components/neuvermietung/bedingungen-karte";
import { NeuvermietungAbzeichen, zeitraumNeuvermietung } from "@/components/neuvermietung/neuvermietungen-liste";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { formularSeite } from "@/lib/formular/adresse";
import { STAND_TEXT } from "@/lib/interessenten/arten";
import { interessentName, istBeendet } from "@/lib/interessenten/regeln";
import { wasFehlt, type Fehlend } from "@/lib/neuvermietung/angebot";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeExpose, type ExposeAnsicht } from "@/server/dienste/expose";
import { listeInteressenten, type InteressentZeile } from "@/server/dienste/interessenten";
import { listeEinladungslinks } from "@/server/dienste/interessenten-linkliste";
import { holeOffenenLink, linkVorgaben } from "@/server/dienste/interessenten-links";
import { holeNeuvermietung } from "@/server/dienste/neuvermietungen";
import { vertragsbedingungenStand } from "@/server/dienste/vertragsbedingungen";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { brichNeuvermietungAbAktion, sageOffenenAbAktion, schliesseNeuvermietungAbAktion } from "../aktionen";

export const metadata: Metadata = { title: "Neuvermietung" };

function ExposeKarte({ x, wohnungId }: { x: ExposeAnsicht; wohnungId: string }) {
  const texte = [x.angaben.beschreibung, x.angaben.lageText].filter(Boolean).length;
  const letztes = x.erzeugte[0];
  return (
    <Karte>
      <KarteKopf
        titel="Exposé"
        aktionen={
          <Link href={`/wohnungen/${wohnungId}?reiter=expose`} className={buttonKlassen("sekundaer", "klein")}>
            Zum Exposé
          </Link>
        }
      />
      <KarteInhalt>
        <Datenliste
          eintraege={[
            { titel: "Fotos", wert: String(x.fotos.length) },
            { titel: "Texte", wert: texte === 2 ? "Beschreibung und Lage" : texte === 1 ? "zum Teil" : "noch keine" },
            { titel: "Energieausweis", wert: !x.energieausweis.noetig ? "nicht nötig" : x.energieausweis.fehlend.length ? "Angaben fehlen" : "vollständig" },
            { titel: "Zuletzt erzeugt", wert: letztes ? <Verweis href={`/dokumente/${letztes.id}`}>{formatiereDatum(letztes.erstelltAm)}</Verweis> : "noch nie" },
          ]}
        />
      </KarteInhalt>
    </Karte>
  );
}

/** Termine der offenen Interessenten in zeitlicher Folge; vergangene ohne neuen Stand bleiben stehen. */
function TermineKarte({ interessenten, heute }: { interessenten: InteressentZeile[]; heute: Date }) {
  const termine = interessenten
    .filter((i) => i.besichtigungAm && !istBeendet(i.stand))
    .sort((a, b) => a.besichtigungAm!.getTime() - b.besichtigungAm!.getTime() || (a.besichtigungUm ?? "99").localeCompare(b.besichtigungUm ?? "99"));
  return (
    <Karte data-testid="termine-karte">
      <KarteKopf titel="Besichtigungen" />
      {termine.length === 0 ? (
        <LeererZustand kompakt icon={CalendarClock} titel="Noch kein Termin" text="Einen Termin tragen Sie am Interessenten unter „Stand und Notiz“ ein." />
      ) : (
        <KurzListe als="ol">
          {termine.map((i) => (
            <li key={i.id} data-linkzeile className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-3 text-sm">
              <span className="min-w-0">
                <span className="block font-medium tabular-nums">{besichtigungText(i)}</span>
                <ZeilenLink href={`/interessenten/${i.id}`}>{interessentName(i.personen)}</ZeilenLink>
              </span>
              {i.stand !== "BESICHTIGUNG_GEPLANT" ? <span className="text-xs text-gedaempft">{STAND_TEXT[i.stand]}</span> : i.besichtigungAm! < heute && <Abzeichen ton="warnung">Stand eintragen</Abzeichen>}
            </li>
          ))}
        </KurzListe>
      )}
    </Karte>
  );
}

function FehltKarte({ fehlt, id, wohnungId, offeneBedingungen }: { fehlt: Fehlend[]; id: string; wohnungId: string; offeneBedingungen: string[] }) {
  const angebot = <Verweis imText href={angebotHref(id)}>Angebot ändern</Verweis>;
  const TEXT: Record<Fehlend, ReactNode> = {
    abschluss: "Mit einem Interessenten ist der Vertrag schon geschlossen. Bitte „Als vermietet abschließen“ wählen, wenn diese Runde zu Ende ist.",
    vermieter: (
      <>
        Name oder Anschrift des Vermieters. Ohne sie gibt es keine Links. <Verweis imText href="/eigentuemer">Zu den Eigentümern</Verweis>
      </>
    ),
    kaltmiete: <>Kaltmiete. {angebot}</>,
    nebenkosten: <>Nebenkosten. {angebot}</>,
    aufteilung: <>Aufteilung prüfen: Die Nebenkosten stammen aus einem Gesamtbetrag. Sind Heizkosten darin enthalten? {angebot} oder <Verweis imText href={`/neuvermietungen/${id}/ermittlung`}>aus der letzten Abrechnung ermitteln</Verweis></>,
    bedingungen: (
      <>
        Vertragsbedingungen. Im Entwurf fürs Amt stünde als offen: {offeneBedingungen.join(", ")}. <Verweis imText href={`/neuvermietungen/${id}/bedingungen`}>Bedingungen festlegen</Verweis>
      </>
    ),
    expose: (
      <>
        Exposé: noch keine Beschreibung und keine Fotos. <Verweis imText href={`/wohnungen/${wohnungId}?reiter=expose`}>Zum Exposé</Verweis>
      </>
    ),
  };
  return (
    <Karte data-testid="fehlt-karte">
      <KarteKopf titel="Was noch fehlt" />
      <ul className="divide-y divide-rand text-sm">
        {fehlt.map((f) => (
          <li key={f} className="lesebreite px-5 py-3">{TEXT[f]}</li>
        ))}
      </ul>
    </Karte>
  );
}

/** Vorgang „Neuvermietung“ einer Einheit: Angebot, Exposé, Interessenten, Besichtigungen und Links an einem Ort. */
export default async function NeuvermietungSeite({ params }: PageProps<"/neuvermietungen/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const n = await oder404(holeNeuvermietung(akteur, id));
  const rechte = await rechteAmOrt(akteur, { wohnungId: n.wohnungId });
  const web = rechte.schreiben && akteur.art === "sitzung";
  const bearbeiten = web && n.offen;
  const heute = heuteBerechnen();
  const [w, interessenten, links, expose, link, vorgaben, bedingungen] = await Promise.all([
    holeWohnung(akteur, n.wohnungId),
    listeInteressenten(akteur, { neuvermietungId: id, proSeite: 200 }),
    listeEinladungslinks(akteur, { neuvermietungId: id, nurPersoenliche: true, proSeite: 10 }),
    n.offen ? holeExpose(akteur, n.wohnungId) : null,
    bearbeiten ? holeOffenenLink(akteur, n.wohnungId) : null,
    bearbeiten ? linkVorgaben(akteur, n.wohnungId) : null,
    // Für Stellplätze gibt es keinen Mustertext.
    web && n.wohnung.art !== "STELLPLATZ" ? vertragsbedingungenStand(akteur, id) : null,
  ]);
  const mitVertrag = interessenten.eintraege.find((i) => i.stand === "VERTRAG");
  const offene = n.staende.filter((x) => !istBeendet(x.stand)).reduce((s, x) => s + x.anzahl, 0);
  const fehlt =
    bearbeiten && vorgaben && expose
      ? wasFehlt({ angebot: n, vermieterVollstaendig: !vorgaben.vermieterFehlt, exposeVorhanden: expose.fotos.length > 0 || !!expose.angaben.beschreibung, vertragGeschlossen: !!mitVertrag, bedingungenOffen: !!bedingungen?.offen.length })
      : [];
  const versteckt = { id, baseVersion: String(n.version) };
  const ort = `${n.wohnung.wohnobjekt.name} · ${n.wohnung.bezeichnung}`;
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Interessenten", href: "/interessenten" }, { text: ort, href: `/wohnungen/${n.wohnungId}?reiter=mietverhaeltnisse` }, { text: "Neuvermietung" }]} />}
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 break-words">Neuvermietung {n.wohnung.bezeichnung}</span>
            <NeuvermietungAbzeichen n={n} />
          </span>
        }
        beschreibung={`${ort} · ${zeitraumNeuvermietung(n)} · ${n.anfragen} ${n.anfragen === 1 ? "Anfrage" : "Anfragen"}`}
        aktionen={
          bearbeiten && (
            <>
              <FormularLink href={formularSeite("/interessenten/neu", { wohnung: n.wohnungId }, `/neuvermietungen/${id}`)} icon="plus" variante="primaer">
                Interessent anlegen
              </FormularLink>
              <FormularDialog
                knopf="Als vermietet abschließen"
                titel="Als vermietet abschließen?"
                aktion={schliesseNeuvermietungAbAktion}
                felder={[
                  {
                    name: "mietverhaeltnisId",
                    beschriftung: "Mietverhältnis",
                    typ: "auswahl",
                    breit: true,
                    leer: "– ohne Verweis –",
                    optionen: w.mietverhaeltnisse.map((m) => ({ wert: m.id, text: `${m.mieter.map((x) => x.name).join(", ") || "ohne Mieter"} (${zeitraumText(m.beginn, m.ende)})` })),
                  },
                ]}
                werte={{ mietverhaeltnisId: mitVertrag?.mietverhaeltnisId ?? "" }}
                versteckt={versteckt}
                absenden="Abschließen"
                rueckmeldung="Abgeschlossen"
                vorspann={<p className="text-gedaempft">Nur nötig, wenn das Mietverhältnis nicht über „Als Mieter übernehmen“ entstanden ist. Der offene Link wird widerrufen, danach ist der Vorgang nur noch lesbar. Den übrigen Interessenten sagen Sie anschließend gesammelt ab.</p>}
              />
              <FormularDialog
                knopf="Ohne Vermietung beenden"
                knopfVariante="geist"
                titel="Neuvermietung ohne Vermietung beenden?"
                aktion={brichNeuvermietungAbAktion}
                felder={[]}
                versteckt={versteckt}
                absenden="Beenden"
                absendenVariante="gefahr"
                vorspann={
                  <p className="text-gedaempft">
                    {offene > 0 ? `${offene === 1 ? "Ein offener Interessent bekommt" : `${offene} offene Interessenten bekommen`} den Stand „abgesagt“, mit der üblichen Frist zum Löschen. ` : ""}
                    Alle Links werden ungültig, danach ist der Vorgang nur noch lesbar. Verschickt wird nichts, absagen müssen Sie selbst.
                  </p>
                }
              />
            </>
          )
        }
      />
      {!n.offen && (
        <Meldung ton="hinweis" className="mb-4">
          {n.abschluss === "VERMIETET" ? "Vermietet und abgeschlossen. " : "Ohne Vermietung beendet. "}
          {n.mietverhaeltnisId && (
            <>
              <Verweis imText href={`/mietverhaeltnisse/${n.mietverhaeltnisId}`}>Zum Mietverhältnis</Verweis>.{" "}
            </>
          )}
          Der Vorgang ist nur noch lesbar. Interessenten löschen Sie nach den üblichen Fristen; Angebot, Zeitraum und Zahl der Anfragen bleiben.
        </Meldung>
      )}
      <div className="detail">
        <div className="spalten-karte">
          {fehlt.length > 0 && <FehltKarte fehlt={fehlt} id={id} wohnungId={n.wohnungId} offeneBedingungen={bedingungen?.offen ?? []} />}
          <AngebotKarte n={n} bearbeiten={bearbeiten} />
          {bedingungen && (n.offen || bedingungen.gespeichert) && <BedingungenKarte id={id} stand={bedingungen} bearbeiten={bearbeiten} />}
          {expose && sichtbarFuer(akteur)("expose") && <ExposeKarte x={expose} wohnungId={n.wohnungId} />}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="nv-interessenten">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="nv-interessenten" className="text-base font-semibold tracking-tight">
                Interessenten{interessenten.gesamt > 0 ? ` (${interessenten.gesamt})` : ""}
              </h2>
              {!n.offen && web && offene > 0 && (
                <FormularDialog
                  knopf="Übrigen absagen"
                  titel="Übrigen Interessenten absagen?"
                  aktion={sageOffenenAbAktion}
                  felder={[]}
                  versteckt={{ id }}
                  absenden="Absagen"
                  vorspann={<p className="text-gedaempft">{offene === 1 ? "Der noch offene Interessent bekommt" : `Die ${offene} noch offenen Interessenten bekommen`} den Stand „abgesagt“. Verschickt wird nichts – bitte sagen Sie selbst Bescheid.</p>}
                />
              )}
            </div>
            <InteressentenListe grenze={SICHTBAR_HAUPTLISTE} interessenten={interessenten.eintraege} heute={heute} leerText={n.offen ? "Noch keine Interessenten." : "Keine Interessenten mehr gespeichert."} />
            {interessenten.gesamt > interessenten.eintraege.length && <Verweis href={`/interessenten/alle?ort=wohnung:${n.wohnungId}&stand=alle`} className="mt-2 text-sm">{`Alle ${interessenten.gesamt}`}</Verweis>}
          </section>
          <div className="raster-karte items-start">
            {n.offen && <TermineKarte interessenten={interessenten.eintraege} heute={heute} />}
            {vorgaben && (
              <Karte>
                <KarteKopf titel="Offener Link" />
                <KarteInhalt>{vorgaben.vermieterFehlt ? <p className="text-sm text-gedaempft">Erst möglich, wenn Name und Anschrift des Vermieters eingetragen sind.</p> : <OffenerLink wohnungId={n.wohnungId} link={link} vorgaben={vorgaben} />}</KarteInhalt>
              </Karte>
            )}
          </div>
          {links.gesamt > 0 && (
            <section aria-labelledby="nv-links" data-testid="links-der-einheit">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 id="nv-links" className="text-base font-semibold tracking-tight">Offene Links an Interessenten ({links.gesamt})</h2>
                {links.gesamt > links.eintraege.length && <Verweis href={`/interessenten/links?neuvermietung=${id}`} className="text-sm">Alle anzeigen</Verweis>}
              </div>
              <LinkListe grenze={SICHTBAR} links={links.eintraege} jetzt={new Date()} leerText="Keine offenen Links." />
            </section>
          )}
        </div>
      </div>
    </>
  );
}
