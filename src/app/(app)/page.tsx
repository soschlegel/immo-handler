import { Building2, DoorOpen, Inbox, KeyRound, Receipt, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ausgewogeneSpalten } from "@/lib/ausgewogene-spalten";
import { abrechnungTitel, STATUS } from "@/components/abrechnungen/felder";
import { absenderAnzeige, emailZuordnung, ZEITPUNKT } from "@/components/emails/anzeige";
import { InstallHinweis } from "@/components/pwa/install-hinweis";
import { SichtHinweis } from "@/components/rahmen/sicht-hinweis";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { cn } from "@/lib/cn";
import { formatiereEuro } from "@/lib/geld";
import { akteurFuerSeite } from "@/server/access/akteur";
import { istEingeschraenkt } from "@/server/access/sicht";
import { listeOffeneAbrechnungen } from "@/server/dienste/abrechnungen";
import { RueckstaendeKarte } from "@/components/mietkonto/rueckstaende-karte";
import { listeMietrueckstaende } from "@/server/dienste/mietkonto";
import { FristenKarte } from "@/components/nebenkosten/fristen-karte";
import { nebenkostenFristen } from "@/server/dienste/nebenkosten-fristen";
import { neuesteEmails } from "@/server/dienste/emails";
import { ladeKennzahlen } from "@/server/dienste/uebersicht";
import { AufgabenVertraegeKarten } from "@/components/aufgaben/uebersicht-karten";
import { heute as heuteBerechnen } from "@/lib/datum";
import { listeAufgaben } from "@/server/dienste/aufgaben";
import { listeVertraege } from "@/server/dienste/vertraege";
import { Meldung } from "@/components/ui/meldung";
import { BESTAETIGUNG_HREF, bestaetigungsHinweis } from "@/lib/email-bestaetigung-hinweis";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { listeUnbestaetigteEmails } from "@/server/dienste/email-bestaetigung";
import { EinrichtungsKarte } from "@/components/einrichtung/uebersicht-karte";
import { ErsterTag } from "@/components/einrichtung/erster-tag";
import { einrichtungsKarte, ladeErsteSchritte } from "@/server/dienste/einrichtung";

export const metadata: Metadata = { title: "Übersicht" };

function begruessung(stunde: number): string {
  if (stunde < 11) return "Guten Morgen";
  if (stunde < 18) return "Guten Tag";
  return "Guten Abend";
}

export default async function UebersichtSeite() {
  const akteur = await akteurFuerSeite();
  // Teil C (Paket „kaufrechner“): Adressen eingeschränkter Personen, die auf Bestätigung warten – nur ADMIN.
  const admin = darfVerwalten(akteur);
  const [zahlen, offen, mails, aufgaben, vertraege, unbestaetigt, rueckstaende, fristen, einrichtung, erste] = await Promise.all([
    ladeKennzahlen(akteur),
    listeOffeneAbrechnungen(akteur),
    neuesteEmails(akteur, 5),
    listeAufgaben(akteur, { status: "offen", proSeite: 5 }),
    listeVertraege(akteur, { handeln: true, proSeite: 5 }),
    admin ? listeUnbestaetigteEmails(akteur) : [],
    listeMietrueckstaende(akteur),
    nebenkostenFristen(akteur),
    // Paket „einstieg“: Karte „Einrichten“, solange Nötiges fehlt; ohne Wohnobjekt der geführte Einstieg
    einrichtungsKarte(akteur),
    ladeErsteSchritte(akteur),
  ]);
  const ersterTag = !erste.schritte.some((s) => s.id === "objekt" && s.stand === "erledigt");
  const bestaetigung = bestaetigungsHinweis(unbestaetigt.length, admin);
  const heute = heuteBerechnen();
  const stunde = Number(
    new Intl.DateTimeFormat("de-DE", { hour: "numeric", hour12: false, timeZone: "Europe/Berlin" }).format(
      new Date(),
    ),
  );
  const vorname = akteur.nutzer.name?.split(" ")[0];

  const kennzahlen = [
    { titel: "Wohnobjekte", icon: Building2, wert: String(zahlen.wohnobjekte), href: "/wohnobjekte" },
    { titel: "Einheiten", icon: DoorOpen, wert: String(zahlen.wohnungen), href: "/wohnungen" },
    // Selbst genutzte Einheiten zählen nicht als leer (Paket „Häuser“); die dritte Zahl nur, wenn es welche gibt.
    zahlen.selbstGenutzt > 0
      ? {
          titel: "Vermietet / selbst / leer",
          icon: KeyRound,
          wert: `${zahlen.vermietet} / ${zahlen.selbstGenutzt} / ${zahlen.leer}`,
          href: "/wohnungen",
        }
      : { titel: "Vermietet / leer", icon: KeyRound, wert: `${zahlen.vermietet} / ${zahlen.leer}`, href: "/mieter" },
    { titel: "Kaltmiete im Monat", icon: Wallet, wert: formatiereEuro(zahlen.kaltmieteCent) },
  ];

  // Paket „breitbild2“: geschätzte Höhen der Karten (px) in ihrer Reihenfolge, damit keine kurze Karte allein in einer Spalte steht.
  const zeilen = (anzahl: number) => 80 + Math.max(1, anzahl) * 60;
  const spalten = ausgewogeneSpalten(
    [
      zeilen(Math.min(rueckstaende.length, 6)),
      fristen.length > 0 ? 40 + zeilen(new Set(fristen.map((f) => f.wohnung.wohnobjekt)).size) : 0,
      zeilen(offen.liste.length),
      zeilen(mails.eintraege.length),
      aufgaben.eintraege.length > 0 ? zeilen(aufgaben.eintraege.length) : 0,
      vertraege.eintraege.length > 0 ? zeilen(vertraege.eintraege.length) : 0,
    ].filter((h) => h > 0),
  );

  return (
    <>
      <Seitenkopf
        titel={`${begruessung(stunde)}${vorname ? `, ${vorname}` : ""}`}
        beschreibung="Ihr Bestand auf einen Blick."
      />
      <InstallHinweis hilfe="/hilfe#app-installieren" className="-mt-2 mb-6" />
      {istEingeschraenkt(akteur) && <SichtHinweis className="-mt-2 mb-6" />}
      {bestaetigung && (
        <Meldung ton="hinweis" className="mb-6">
          {bestaetigung}{" "}
          <Link href={BESTAETIGUNG_HREF} className="underline underline-offset-4">
            E-Mail-Zuordnung bestätigen
          </Link>
        </Meldung>
      )}

      {ersterTag ? (
        <ErsterTag daten={erste} />
      ) : (
        <>
      {/* Paket „breitbild“: „Einrichten“ und die Kennzahlen nebeneinander, darunter alle Karten in ausgeglichenen Spalten. */}
      <div className={cn("mb-6 grid gap-6", einrichtung && "xl:grid-cols-2")}>
      {einrichtung && <EinrichtungsKarte karte={einrichtung} wegklicken={akteur.art === "sitzung"} />}
      <section aria-label="Kennzahlen" className={einrichtung ? "grid grid-cols-2 gap-3 sm:gap-4" : "raster-kennzahl"}>
        {kennzahlen.map(({ titel, icon: Icon, wert, href }) => {
          const inhalt = (
            <Karte className="h-full p-3.5 transition-colors sm:p-5">
              <div className="flex items-start justify-between gap-2 text-gedaempft">
                <span className="text-xs font-medium sm:text-sm">{titel}</span>
                <Icon className="size-4 shrink-0" aria-hidden />
              </div>
              <p className="mt-2 text-lg font-semibold tracking-tight tabular-nums sm:mt-3 sm:text-2xl">{wert}</p>
            </Karte>
          );
          return href ? (
            <Link key={titel} href={href} className="group block [&>div]:group-hover:border-rand-stark">
              {inhalt}
            </Link>
          ) : (
            <div key={titel}>{inhalt}</div>
          );
        })}
      </section>
      </div>

      <div className="spalten-breit" style={{ "--anzahl": spalten } as CSSProperties}>
      <RueckstaendeKarte eintraege={rueckstaende} />
      <FristenKarte fristen={fristen} schreiben={darfSchreiben(akteur)} />
        <Karte>
          <KarteKopf
            titel="Offene Abrechnungen"
            beschreibung={offen.gesamt > 0 ? `${offen.gesamt} im Entwurf, erhalten oder versendet` : undefined}
            aktionen={
              offen.gesamt > offen.liste.length && (
                <Link href="/abrechnungen" className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
                  Alle
                </Link>
              )
            }
          />
          {offen.liste.length === 0 ? (
            <KarteInhalt className="flex items-center gap-3 text-sm text-gedaempft">
              <Receipt className="size-4 shrink-0" aria-hidden />
              Keine offenen Abrechnungen.
            </KarteInhalt>
          ) : (
            <ul className="divide-y divide-rand">
              {offen.liste.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/abrechnungen/${a.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-flaeche-2/50"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{abrechnungTitel(a)}</span>
                      <span className="block truncate text-xs text-gedaempft">
                        {a.wohnung.wohnobjekt.name} · {a.wohnung.bezeichnung}
                        {a.mietverhaeltnis && ` · an ${a.mietverhaeltnis.mieter.map((m) => m.name).join(", ")}`}
                      </span>
                    </span>
                    <Abzeichen ton={STATUS[a.status].ton}>{STATUS[a.status].text}</Abzeichen>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Karte>
        <Karte>
          <KarteKopf
            titel="Neueste E-Mails"
            beschreibung={mails.nichtZugeordnet > 0 ? `${mails.nichtZugeordnet} ohne Ort` : undefined}
            aktionen={
              mails.eintraege.length > 0 && (
                <Link href="/postfach" className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
                  Postfach
                </Link>
              )
            }
          />
          {mails.eintraege.length === 0 ? (
            <KarteInhalt className="flex items-center gap-3 text-sm text-gedaempft">
              <Inbox className="size-4 shrink-0" aria-hidden />
              {!istEingeschraenkt(akteur)
                ? "Noch keine E-Mails. Gmail verbindet ein Administrator unter Einstellungen › Automatik."
                : "Noch keine E-Mails zu Ihren Objekten. Ein eigenes Gmail-Postfach (falls für Sie freigeschaltet) verbinden Sie unter Konto."}
            </KarteInhalt>
          ) : (
            <ul className="divide-y divide-rand">
              {mails.eintraege.map((e) => {
                const ort = emailZuordnung(e);
                return (
                  <li key={e.id}>
                    <Link href={`/postfach/${e.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-flaeche-2/50">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{e.betreff || "(ohne Betreff)"}</span>
                        <span className="block truncate text-xs text-gedaempft">
                          {ZEITPUNKT.format(e.datum)} · {absenderAnzeige(e.von)}
                          {ort && ` · ${ort.text}`}
                        </span>
                      </span>
                      {!ort && <Abzeichen ton="warnung">nicht zugeordnet</Abzeichen>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Karte>
      <AufgabenVertraegeKarten aufgaben={aufgaben} vertraege={vertraege} heute={heute} />
      </div>
        </>
      )}

      <p className="mt-8 text-sm text-gedaempft">
        Fragen zur Bedienung und das Änderungsprotokoll stehen unter{" "}
        <Link href="/hilfe" className="font-medium text-akzent underline-offset-4 hover:underline">
          Hilfe
        </Link>
        . Was für Abrechnungen und Steuer-Report noch fehlt, zeigt{" "}
        <Link href="/einrichten" className="font-medium text-akzent underline-offset-4 hover:underline">
          Einrichten
        </Link>
        .
      </p>
    </>
  );
}
