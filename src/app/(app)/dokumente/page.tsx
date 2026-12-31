// Alle Dokumente (Paket „dokumente“): über alle Orte, mit Filtern in der Adresse. Rechte und Abfrage: `dokument-uebersicht.ts`.

import { FileText, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { UebersichtFilterFormular } from "@/components/dokumente/uebersicht-filter";
import { UebersichtListe } from "@/components/dokumente/uebersicht-liste";
import { LeereListe } from "@/components/einrichtung/leere-liste";
import { ortOptionen } from "@/components/emails/optionen";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { Verweis } from "@/components/ui/verweis";
import type { DokumentKategorie } from "@/generated/prisma/client";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { leseOrt } from "@/lib/dokument-ort";
import { istEingegrenzt, leseUebersichtWerte, uebersichtHref } from "@/lib/dokumente/uebersicht-filter";
import { akteurFuerSeite } from "@/server/access/akteur";
import { dokumentJahre, listeAlleDokumente } from "@/server/dienste/dokument-uebersicht";
import { listeOrte } from "@/server/dienste/dokumente";
import { vorgangFilter } from "@/components/vorgang/felder";
import { darfEingang } from "@/server/dienste/eingang";
import { ladeErsteSchritte } from "@/server/dienste/einrichtung";

export const metadata: Metadata = { title: "Alle Dokumente" };

export default async function AlleDokumenteSeite({ searchParams }: PageProps<"/dokumente">) {
  const akteur = await akteurFuerSeite();
  const suche = await searchParams;
  const werte = leseUebersichtWerte(suche);
  const kandidaten = werte.kandidaten === "1";
  const [liste, o, jahre] = await Promise.all([
    listeAlleDokumente(akteur, {
      ort: werte.ort ? leseOrt({ ort: werte.ort }) : null,
      kategorie: (werte.kategorie || undefined) as DokumentKategorie | undefined,
      jahr: werte.jahr ? Number(werte.jahr) : null,
      fuerMieter: werte.mieter === "1",
      ohneBelegdatum: werte.ohnedatum === "1",
      mitVorgang: vorgangFilter(werte.vorgang),
      suche: werte.q,
      auchKandidaten: kandidaten,
      sortierung: werte.sortierung === "titel" ? "titel" : "datum",
      seite: Number(suche.seite) || 1,
    }),
    listeOrte(akteur, { auchKandidaten: kandidaten }),
    dokumentJahre(akteur),
  ]);
  const ziele = ortOptionen(o);
  // Von einem Kaufkandidaten oder einer Abrechnung hierher: Der gesetzte Filter bleibt sichtbar, auch wenn er nicht zur Wahl steht.
  const orte = ortOptionen(o, false);
  if (werte.ort && !orte.some((x) => x.wert === werte.ort)) orte.unshift({ wert: werte.ort, text: ziele.find((x) => x.wert === werte.ort)?.text ?? "ausgewählter Ort" });
  const eingegrenzt = istEingegrenzt(werte);

  return (
    <>
      <Seitenkopf titel="Alle Dokumente" erklaerung="Dokumente aller Objekte, Einheiten, Mietverhältnisse und Abrechnungen, die Sie sehen dürfen. Hochladen am Ort oder im Eingang." />
      <UebersichtFilterFormular werte={werte} orte={orte} jahre={jahre} mitFreigabe={sichtbarFuer(akteur)("mieterzugang")} />
      {liste.gesamt > 0 ? (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-gedaempft">
            <p>
              {liste.gesamt} {liste.gesamt === 1 ? "Dokument" : "Dokumente"}
              {eingegrenzt && " (gefiltert)"}
            </p>
            {werte.q && <ImTextSuchen q={werte.q} />}
          </div>
          {/* Eigene Grenze (Paket „listen“, wie bei den Buchungen): Kopf und Filter werden zuerst bereit, dann die Zeilen. */}
          <Suspense fallback={null}>
            <UebersichtListe dokumente={liste.eintraege} orte={ziele} />
          </Suspense>
          <Seitenwahl seite={liste.seite} seiten={liste.seiten} href={(seite) => uebersichtHref(werte, seite)} zeitlich={werte.sortierung !== "titel"} />
        </>
      ) : liste.vorhanden === 0 ? (
        <LeereListe
          lage={await ladeErsteSchritte(akteur)}
          voraussetzung="objekt"
          icon={FileText}
          titel="Noch keine Dokumente"
          text="Hier stehen später alle Verträge, Schreiben, Rechnungen und Abrechnungen, gleich an welchem Ort sie liegen."
          aktion={
            darfEingang(akteur) && (
              <Link href="/eingang?formular=eingang-neu" className={buttonKlassen("primaer")}>
                Beleg oder Dokument hinzufügen
              </Link>
            )
          }
        />
      ) : eingegrenzt ? (
        <LeererZustand
          icon={Search}
          titel="Kein Dokument passt zu diesen Filtern"
          text={werte.q ? "Gesucht wurde nur in Titel und Dateiname." : undefined}
          aktion={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link href={uebersichtHref({ kandidaten: werte.kandidaten, sortierung: werte.sortierung })} className={buttonKlassen("sekundaer")}>
                Alle Dokumente zeigen
              </Link>
              {werte.q && <ImTextSuchen q={werte.q} />}
            </div>
          }
        />
      ) : (
        <LeererZustand
          icon={FileText}
          titel="Keine Dokumente im Bestand"
          text="Die vorhandenen Dokumente gehören zu Kaufkandidaten oder verworfenen Objekten."
          aktion={
            <Link href={uebersichtHref({ ...werte, kandidaten: "1" })} className={buttonKlassen("sekundaer")}>
              Auch diese zeigen
            </Link>
          }
        />
      )}
    </>
  );
}

const ImTextSuchen = ({ q }: { q: string }) => <Verweis href={`/suche?q=${encodeURIComponent(q)}`} className="inline-flex min-h-10 items-center text-sm">„{q}“ im Text suchen</Verweis>;
