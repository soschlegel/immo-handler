import { Calculator, GitCompareArrows, Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { kopiereSzenarioAktion, legeSzenarioAnAktion, loescheSzenarioAktion, setzeHauptszenarioAktion } from "@/app/(app)/kaufkandidaten/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { KandidatLeiste } from "@/components/kaufrechner/kandidat-leiste";
import { ObjektBearbeiten } from "@/components/kaufrechner/objekt-bearbeiten";
import { ObjektReiter } from "@/components/kaufrechner/objekt-reiter";
import { Rechner } from "@/components/kaufrechner/rechner";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { StatusAbzeichen } from "@/components/ui/status-filter";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { datumZuEingabe, heute } from "@/lib/datum";
import { istKandidat } from "@/lib/objekt-status";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { istEingeschraenkt, rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { listeAuslesevorschlaege } from "@/server/dienste/auslesevorschlaege";
import { holeSzenario, listeSzenarien } from "@/server/dienste/szenarien";
import { abschreibungsVorschlaege } from "@/server/dienste/kaufkandidaten-uebernahme";
import { erzeugeFinanzierungsuebersichtAktion } from "@/app/(app)/kaufkandidaten/sanierung-aktionen";
import { uebernahmeAus } from "@/lib/sanierung/schaetzung";
import { holeBestandSummen } from "@/server/dienste/bestand-wirkung";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { holeSanierung } from "@/server/dienste/sanierung";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";

export const metadata: Metadata = { title: "Kaufrechner" };

const SZENARIO_FELDER: FeldDefinition[] = [
  { name: "name", beschriftung: "Name", pflicht: true, platzhalter: "z. B. Mit KfW-Darlehen", breit: true },
  {
    name: "nutzung",
    beschriftung: "Nutzung",
    typ: "auswahl",
    optionen: [
      { wert: "VERMIETUNG", text: "Vermietung" },
      { wert: "EIGENNUTZUNG", text: "Eigennutzung" },
    ],
  },
];

export default async function RechnerSeite({ params, searchParams }: PageProps<"/wohnobjekte/[id]/rechner">) {
  const { id } = await params;
  const sp = await searchParams;
  const akteur = await akteurFuerSeite();
  const objekt = await oder404(holeWohnobjekt(akteur, id));
  // Szenarien zuerst: Wer nur die Hülle des Objekts sieht, bekommt hier 404 (vor allen weiteren Abfragen).
  const [rechte, { eintraege: szenarien }] = await Promise.all([
    rechteAmOrt(akteur, { wohnobjektId: id }),
    oder404(listeSzenarien(akteur, { wohnobjektId: id })),
  ]);
  // Paket „steuer“: Abschreibung als Vorschlag der Übernahme
  const afaVorschlaege = await abschreibungsVorschlaege(akteur, id).catch(() => ({}) as Awaited<ReturnType<typeof abschreibungsVorschlaege>>);
  const schreiben = rechte.schreiben;
  const gewaehlt = szenarien.find((s) => s.id === sp.szenario) ?? szenarien.find((s) => s.hauptszenario) ?? szenarien[0];
  // Paket „kauf3“: Übernahme aus der Sanierungsschätzung, Bestand für „Mit diesem Kauf“ (optional je Eigentümer)
  const [daten, vorschlaege, sanierung, eigentuemer] = await Promise.all([
    gewaehlt ? holeSzenario(akteur, gewaehlt.id) : null,
    listeAuslesevorschlaege(akteur, { wohnobjektId: id, nurOffen: true }),
    holeSanierung(akteur, id),
    listeEigentuemer(akteur).catch(() => []),
  ]);
  const kandidat = objekt.status !== "BESTAND";
  const uebernehmen = akteur.art === "sitzung" && (istEingeschraenkt(akteur) ? schreiben : darfVerwalten(akteur));
  const offen = vorschlaege.eintraege.filter((v) => v.status === "OFFEN");
  const uebernahme = uebernahmeAus(sanierung.schaetzung);
  const hatSanierung = uebernahme.aufstellung.length > 0 || uebernahme.mittelfristigCent > 0 || uebernahme.gemeinschaftSofortCent > 0 || uebernahme.gemeinschaftMittelfristigCent > 0;
  const eigentuemerId = typeof sp.eigentuemer === "string" && eigentuemer.some((e) => e.id === sp.eigentuemer) ? sp.eigentuemer : null;
  const bestand = await holeBestandSummen(akteur, eigentuemerId);
  const VORSCHLAG_ART: Record<string, string> = { EXPOSE: "einem Exposé", VERGLEICHSMIETE: "einem Mietspiegel", SANIERUNG: "der Zustandsprüfung", WEG_PRUEFUNG: "den WEG-Unterlagen" };

  const neu = schreiben ? (
    <FormularDialog
      knopf="Neues Szenario"
      icon="plus"
      titel="Neues Szenario"
      beschreibung={objekt.status === "BESTAND" ? "Für Bestandsobjekte z. B. eine Anschlussfinanzierung; die Kaltmiete wird aus den laufenden Mietverhältnissen vorbelegt." : undefined}
      aktion={legeSzenarioAnAktion}
      felder={SZENARIO_FELDER}
      werte={{ nutzung: "VERMIETUNG" }}
      versteckt={{ wohnobjektId: id }}
      absenden="Anlegen"
    />
  ) : null;

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[kandidat ? { text: "Kaufkandidaten", href: "/kaufkandidaten" } : { text: "Wohnobjekte", href: "/wohnobjekte" }, { text: objekt.name, href: `/wohnobjekte/${id}` }, { text: "Kaufrechner" }]}
          />
        }
        titel={
          <span className="inline-flex flex-wrap items-center gap-2">
            {objekt.name} <StatusAbzeichen status={objekt.status} />
          </span>
        }
        beschreibung={`${objekt.strasse}, ${objekt.plz} ${objekt.ort}`}
        aktionen={rechte.schreiben && <ObjektBearbeiten wohnobjektId={id} seite="rechner" />}
      />
      <ObjektReiter akteur={akteur} wohnobjektId={id} aktiv="rechner" status={objekt.status} />
      {kandidat && (
        <KandidatLeiste
          objekt={{ id: objekt.id, version: objekt.version, status: objekt.status, anzeigeUrl: objekt.anzeigeUrl, angebotspreisCent: objekt.angebotspreisCent }}
          schreiben={schreiben}
          uebernehmen={uebernehmen && istKandidat(objekt.status)}
          szenarien={szenarien.map((s) => ({ id: s.id, name: s.name, hauptszenario: s.hauptszenario, darlehen: s.eingaben.finanzierung.darlehen.map((d) => ({ name: d.name, betragCent: d.betragCent })), abschreibung: afaVorschlaege[s.id] ?? null }))}
        />
      )}

      {offen.length > 0 && (
        <p role="status" className="mb-4 rounded-xl border border-warnung/40 bg-warnung-weich p-3 text-sm text-warnung">
          {offen.length === 1 ? "Ein Vorschlag" : `${offen.length} Vorschläge`} aus {[...new Set(offen.map((v) => VORSCHLAG_ART[v.art] ?? "einem Dokument"))].join(" und ")} warten auf Prüfung
          {offen.some((v) => v.quelle === "ASSISTENT") && " (von einem Assistenten eingetragen)"}:{" "}
          <Verweis imText href={`/wohnobjekte/${id}/vorschlaege/${offen[0].id}`}>prüfen und übernehmen</Verweis>
        </p>
      )}
      {!daten || !gewaehlt ? (
        <LeererZustand icon={Calculator} titel="Noch kein Szenario" text="Ein Szenario hält Kaufpreis, Finanzierung und Miete fest; das Ergebnis rechnet beim Tippen mit." aktion={neu} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <nav data-druck-auswahl aria-label="Szenarien" className="flex flex-wrap gap-1.5">
              {szenarien.map((s) => (
                <Link
                  key={s.id}
                  href={`/wohnobjekte/${id}/rechner?szenario=${s.id}`}
                  aria-current={s.id === gewaehlt.id ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm ring-1 ring-inset ring-rand",
                    s.id === gewaehlt.id ? "bg-akzent-weich font-medium text-akzent-weich-text ring-akzent/30" : "text-gedaempft hover:text-text",
                  )}
                >
                  {s.hauptszenario && <Star className="size-3.5" aria-label="Hauptszenario" />}
                  {s.name}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex flex-wrap gap-2">
              {neu}
              {schreiben && (
                <FormularDialog knopf="Kopieren" titel="Szenario kopieren" beschreibung={`„${gewaehlt.name}“ als neues Szenario kopieren?`} aktion={kopiereSzenarioAktion} felder={[]} versteckt={{ id: gewaehlt.id }} absenden="Kopieren" />
              )}
              {schreiben && !gewaehlt.hauptszenario && (
                <FormularDialog
                  knopf="Als Hauptszenario"
                  titel="Hauptszenario setzen"
                  beschreibung="Das Hauptszenario erscheint in der Liste der Kaufkandidaten und im Vergleich."
                  aktion={setzeHauptszenarioAktion}
                  felder={[]}
                  versteckt={{ id: gewaehlt.id, baseVersion: String(daten.szenario.version) }}
                  absenden="Setzen"
                />
              )}
              <Link href={`/kaufkandidaten/vergleich?objekt=${id}`} className={buttonKlassen("sekundaer", "klein")}>
                <GitCompareArrows aria-hidden />
                Vergleichen
              </Link>
              {schreiben && akteur.art === "sitzung" && (
                <FormularDialog
                  knopf="PDF für die Bank"
                  icon="plus"
                  titel="Finanzierungsübersicht für die Bank"
                  beschreibung="Eigene Überschlagsrechnung aus dem gespeicherten Szenario; wird als Dokument am Objekt abgelegt. Angaben zum Einkommen stehen nie darin."
                  aktion={erzeugeFinanzierungsuebersichtAktion}
                  felder={[
                    { name: "bestand", beschriftung: "Bestandsübersicht beilegen („Mit diesem Kauf“)", typ: "schalter", breit: true },
                    { name: "steuer", beschriftung: "Steuerwirkung beilegen (mit angenommenem Grenzsteuersatz)", typ: "schalter", breit: true, hinweis: "Ohne Haken stehen weder Grenzsteuersatz noch Steuerwirkung im PDF." },
                  ]}
                  versteckt={{ szenarioId: gewaehlt.id, eigentuemerId: eigentuemerId ?? "" }}
                  absenden="PDF erzeugen"
                />
              )}
              {rechte.unterangabeLoeschen && <LoeschenDialog aktion={loescheSzenarioAktion} id={gewaehlt.id} was="Szenario" />}
            </div>
          </div>
          <Rechner
            key={`${daten.szenario.id}-${daten.szenario.version}`}
            szenario={{ id: daten.szenario.id, version: daten.szenario.version, name: daten.szenario.name, nutzung: daten.szenario.nutzung, eingaben: daten.szenario.eingaben }}
            rahmen={daten.rahmen}
            schreiben={schreiben}
            stichtag={datumZuEingabe(heute())}
            sanierung={hatSanierung ? uebernahme : null}
            bestand={bestand}
          />
          {eigentuemer.length > 1 && (
            <nav aria-label="Bestand je Eigentümer" className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-gedaempft">
              „Mit diesem Kauf“ für:
              <Link href={`/wohnobjekte/${id}/rechner?szenario=${gewaehlt.id}`} className={cn("rounded-full px-2.5 py-1 ring-1 ring-inset ring-rand", !eigentuemerId && "bg-akzent-weich font-medium")}>
                alle
              </Link>
              {eigentuemer.map((e) => (
                <Link key={e.id} href={`/wohnobjekte/${id}/rechner?szenario=${gewaehlt.id}&eigentuemer=${e.id}`} className={cn("rounded-full px-2.5 py-1 ring-1 ring-inset ring-rand", eigentuemerId === e.id && "bg-akzent-weich font-medium")}>
                  {e.name}
                </Link>
              ))}
            </nav>
          )}
        </>
      )}
    </>
  );
}
