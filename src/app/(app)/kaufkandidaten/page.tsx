import { Calculator, GitCompareArrows, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AusExposeDialog } from "@/components/kaufrechner/aus-expose-dialog";
import { darfEingang, listeEingang } from "@/server/dienste/eingang";
import { formatiereDatum } from "@/lib/datum";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { KANDIDAT_FELDER } from "@/components/kaufrechner/kandidat-felder";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { StatusAbzeichen } from "@/components/ui/status-filter";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import type { Ergebnis } from "@/lib/kaufrechner";
import { formatiereCent, formatiereFaktor, formatiereProzent } from "@/lib/kaufrechner/format";
import { parameter, type Suchparameter } from "@/lib/listen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { istEingeschraenkt } from "@/server/access/sicht";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { listeKaufkandidaten } from "@/server/dienste/kaufkandidaten";
import { listeUnterlagenlisten } from "@/server/dienste/unterlagen";
import { legeKandidatAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Kaufkandidaten" };

const FILTER = [
  { wert: "kandidaten", text: "Kandidaten" },
  { wert: "verworfen", text: "Verworfen" },
  { wert: "alle", text: "Alle" },
] as const;

type Filter = (typeof FILTER)[number]["wert"];

const flaeche = (h: number | null) => (h === null ? "–" : `${(h / 100).toLocaleString("de-DE", { maximumFractionDigits: 2 })} m²`);

/** Zwei, drei Kennzahlen des Hauptszenarios für Liste und Karte. */
function kennzahlen(e: Ergebnis | null): { name: string; wert: string; ton?: "gut" | "schlecht" }[] {
  if (!e) return [{ name: "Rechner", wert: "noch kein Szenario" }];
  if (e.vermietung && e.umkehr) {
    const v = e.vermietung;
    const n = e.umkehr.noetigeMieteNachSteuern;
    return [
      { name: "Faktor", wert: formatiereFaktor(v.kaufpreisfaktorHundertstel) },
      { name: "Brutto", wert: formatiereProzent(v.bruttoRenditeBp) },
      { name: "Überschuss n. St.", wert: `${formatiereCent(v.ueberschussNachSteuernMonatCent)}/Monat`, ton: v.ueberschussNachSteuernMonatCent >= 0 ? "gut" : "schlecht" },
      { name: "Nötige Miete", wert: n.status === "ok" ? formatiereCent(n.wertCent) : "nicht erreichbar" },
    ];
  }
  const eig = e.eigennutzung;
  return eig
    ? [
        { name: "Belastung", wert: `${formatiereCent(eig.belastungMonatCent)}/Monat` },
        { name: "Mehr als bisher", wert: formatiereCent(eig.mehrbelastungMonatCent), ton: eig.mehrbelastungMonatCent > 0 ? "schlecht" : "gut" },
      ]
    : [];
}

export default async function KaufkandidatenSeite({ searchParams }: PageProps<"/kaufkandidaten">) {
  const akteur = await akteurFuerSeite();
  const sp = (await searchParams) as Suchparameter;
  const filter: Filter = (FILTER.find((f) => f.wert === parameter(sp, "status"))?.wert ?? "kandidaten") as Filter;
  const [liste, eigentuemer, eingang, unterlagen] = await Promise.all([
    listeKaufkandidaten(akteur, filter),
    listeEigentuemer(akteur),
    darfEingang(akteur) ? listeEingang(akteur) : Promise.resolve([]),
    listeUnterlagenlisten(akteur),
  ]);
  // Paket „kauf3“: Fortschritt der Unterlagenliste je Kandidat
  const fortschritt = new Map(unterlagen.eintraege.map((u) => [u.id, u.fortschritt]));
  const unterlagenText = (id: string) => {
    const f = fortschritt.get(id);
    return f ? `${f.erledigt}/${f.gesamt}` : null;
  };
  const eingangEintraege = eingang.map((e) => ({ id: e.id, text: `${e.titel || e.dateiname} (${formatiereDatum(e.erstelltAm)})` }));

  // Eingeschränkte Sicht: neue Kandidaten gehören dem eigenen Eigentümer (wie neue Wohnobjekte).
  const eingeschraenkt = istEingeschraenkt(akteur);
  const eigene = eingeschraenkt ? eigentuemer.filter((e) => !e.nurName) : [];
  const eigentuemerFeld: FeldDefinition[] =
    eigene.length > 1 ? [{ name: "eigentuemerId", beschriftung: "Gehört", typ: "auswahl", pflicht: true, breit: true, optionen: eigene.map((e) => ({ wert: e.id, text: e.name })) }] : [];
  const anlegen =
    darfSchreiben(akteur) && (!eingeschraenkt || eigene.length > 0) ? (
      <FormularDialog
        knopf="Kandidat anlegen"
        knopfVariante="primaer"
        icon="plus"
        titel="Kaufkandidat anlegen"
        beschreibung="Objekt, erste Einheit und Angebotsdaten in einem Schritt; daraus entsteht das Szenario „Angebot“ im Kaufrechner."
        aktion={legeKandidatAnAktion}
        felder={[...KANDIDAT_FELDER, ...eigentuemerFeld]}
        werte={{ art: "WOHNUNG", status: "ZU_PRUEFEN", nutzung: "VERMIETUNG" }}
        absenden="Anlegen"
      />
    ) : null;

  return (
    <>
      <Seitenkopf
        titel="Kaufkandidaten"
        beschreibung="Objekte, die Sie prüfen oder kaufen möchten – mit dem Kaufrechner: Finanzierung, Rendite, nötige Miete. Sie zählen in keiner Auswertung des Bestands."
        aktionen={
          <div className="flex flex-wrap justify-end gap-2">
            {liste.length > 0 && (
              <Link href="/kaufkandidaten/vergleich" className={buttonKlassen("sekundaer", "klein")}>
                <GitCompareArrows aria-hidden />
                Vergleichen
              </Link>
            )}
            {anlegen && <AusExposeDialog eingang={eingangEintraege} eigentuemerFeld={eigentuemerFeld} />}
            {anlegen}
          </div>
        }
      />
      <nav aria-label="Status" className="mb-4 flex flex-wrap gap-1.5">
        {FILTER.map((f) => (
          <Link
            key={f.wert}
            href={f.wert === "kandidaten" ? "/kaufkandidaten" : `/kaufkandidaten?status=${f.wert}`}
            aria-current={f.wert === filter ? "page" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center rounded-full px-3 text-sm ring-1 ring-inset ring-rand",
              f.wert === filter ? "bg-akzent-weich font-medium text-akzent-weich-text ring-akzent/30" : "text-gedaempft hover:text-text",
            )}
          >
            {f.text}
          </Link>
        ))}
      </nav>

      {liste.length === 0 ? (
        <LeererZustand
          icon={Calculator}
          titel={filter === "kandidaten" ? "Noch kein Kaufkandidat" : "Keine Einträge"}
          text="Legen Sie ein Objekt an, das Sie prüfen möchten. Der Kaufrechner zeigt, wie lange die Finanzierung dauert und welche Miete nötig wäre."
          aktion={filter === "kandidaten" ? anlegen : null}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3 md:hidden">
            {liste.map((k) => (
              <li key={k.id}>
                <Karte className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/wohnobjekte/${k.id}/rechner`} className="font-semibold tracking-tight text-akzent underline-offset-4 hover:underline">
                        {k.name}
                      </Link>
                      <p className="mt-0.5 flex items-center gap-1 text-sm text-gedaempft">
                        <MapPin className="size-3.5 shrink-0" aria-hidden />
                        {k.plz} {k.ort}
                      </p>
                    </div>
                    <StatusAbzeichen status={k.status} />
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                    <div>
                      <dt className="text-xs text-gedaempft">Kaufpreis</dt>
                      <dd className="tabular-nums">{formatiereCent(k.angebotspreisCent)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-gedaempft">Fläche</dt>
                      <dd className="tabular-nums">{flaeche(k.wohnflaecheHundertstelQm)}</dd>
                    </div>
                    {kennzahlen(k.ergebnis).map((z) => (
                      <div key={z.name}>
                        <dt className="text-xs text-gedaempft">{z.name}</dt>
                        <dd className={cn("tabular-nums", z.ton === "gut" && "text-erfolg", z.ton === "schlecht" && "text-fehler")}>{z.wert}</dd>
                      </div>
                    ))}
                    {unterlagenText(k.id) && (
                      <div>
                        <dt className="text-xs text-gedaempft">Unterlagen</dt>
                        <dd className="tabular-nums">
                          <Link href={`/wohnobjekte/${k.id}/unterlagen`} className="text-akzent underline-offset-4 hover:underline">
                            {unterlagenText(k.id)}
                          </Link>
                        </dd>
                      </div>
                    )}
                  </dl>
                  {k.notiz && <Klapptext text={k.notiz} />}
                </Karte>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <Tabelle>
              <TabellenKopf>
                <Zeile>
                  <KopfZelle>Objekt</KopfZelle>
                  <KopfZelle>Status</KopfZelle>
                  <KopfZelle rechts>Kaufpreis</KopfZelle>
                  <KopfZelle rechts>Fläche</KopfZelle>
                  <KopfZelle rechts>Unterlagen</KopfZelle>
                  <KopfZelle>Hauptszenario</KopfZelle>
                </Zeile>
              </TabellenKopf>
              <TabellenRumpf>
                {liste.map((k) => (
                  <Zeile key={k.id}>
                    <Zelle>
                      <Link href={`/wohnobjekte/${k.id}/rechner`} className="font-medium text-akzent underline-offset-4 hover:underline">
                        {k.name}
                      </Link>
                      <div className="text-xs text-gedaempft">
                        {k.plz} {k.ort}
                      </div>
                    </Zelle>
                    <Zelle>
                      <StatusAbzeichen status={k.status} />
                    </Zelle>
                    <Zelle rechts>{formatiereCent(k.angebotspreisCent)}</Zelle>
                    <Zelle rechts>{flaeche(k.wohnflaecheHundertstelQm)}</Zelle>
                    <Zelle rechts>
                      {unterlagenText(k.id) ? (
                        <Link href={`/wohnobjekte/${k.id}/unterlagen`} className="tabular-nums text-akzent underline-offset-4 hover:underline" title="erledigt von allen Punkten">
                          {unterlagenText(k.id)}
                        </Link>
                      ) : (
                        "–"
                      )}
                    </Zelle>
                    <Zelle>
                      {k.hauptszenario && (
                        <div className="text-xs text-gedaempft">
                          {k.hauptszenario.name} · {k.hauptszenario.nutzung === "VERMIETUNG" ? "Vermietung" : "Eigennutzung"}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                        {kennzahlen(k.ergebnis).map((z) => (
                          <span key={z.name}>
                            <span className="text-xs text-gedaempft">{z.name} </span>
                            <span className={cn(z.ton === "gut" && "text-erfolg", z.ton === "schlecht" && "text-fehler")}>{z.wert}</span>
                          </span>
                        ))}
                      </div>
                    </Zelle>
                  </Zeile>
                ))}
              </TabellenRumpf>
            </Tabelle>
          </div>
        </>
      )}
    </>
  );
}
