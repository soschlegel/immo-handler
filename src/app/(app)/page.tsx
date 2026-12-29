import { Building2, ChartColumn, DoorOpen, KeyRound, Wallet, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { OffeneAbrechnungenKarte } from "@/components/abrechnungen/offene-karte";
import { AufgabenVertraegeKarten } from "@/components/aufgaben/uebersicht-karten";
import { ErsterTag } from "@/components/einrichtung/erster-tag";
import { EinrichtungsKarte } from "@/components/einrichtung/uebersicht-karte";
import { NeuesteEmailsKarte } from "@/components/emails/neueste-karte";
import { RueckstaendeKarte } from "@/components/mietkonto/rueckstaende-karte";
import { InstallHinweis } from "@/components/pwa/install-hinweis";
import { SichtHinweis } from "@/components/rahmen/sicht-hinweis";
import { AlsNaechstesKarte } from "@/components/uebersicht/als-naechstes-karte";
import { KARTEN_ZEILEN } from "@/components/uebersicht/kurze-karte";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { ohnePruefung, ohneQuelle, sichtbarFuer } from "@/lib/ansicht/bereiche";
import { ausgewogeneSpalten } from "@/lib/ausgewogene-spalten";
import { cn } from "@/lib/cn";
import { heute as heuteBerechnen } from "@/lib/datum";
import { BESTAETIGUNG_HREF, bestaetigungsHinweis } from "@/lib/email-bestaetigung-hinweis";
import { formatiereEuro } from "@/lib/geld";
import { doppelteZuFristen } from "@/lib/mietverhaeltnis/offene-punkte";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { istEingeschraenkt } from "@/server/access/sicht";
import { listeOffeneAbrechnungen } from "@/server/dienste/abrechnungen";
import { ladeAlsNaechstes } from "@/server/dienste/als-naechstes";
import { listeAufgaben } from "@/server/dienste/aufgaben";
import { ladeUeberschussDiesesJahr } from "@/server/dienste/auswertungen";
import { einrichtungsKarte, ladeErsteSchritte } from "@/server/dienste/einrichtung";
import { listeUnbestaetigteEmails } from "@/server/dienste/email-bestaetigung";
import { neuesteEmails } from "@/server/dienste/emails";
import { listeMietrueckstaende } from "@/server/dienste/mietkonto";
import { nebenkostenFristen } from "@/server/dienste/nebenkosten-fristen";
import { ladeKennzahlen } from "@/server/dienste/uebersicht";
import { listeVertraege } from "@/server/dienste/vertraege";

export const metadata: Metadata = { title: "Übersicht" };

/** Am Handy stehen die Kacheln zu zweit; eine übrige letzte nimmt die ganze Zeile. */
const LETZTE_BREIT = "max-sm:last:odd:col-span-full";

function begruessung(stunde: number): string {
  if (stunde < 11) return "Guten Morgen";
  if (stunde < 18) return "Guten Tag";
  return "Guten Abend";
}

export default async function UebersichtSeite() {
  const akteur = await akteurFuerSeite();
  // Teil C (Paket „kaufrechner“): Adressen eingeschränkter Personen, die auf Bestätigung warten – nur ADMIN.
  const admin = darfVerwalten(akteur);
  // Paket „ansicht“: Was ausgeblendet ist, wird gar nicht erst geladen.
  const sichtbar = sichtbarFuer(akteur);
  const mitMiete = sichtbar("mietkonto");
  const mitNebenkosten = sichtbar("nebenkosten");
  const ladeMails = neuesteEmails(akteur, KARTEN_ZEILEN);
  const ladeFristen = mitNebenkosten ? nebenkostenFristen(akteur) : Promise.resolve([]);
  const ladeNaechstes = ladeAlsNaechstes(akteur, { ohne: ohneQuelle(akteur) });
  const [naechstes, zahlen, offen, mails, aufgaben, vertraege, unbestaetigt, rueckstaende, fristen, einrichtung, erste, ueberschuss] = await Promise.all([
    ladeNaechstes,
    ladeKennzahlen(akteur),
    // Entwürfe mit Frist stehen in derselben Karte schon als Frist.
    ladeFristen.then((f) => listeOffeneAbrechnungen(akteur, KARTEN_ZEILEN, { nurHausgeld: !mitNebenkosten, ausser: f.flatMap((x) => x.abrechnungId ?? []) })),
    ladeMails,
    // Was als Frist dasteht, erscheint nicht noch einmal als Aufgabe (und zählt nicht mit). Oben Stehendes fällt schon in der Abfrage weg.
    Promise.all([ladeFristen, ladeNaechstes]).then(([f, n]) => listeAufgaben(akteur, { status: "offen", proSeite: KARTEN_ZEILEN, ausserIds: [...(n.gezeigt.get("aufgabe") ?? [])], ohneAnlaesse: [...doppelteZuFristen(f), ...n.ohneAnlaesse] })),
    listeVertraege(akteur, { handeln: true, proSeite: 50 }),
    admin ? listeUnbestaetigteEmails(akteur) : [],
    mitMiete ? listeMietrueckstaende(akteur) : [],
    ladeFristen,
    // Paket „einstieg“: Karte „Einrichten“, solange Nötiges fehlt; ohne Wohnobjekt der geführte Einstieg
    einrichtungsKarte(akteur, { ohne: ohnePruefung(akteur) }),
    ladeErsteSchritte(akteur),
    // Paket „feinschliff“: wie der Menüpunkt „Auswertungen“ nicht in der Ansicht „Eigenheim“
    sichtbar("steuerVermietung") ? ladeUeberschussDiesesJahr(akteur) : null,
  ]);
  // Paket „startseite“: Was oben steht (einzeln oder in einer Sammelzeile), lassen die Karten darunter weg.
  const oben = (quelle: string) => naechstes.gezeigt.get(quelle) ?? new Set<string>();
  const weitereFristen = fristen.filter((f) => !oben("nebenkosten").has(f.mietverhaeltnisId));
  const weitereVertraege = vertraege.eintraege.filter((v) => !oben("vertrag").has(v.id)).slice(0, KARTEN_ZEILEN);
  const weitereRueckstaende = rueckstaende.filter((r) => !oben("rueckstand").has(r.id)).length;
  const ersterTag = !erste.schritte.some((s) => s.id === "objekt" && s.stand === "erledigt");
  const bestaetigung = bestaetigungsHinweis(unbestaetigt.length, admin);
  const heute = heuteBerechnen();
  const stunde = Number(
    new Intl.DateTimeFormat("de-DE", { hour: "numeric", hour12: false, timeZone: "Europe/Berlin" }).format(
      new Date(),
    ),
  );
  const vorname = akteur.nutzer.name?.split(" ")[0];

  const kennzahlen: { titel: string; icon: LucideIcon; wert: string; href?: string; negativ?: boolean }[] = [
    { titel: "Wohnobjekte", icon: Building2, wert: String(zahlen.wohnobjekte), href: "/wohnobjekte" },
    { titel: "Einheiten", icon: DoorOpen, wert: String(zahlen.wohnungen), href: "/wohnungen" },
    ...(!sichtbar("mietverhaeltnisse")
      ? zahlen.selbstGenutzt > 0
        ? [{ titel: "Selbst genutzt", icon: KeyRound, wert: String(zahlen.selbstGenutzt), href: "/wohnungen?belegung=selbst" }]
        : []
      : [
    // Selbst genutzte Einheiten zählen nicht als leer (Paket „Häuser“); die dritte Zahl nur, wenn es welche gibt.
    zahlen.selbstGenutzt > 0
      ? {
          titel: "Vermietet / selbst / leer",
          icon: KeyRound,
          wert: `${zahlen.vermietet} / ${zahlen.selbstGenutzt} / ${zahlen.leer}`,
          href: "/wohnungen",
        }
      : { titel: "Vermietet / leer", icon: KeyRound, wert: `${zahlen.vermietet} / ${zahlen.leer}`, href: "/mieter" },
      ]),
    ...(mitMiete ? [{ titel: "Kaltmiete im Monat", icon: Wallet, wert: formatiereEuro(zahlen.kaltmieteCent), href: undefined }] : []),
    ...(ueberschuss ? [{ titel: "Überschuss dieses Jahr", icon: ChartColumn, wert: formatiereEuro(ueberschuss.ueberschussCent), href: `/auswertungen?reiter=ueberschuss&von=${ueberschuss.jahr}&bis=${ueberschuss.jahr}`, negativ: ueberschuss.ueberschussCent < 0 }] : []),
  ];

  // „Einrichten“ hat nie einen Termin: oben nur, wenn sonst nichts ansteht.
  const einrichtungOben = naechstes.zeilen.length === 0;
  const einrichtungsKarteAnzeige = einrichtung && <EinrichtungsKarte karte={einrichtung} wegklicken={akteur.art === "sitzung"} knapp={!einrichtungOben} className={einrichtungOben ? "mb-6" : undefined} />;

  // Paket „breitbild2“: geschätzte Höhen der Karten (px) in ihrer Reihenfolge, damit keine kurze Karte allein in einer Spalte steht.
  const zeilen = (anzahl: number) => (anzahl > 0 ? 80 + Math.min(anzahl, KARTEN_ZEILEN) * 60 : 0);
  const spalten = ausgewogeneSpalten(
    [
      zeilen(weitereRueckstaende),
      zeilen(new Set(weitereFristen.map((f) => f.wohnung.wohnobjekt)).size + offen.liste.length),
      zeilen(aufgaben.eintraege.length),
      zeilen(weitereVertraege.length),
      zeilen(mails.eintraege.length),
      einrichtung && !einrichtungOben ? 220 : 0,
    ].filter((h) => h > 0),
  );

  const hinweise = (
    <>
      <InstallHinweis hilfe="/hilfe#app-installieren" className="mb-6" />
      {istEingeschraenkt(akteur) && <SichtHinweis className="mb-6" />}
      {bestaetigung && (
        <Meldung ton="hinweis" className="mb-6">
          {bestaetigung}{" "}
          <Verweis imText href={BESTAETIGUNG_HREF}>E-Mail-Zuordnung bestätigen</Verweis>
        </Meldung>
      )}
    </>
  );

  return (
    <>
      <Seitenkopf
        titel={`${begruessung(stunde)}${vorname ? `, ${vorname}` : ""}`}
      />
      {ersterTag ? (
        <>
          {hinweise}
          <ErsterTag daten={erste} />
        </>
      ) : (
        <>
      <AlsNaechstesKarte zeilen={naechstes.zeilen} gesamt={naechstes.gesamt} umsaetze={naechstes.umsaetze} />
      {einrichtungOben && einrichtungsKarteAnzeige}
      {hinweise}
      <section aria-label="Kennzahlen" className="raster-kennzahl mb-6">
        {kennzahlen.map(({ titel, icon: Icon, wert, href, negativ }) => {
          const inhalt = (
            <Karte className="h-full p-3.5 transition-colors sm:p-5">
              <div className="flex items-start justify-between gap-2 text-gedaempft">
                <span className="text-xs font-medium sm:text-sm">{titel}</span>
                <Icon className="size-4 shrink-0" aria-hidden />
              </div>
              <p className={cn("mt-2 text-lg font-semibold tracking-tight tabular-nums sm:mt-3 sm:text-2xl", negativ && "text-fehler")}>{wert}</p>
            </Karte>
          );
          return href ? (
            <ZeilenLink art="kachel" key={titel} href={href} className={LETZTE_BREIT}>{inhalt}</ZeilenLink>
          ) : (
            <div key={titel} className={LETZTE_BREIT}>{inhalt}</div>
          );
        })}
      </section>

      <div className="spalten-breit" style={{ "--anzahl": spalten } as CSSProperties}>
        {mitMiete && <RueckstaendeKarte eintraege={rueckstaende} ohne={oben("rueckstand")} />}
        <OffeneAbrechnungenKarte fristen={weitereFristen} uebrige={offen} schreiben={darfSchreiben(akteur)} href={mitNebenkosten ? "/abrechnungen" : "/abrechnungen?art=HAUSGELD"} />
        <AufgabenVertraegeKarten aufgaben={aufgaben} vertraege={{ ...vertraege, eintraege: weitereVertraege }} heute={heute} />
        <NeuesteEmailsKarte mails={mails} />
        {!einrichtungOben && einrichtungsKarteAnzeige}
      </div>
        </>
      )}

      <p className="mt-8 text-sm text-gedaempft">
        Fragen zur Bedienung und das Änderungsprotokoll stehen unter{" "}
        <Verweis imText href="/hilfe">Hilfe</Verweis>
        . Was für Abrechnungen und Steuer-Report noch fehlt, zeigt{" "}
        <Verweis imText href="/einrichten">Einrichten</Verweis>
        .
      </p>
    </>
  );
}
