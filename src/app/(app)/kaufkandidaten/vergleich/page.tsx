import { GitCompareArrows } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { cn } from "@/lib/cn";
import type { Ergebnis } from "@/lib/kaufrechner";
import { formatiereCent, formatiereDauer, formatiereFaktor, formatiereProzent } from "@/lib/kaufrechner/format";
import { akteurFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { ladeVergleich } from "@/server/dienste/kaufkandidaten";
import { listeSzenarien } from "@/server/dienste/szenarien";

export const metadata: Metadata = { title: "Vergleich" };

interface Kennzahl {
  name: string;
  wert: (e: Ergebnis) => number | null;
  format: (n: number | null) => string;
  /** welcher Wert besser ist (für die Markierung); null = ohne Markierung (Paket „schnell“: weniger Eigenkapital ist nicht „besser“) */
  besser: "hoch" | "niedrig" | null;
}

const laufzeit = (e: Ergebnis) => (e.finanzierung.laufzeit.status === "getilgt" ? e.finanzierung.laufzeit.monate : null);
const umkehr = (u: { status: string; wertCent?: number } | undefined) => (u?.status === "ok" ? (u.wertCent ?? null) : null);

const KENNZAHLEN: Kennzahl[] = [
  { name: "Gesamtkosten", wert: (e) => e.kosten.gesamtCent, format: formatiereCent, besser: "niedrig" },
  { name: "Eigenkapital", wert: (e) => e.kosten.eigenkapitalCent, format: formatiereCent, besser: null },
  { name: "Monatsrate", wert: (e) => e.finanzierung.rateGesamtCent, format: formatiereCent, besser: "niedrig" },
  { name: "Schuldenfrei nach", wert: laufzeit, format: (n) => (n === null ? "nie / über 100 Jahre" : formatiereDauer(n)), besser: "niedrig" },
  { name: "Zinsen gesamt", wert: (e) => e.finanzierung.zinsenGesamtCent, format: formatiereCent, besser: "niedrig" },
  { name: "Kaufpreisfaktor", wert: (e) => e.vermietung?.kaufpreisfaktorHundertstel ?? null, format: formatiereFaktor, besser: "niedrig" },
  { name: "Bruttomietrendite", wert: (e) => e.vermietung?.bruttoRenditeBp ?? null, format: formatiereProzent, besser: "hoch" },
  { name: "Nettomietrendite", wert: (e) => e.vermietung?.nettoRenditeBp ?? null, format: formatiereProzent, besser: "hoch" },
  { name: "Überschuss vor Steuern / Monat", wert: (e) => e.vermietung?.ueberschussVorSteuernMonatCent ?? null, format: formatiereCent, besser: "hoch" },
  { name: "Überschuss nach Steuern / Monat", wert: (e) => e.vermietung?.ueberschussNachSteuernMonatCent ?? null, format: formatiereCent, besser: "hoch" },
  { name: "Eigenkapitalrendite 1. Jahr", wert: (e) => e.vermietung?.eigenkapitalRenditeBp ?? null, format: formatiereProzent, besser: "hoch" },
  { name: "Nötige Kaltmiete (n. St.)", wert: (e) => umkehr(e.umkehr?.noetigeMieteNachSteuern), format: formatiereCent, besser: "niedrig" },
  { name: "Höchster Kaufpreis (n. St.)", wert: (e) => umkehr(e.umkehr?.hoechsterKaufpreisNachSteuern), format: formatiereCent, besser: "hoch" },
  { name: "Belastung / Monat (Eigennutzung)", wert: (e) => e.eigennutzung?.belastungMonatCent ?? null, format: formatiereCent, besser: "niedrig" },
  { name: "Getilgt nach 20 Jahren", wert: (e) => e.eigennutzung?.getilgt20JahreCent ?? null, format: formatiereCent, besser: "hoch" },
];

/** Index der besten Werte je Kennzahl (nur, wenn mindestens zwei Werte vorliegen und sie sich unterscheiden). */
function beste(k: Kennzahl, ergebnisse: Ergebnis[]): Set<number> {
  const werte = ergebnisse.map((e) => k.wert(e));
  const da = werte.filter((w): w is number => w !== null);
  if (!k.besser || da.length < 2 || new Set(da).size < 2) return new Set();
  const ziel = k.besser === "hoch" ? Math.max(...da) : Math.min(...da);
  return new Set(werte.flatMap((w, i) => (w === ziel ? [i] : [])));
}

export default async function VergleichSeite({ searchParams }: PageProps<"/kaufkandidaten/vergleich">) {
  const akteur = await akteurFuerSeite();
  const sp = await searchParams;
  const objekt = typeof sp.objekt === "string" ? sp.objekt : null;
  const gewaehlt = ([] as string[]).concat(sp.szenario ?? []);
  const ids = objekt ? (await oder404(listeSzenarien(akteur, { wohnobjektId: objekt }))).eintraege.map((s) => s.id) : gewaehlt;
  const liste = await ladeVergleich(akteur, ids);
  const kennzahlen = KENNZAHLEN.filter((k) => liste.some((x) => k.wert(x.ergebnis) !== null));
  const markiert = kennzahlen.map((k) => beste(k, liste.map((x) => x.ergebnis)));
  // Paket „schnell“: Vermietung neben Eigennutzung – Kennzahlen nur bedingt vergleichbar.
  const gemischt = new Set(liste.map((x) => x.szenario.nutzung)).size > 1;
  const nutzungText = (n: string) => (n === "VERMIETUNG" ? "Vermietung" : "Eigennutzung");

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Kaufkandidaten", href: "/kaufkandidaten" }, { text: "Vergleich" }]} />}
        titel="Vergleich"
        beschreibung={objekt ? "Alle Szenarien dieses Objekts nebeneinander." : "Die Hauptszenarien Ihrer Kaufkandidaten nebeneinander. Der beste Wert je Zeile ist mit ★ markiert."}
      />
      {liste.length === 0 ? (
        <LeererZustand icon={GitCompareArrows} titel="Nichts zu vergleichen" text="Legen Sie Kaufkandidaten oder Szenarien an; ihre Hauptszenarien erscheinen hier." />
      ) : (
        <>
          {gemischt && (
            <Meldung ton="hinweis" className="mb-4">
              Hier stehen Szenarien mit Vermietung neben solchen mit Eigennutzung. Ihre Kennzahlen sind dann nicht
              vergleichbar (Mieteinnahmen und Steuerwirkung gibt es nur bei Vermietung) – am besten nur Szenarien derselben
              Nutzung nebeneinanderstellen.
            </Meldung>
          )}
          <p className="mb-3 text-xs text-gedaempft md:hidden">Zum Blättern wischen · ★ = bester Wert</p>
          <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:hidden" aria-label="Szenarien">
            {liste.map((x, i) => (
              <li key={x.szenario.id} className="w-[85%] shrink-0 snap-center rounded-xl border border-rand bg-flaeche p-4 shadow-karte">
                <Link href={`/wohnobjekte/${x.objekt.id}/rechner?szenario=${x.szenario.id}`} className="font-semibold text-akzent underline-offset-4 hover:underline">
                  {x.objekt.name}
                </Link>
                <p className="text-xs text-gedaempft">
                  {x.szenario.name} · {nutzungText(x.szenario.nutzung)}
                </p>
                <dl className="mt-3 flex flex-col divide-y divide-rand text-sm">
                  {kennzahlen.map((k, z) => (
                    <div key={k.name} className="flex justify-between gap-2 py-1.5">
                      <dt className="text-gedaempft">{k.name}</dt>
                      <dd className={cn("text-right tabular-nums", markiert[z].has(i) && "font-semibold")}>
                        {k.format(k.wert(x.ergebnis))}
                        {markiert[z].has(i) && <span aria-label="bester Wert"> ★</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          {/* Höchstbreite je Zahl der Kandidaten: wenige Spalten nicht über den ganzen Monitor strecken. */}
          <div
            className="hidden overflow-x-auto rounded-xl border border-rand bg-flaeche shadow-karte md:block"
            style={{ maxWidth: `${24 + liste.length * 22}rem` }}
          >
            <table className="w-full text-sm">
              <thead className="bg-flaeche-2/60">
                <tr>
                  <th scope="col" className="px-4 py-2.5 text-left text-xs font-medium text-gedaempft uppercase">Kennzahl</th>
                  {liste.map((x) => (
                    <th key={x.szenario.id} scope="col" className="px-4 py-2.5 text-right align-bottom">
                      <Link href={`/wohnobjekte/${x.objekt.id}/rechner?szenario=${x.szenario.id}`} className="font-semibold text-akzent underline-offset-4 hover:underline">
                        {x.objekt.name}
                      </Link>
                      <div className="text-xs font-normal text-gedaempft">
                        {x.szenario.name} · {nutzungText(x.szenario.nutzung)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rand">
                {kennzahlen.map((k, z) => (
                  <tr key={k.name}>
                    <th scope="row" className="px-4 py-2 text-left font-normal text-gedaempft">{k.name}</th>
                    {liste.map((x, i) => (
                      <td key={x.szenario.id} className={cn("px-4 py-2 text-right tabular-nums", markiert[z].has(i) && "bg-erfolg-weich/60 font-semibold")}>
                        {k.format(k.wert(x.ergebnis))}
                        {markiert[z].has(i) && <span aria-label="bester Wert"> ★</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-gedaempft">Überschlagsrechnung mit den Annahmen der jeweiligen Szenarien – keine Steuer- oder Finanzberatung.</p>
        </>
      )}
    </>
  );
}
