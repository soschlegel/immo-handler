import { auchKandidaten, KandidatenFeld, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Eraser, ListFilter, Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmailListe } from "@/components/emails/email-liste";
import { ortOptionen } from "@/components/emails/optionen";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { Auswahl } from "@/components/ui/auswahl";
import { VORGANG_FILTER_OPTIONEN, vorgangFilter } from "@/components/vorgang/felder";
import { buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Karte } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { leseDatum } from "@/lib/datum";
import { leseOrt } from "@/lib/dokument-ort";
import { formatiereDatum } from "@/lib/datum";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { istEingeschraenkt } from "@/server/access/sicht";
import { listeOrte } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";
import { FilterKlappe } from "@/components/ui/filter-klappe";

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
  const vorgang = ["mit", "ohne"].includes(wert(s, "vorgang")) ? wert(s, "vorgang") : "";
  const kandidaten = auchKandidaten(s);

  const [liste, orte] = await Promise.all([
    listeEmails(akteur, { nichtZugeordnet: nicht ? true : undefined, ort, absender, von, bis, q, seite, mitVorgang: vorgangFilter(vorgang) }),
    listeOrte(akteur, { auchKandidaten: kandidaten }),
  ]);
  const optionen = ortOptionen(orte);
  const gefiltert = Boolean(nicht || ort || absender || von || bis || q || vorgang);

  const marken = filterMarken("/postfach", { ...Object.fromEntries(["nicht", "ort", "absender", "von", "bis", "q", "vorgang"].map((n) => [n, wert(s, n)])), kandidaten: kandidaten ? "1" : "" }, [
    q !== "" && { name: "q", text: `Suche: ${q}` },
    absender !== "" && { name: "absender", text: `Absender: ${absender}` },
    ort !== null && { name: "ort", text: filterText("Ort", optionen, ortWert) },
    von !== null && { name: "von", text: `von ${formatiereDatum(von)}` },
    bis !== null && { name: "bis", text: `bis ${formatiereDatum(bis)}` },
    vorgang !== "" && { name: "vorgang", text: `${vorgang} Vorgang` },
    nicht && { name: "nicht", text: "nur ohne Ort" },
    kandidaten && { name: "kandidaten", text: "auch Kaufkandidaten" },
  ]);

  const link = (neueSeite: number) => {
    const p = new URLSearchParams();
    for (const n of ["nicht", "ort", "absender", "von", "bis", "q", "vorgang"]) if (wert(s, n)) p.set(n, wert(s, n));
    if (kandidaten) p.set("kandidaten", "1");
    if (neueSeite > 1) p.set("seite", String(neueSeite));
    const t = p.toString();
    return t ? `/postfach?${t}` : "/postfach";
  };

  return (
    <>
      <Seitenkopf
        titel="Postfach"
        erklaerung="E-Mails hinterlegter Adressen aus Gmail: zuordnen, beantworten, Regeln, Anhänge."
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
      <FilterKlappe marken={marken} vorweg={<KandidatenUmschalter pfad="/postfach" suche={s as Record<string, string | string[] | undefined>} className="self-start sm:-mt-2" />}>
        <form method="get" action="/postfach" className="grid gap-3 @lg:grid-cols-2 @4xl:grid-cols-7 @4xl:items-end">
          <KandidatenFeld aktiv={kandidaten} />
          <label className="flex flex-col gap-1.5 text-sm font-medium @4xl:col-span-2">
            Suche in Betreff und Absender
            <Eingabefeld type="search" name="q" defaultValue={q} placeholder="z. B. Hausgeld" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Absender
            <Eingabefeld type="text" name="absender" defaultValue={absender} placeholder="Name oder Adresse" />
          </label>
          <OrtsFeld beschriftung="Ort" name="ort" optionen={optionen} leer="Alle Objekte" sofort defaultValue={ortWert} />
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Von
            <Eingabefeld type="date" name="von" defaultValue={wert(s, "von")} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Bis
            <Eingabefeld type="date" name="bis" defaultValue={wert(s, "bis")} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium" title="Schaden, Aufgabe, Neuvermietung, Interessent, Kündigung oder Abrechnung">
            Vorgang
            <Auswahl name="vorgang" optionen={VORGANG_FILTER_OPTIONEN} leer="alle" defaultValue={vorgang} />
          </label>
          <div className="flex flex-wrap items-center gap-3 @lg:col-span-2 @4xl:col-span-7">
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" name="nicht" value="1" defaultChecked={nicht} className="size-4 accent-akzent" />
              nur ohne Ort
            </label>
            <span className="flex-1" />
            {gefiltert && (
              <Link href={kandidaten ? "/postfach?kandidaten=1" : "/postfach"} className={buttonKlassen("geist", "klein")}>
                Filter zurücksetzen
              </Link>
            )}
            <button type="submit" className={buttonKlassen("primaer", "klein")}>
              <ListFilter aria-hidden />
              Anwenden
            </button>
          </div>
        </form>
      </FilterKlappe>

      <EmailListe
        emails={liste.eintraege}
        ueberschrift={`${liste.gesamt} ${liste.gesamt === 1 ? "E-Mail" : "E-Mails"}${gefiltert ? " (gefiltert)" : ""}`}
        leerText={gefiltert ? "Keine E-Mail passt zu diesen Filtern." : undefined}
      />

      <Seitenwahl seite={liste.seite} seiten={liste.seiten} href={link} zeitlich />
    </>
  );
}
