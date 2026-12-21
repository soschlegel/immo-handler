import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Eraser, ListFilter, Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmailListe } from "@/components/emails/email-liste";
import { ortOptionen } from "@/components/emails/optionen";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Karte } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { leseDatum } from "@/lib/datum";
import { leseOrt } from "@/lib/dokument-ort";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { istEingeschraenkt } from "@/server/access/sicht";
import { listeOrte } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";

export const metadata: Metadata = { title: "Postfach" };

type Suche = Record<string, string | string[] | undefined>;

function wert(s: Suche, name: string): string {
  const w = s[name];
  return typeof w === "string" ? w.slice(0, 200) : "";
}

export default async function PostfachSeite({ searchParams }: PageProps<"/postfach">) {
  const akteur = await akteurFuerSeite();
  const s = (await searchParams) as Suche;
  const nicht = wert(s, "nicht") === "1";
  const ortWert = wert(s, "ort");
  const ort = ortWert ? leseOrt({ ort: ortWert }) : null;
  const absender = wert(s, "absender");
  const von = leseDatum(wert(s, "von"));
  const bis = leseDatum(wert(s, "bis"));
  const q = wert(s, "q");
  const seite = Number(wert(s, "seite")) || 1;

  const [liste, orte] = await Promise.all([
    listeEmails(akteur, { nichtZugeordnet: nicht ? true : undefined, ort, absender, von, bis, q, seite }),
    listeOrte(akteur, { auchKandidaten: auchKandidaten(s) }),
  ]);
  const optionen = ortOptionen(orte);
  const gefiltert = Boolean(nicht || ort || absender || von || bis || q);

  const link = (neueSeite: number) => {
    const p = new URLSearchParams();
    for (const n of ["nicht", "ort", "absender", "von", "bis", "q"]) if (wert(s, n)) p.set(n, wert(s, n));
    if (neueSeite > 1) p.set("seite", String(neueSeite));
    const t = p.toString();
    return t ? `/postfach?${t}` : "/postfach";
  };

  return (
    <>
      <Seitenkopf
        titel="Postfach"
        beschreibung="E-Mails hinterlegter Adressen aus Gmail (nur gelesen): zuordnen, Regeln, Anhänge."
        aktionen={
          <>
            {darfVerwalten(akteur) && (
              <Link href="/postfach/bereinigen" className={buttonKlassen("geist", "klein")}>
                <Eraser aria-hidden />
                Bereinigen
              </Link>
            )}
            {/* Regeln wirken auf alle Postfächer: für eingeschränkte Sicht gesperrt (Paket „zugang“). */}
            {!istEingeschraenkt(akteur) && (
              <Link href="/postfach/regeln" className={buttonKlassen("sekundaer", "klein")}>
                <Settings2 aria-hidden />
                Regeln
              </Link>
            )}
          </>
        }
      />
      <KandidatenUmschalter pfad="/postfach" suche={s as Record<string, string | string[] | undefined>} className="-mt-2 mb-4" />

      <Karte className="mb-6 p-4">
        <form method="get" action="/postfach" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <label className="flex flex-col gap-1.5 text-sm font-medium lg:col-span-2">
            Suche in Betreff und Absender
            <Eingabefeld type="search" name="q" defaultValue={q} placeholder="z. B. Hausgeld" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Absender
            <Eingabefeld type="text" name="absender" defaultValue={absender} placeholder="Name oder Adresse" />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Ort
            <Auswahl name="ort" optionen={optionen} leer="alle" defaultValue={ortWert} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Von
            <Eingabefeld type="date" name="von" defaultValue={wert(s, "von")} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Bis
            <Eingabefeld type="date" name="bis" defaultValue={wert(s, "bis")} />
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-6">
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" name="nicht" value="1" defaultChecked={nicht} className="size-4 accent-akzent" />
              nur ohne Ort
            </label>
            <span className="flex-1" />
            {gefiltert && (
              <Link href="/postfach" className={buttonKlassen("geist", "klein")}>
                Filter zurücksetzen
              </Link>
            )}
            <button type="submit" className={buttonKlassen("primaer", "klein")}>
              <ListFilter aria-hidden />
              Anwenden
            </button>
          </div>
        </form>
      </Karte>

      <EmailListe
        emails={liste.eintraege}
        ueberschrift={`${liste.gesamt} ${liste.gesamt === 1 ? "E-Mail" : "E-Mails"}${gefiltert ? " (gefiltert)" : ""}`}
        leerText={gefiltert ? "Keine E-Mail passt zu diesen Filtern." : undefined}
      />

      {liste.seiten > 1 && (
        <nav aria-label="Seiten" className="mt-4 flex items-center justify-between gap-3 text-sm">
          {liste.seite > 1 ? (
            <Link href={link(liste.seite - 1)} className={buttonKlassen("sekundaer", "klein")}>
              Neuere
            </Link>
          ) : (
            <span />
          )}
          <span className="text-gedaempft">
            Seite {liste.seite} von {liste.seiten}
          </span>
          {liste.seite < liste.seiten ? (
            <Link href={link(liste.seite + 1)} className={buttonKlassen("sekundaer", "klein")}>
              Ältere
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
