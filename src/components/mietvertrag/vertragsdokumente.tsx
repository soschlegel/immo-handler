// Paket „vertrag“: unterschriebenes Exemplar, Nachträge und Anlagen eines Vertrags (Mietvertragsseite, Liste am
// Mietverhältnis). Anhängen per Datei/Foto oder abgelegtem Dokument, ändern, lösen (das Dokument bleibt) und der
// Schalter „Für Mieter freigeben“ des Dokuments (derselbe Weg wie am Dokument, nur in der Web-Oberfläche).

import { KurzListe } from "@/components/ui/kurz-liste";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { FileText } from "lucide-react";
import {
  aendereVertragsdokumentAktion,
  haengeVertragsdokumentAnAktion,
  loeseVertragsdokumentAktion,
} from "@/app/(app)/mietvertraege/aktionen";
import { aendereDokumentAktion } from "@/app/(app)/dokumente/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { UPLOAD_ACCEPT } from "@/lib/dateitypen";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import type { Verwendung } from "@/lib/dokumente/passend";
import { ART_BEZEICHNUNG, fassungText, unterzeichnerText, vertragsZustand, vorDemErzeugen, ZUSTAND_TEXT, type VertragsZustand } from "@/lib/mietvertrag/unterschrift";
import type { AkteVertrag } from "@/server/dienste/vertragsakte";
import type { Vertragsdokument } from "@/server/dienste/vertragsdokumente";

export type WaehlbaresDokument = DokumentEintrag;

/**
 * Hinweis am Schalter „Vermieter hat unterschrieben“ bei extern erstellten Verträgen (Paket „ansicht“). Stand 25.12.2026, § 566 Abs. 1 BGB
 * (https://www.gesetze-im-internet.de/bgb/__566.html): Der Erwerber tritt anstelle des Vermieters in die Rechte und Pflichten ein.
 */
const HINWEIS_VOREIGENTUEMER =
  "Vom Voreigentümer übernommener Vertrag: Es zählt dessen Unterschrift. Einschalten, wenn der damalige Vermieter unterschrieben hat (der Erwerber tritt in den Vertrag ein, § 566 BGB).";

type Namen = { vermieter: string[]; mieter: string[] };

const ZUSTAND_TON: Record<VertragsZustand, "erfolg" | "warnung" | "neutral"> = { entwurf: "warnung", erzeugt: "neutral", teilweise: "warnung", unterschrieben: "erfolg" };

export function ZustandAbzeichen({ zustand }: { zustand: VertragsZustand }) {
  if (zustand !== "unterschrieben" && zustand !== "teilweise") return null;
  return <Abzeichen ton={ZUSTAND_TON[zustand]}>{ZUSTAND_TEXT[zustand]}</Abzeichen>;
}

/** Felder des Dialogs „anhängen“ bzw. „ändern“ (Namen wie im Dienst `vertragsdokumente.ts`). */
function felder(p: { mvId: string; verwendung: Verwendung; weitere: boolean; /** Vertrag außerhalb der App erstellt */ extern: boolean; namen: Namen; waehlbar: WaehlbaresDokument[]; aendern: boolean }): FeldDefinition[] {
  const quellen = [
    ...(p.aendern ? [{ wert: "behalten", text: "Verknüpftes Dokument behalten" }] : []),
    { wert: "datei", text: "Datei hochladen oder am Handy fotografieren" },
    ...(p.waehlbar.length > 0 ? [{ wert: "dokument", text: "Schon abgelegtes Dokument wählen" }] : []),
  ];
  const namen = (n: string[]) => (n.length > 0 ? n.join(", ") : undefined);
  return [
    ...(p.weitere
      ? [
          {
            name: "art",
            beschriftung: "Art",
            typ: "auswahl" as const,
            optionen: (["NACHTRAG", "ANLAGE", "SONSTIGES"] as const).map((a) => ({ wert: a, text: { NACHTRAG: "Nachtrag", ANLAGE: "Anlage", SONSTIGES: "Sonstiges" }[a] })),
            pflicht: true,
          },
          { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true, platzhalter: "z. B. Mieterhöhung, Hausordnung" },
        ]
      : []),
    { name: "quelle", beschriftung: "Dokument", typ: "auswahl", optionen: quellen, pflicht: true, breit: true },
    {
      name: "datei",
      beschriftung: "Datei oder Foto",
      typ: "datei",
      accept: UPLOAD_ACCEPT,
      breit: true,
      fotosAlsPdf: true,
      hinweis: "PDF oder Fotos, höchstens 25 MB. Mehrere Fotos (eins je Seite) werden zu einem PDF.",
      nurWenn: { feld: "quelle", werte: ["datei"] },
    },
    {
      name: "dokumentId",
      beschriftung: "Abgelegtes Dokument",
      typ: "dokument",
      auswahl: { dokumente: p.waehlbar, verwendung: p.verwendung, quelle: `vertrag:${p.mvId}`, neu: { feld: "quelle", wert: "datei" } },
      breit: true,
      hinweis: "Dokumente dieses Mietverhältnisses und seiner Einheit. Das von der App erzeugte PDF fehlt hier, weil es nicht beide Seiten unterschrieben haben.",
      nurWenn: { feld: "quelle", werte: ["dokument"] },
    },
    { name: "unterschriebenAm", beschriftung: "Unterschrieben am", typ: "datum", pflicht: true, hinweis: "Nicht in der Zukunft" },
    ...(p.weitere ? [{ name: "gueltigAb", beschriftung: "Gilt ab", typ: "datum" as const, hinweis: "Optional" }] : []),
    { name: "vermieterUnterschrieben", beschriftung: "Vermieter hat unterschrieben", typ: "schalter", hinweis: [namen(p.namen.vermieter), p.extern && !p.weitere && HINWEIS_VOREIGENTUEMER].filter(Boolean).join(". ") || undefined, breit: true },
    { name: "mieterUnterschrieben", beschriftung: "Mieter hat unterschrieben", typ: "schalter", hinweis: namen(p.namen.mieter), breit: true },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true, platzhalter: "z. B. Original liegt im Ordner Mietverträge" },
  ];
}

export function AnhaengenDialog({
  mietverhaeltnisId,
  ziel,
  weitere = false,
  namen,
  waehlbar,
  heute,
  vorschlagId,
  knopf,
  primaer,
  mitBild = false,
}: {
  mietverhaeltnisId: string;
  /** Vertrag: Id des Entwurfs; ohne Entwurf das Mietverhältnis (extern erstellter Vertrag); Paket „kuendigung“: Aufhebungsvertrag */
  ziel: { mietvertragsentwurfId: string } | { mietverhaeltnisId: string } | { aufhebungsvertragId: string };
  weitere?: boolean;
  namen: Namen;
  waehlbar: WaehlbaresDokument[];
  heute: string;
  vorschlagId?: string | null;
  knopf?: string;
  primaer?: boolean;
  /** Das erzeugte PDF trägt das Unterschriftsbild des Vermieters */
  mitBild?: boolean;
}) {
  const vorschlag = vorschlagId && waehlbar.some((d) => d.id === vorschlagId) ? vorschlagId : null;
  const extern = "mietverhaeltnisId" in ziel;
  return (
    <FormularDialog
      adresse={weitere ? "vertragsanlage-neu" : "vertragsexemplar-neu"}
      knopf={knopf ?? (weitere ? "Nachtrag oder Anlage anhängen" : extern ? "Unterschriebenen Vertrag kennzeichnen" : "Unterschriebenes Exemplar anhängen")}
      knopfVariante={primaer ? "primaer" : "sekundaer"}
      icon="plus"
      titel={weitere ? "Nachtrag oder Anlage anhängen" : extern ? "Geltenden, unterschriebenen Vertrag kennzeichnen" : "Unterschriebenes Exemplar anhängen"}
      beschreibung={
        weitere
          ? "Die App erzeugt Nachträge nicht selbst und ändert durch einen Nachtrag keine Angaben des Mietverhältnisses."
          : extern
            ? "Für einen außerhalb der App erstellten und unterschriebenen Vertrag. Das Dokument bleibt, wo es liegt."
            : `Das erzeugte PDF bleibt als ${fassungText(mitBild)} erhalten.`
      }
      aktion={haengeVertragsdokumentAnAktion}
      felder={felder({ mvId: mietverhaeltnisId, verwendung: weitere ? "vertragsanlage" : "aufhebungsvertragId" in ziel ? "aufhebungsvertrag" : "mietvertrag", weitere, extern, namen, waehlbar, aendern: false })}
      werte={{
        quelle: vorschlag || (extern && waehlbar.length > 0) ? "dokument" : "datei",
        dokumentId: vorschlag ?? "",
        unterschriebenAm: heute,
        vermieterUnterschrieben: "ja",
        mieterUnterschrieben: "ja",
        art: "NACHTRAG",
      }}
      versteckt={{ ...ziel, ...(weitere ? {} : { art: "VERTRAG" }) }}
      absenden="Anhängen"
      rueckmeldung="Angehängt"
    />
  );
}

function AendernDialog({ mietverhaeltnisId, e, namen, waehlbar, extern = false }: { mietverhaeltnisId: string; extern?: boolean; e: Vertragsdokument; namen: Namen; waehlbar: WaehlbaresDokument[] }) {
  return (
    <FormularDialog
      adresse={formularName("vertragsdokument", e.id)}
      knopf="Ändern"
      icon="stift"
      titel={e.art === "VERTRAG" ? "Unterschriebenes Exemplar ändern" : "Nachtrag bzw. Anlage ändern"}
      aktion={aendereVertragsdokumentAktion}
      felder={felder({ mvId: mietverhaeltnisId, verwendung: e.art === "VERTRAG" ? "mietvertrag" : e.art === "AUFHEBUNG" ? "aufhebungsvertrag" : "vertragsanlage", weitere: e.art !== "VERTRAG", extern, namen, waehlbar, aendern: true })}
      werte={{
        quelle: e.dokumentId ? "behalten" : "datei",
        unterschriebenAm: datumZuEingabe(e.unterschriebenAm),
        vermieterUnterschrieben: e.vermieterUnterschrieben ? "ja" : "nein",
        mieterUnterschrieben: e.mieterUnterschrieben ? "ja" : "nein",
        art: e.art,
        bezeichnung: e.bezeichnung ?? "",
        gueltigAb: datumZuEingabe(e.gueltigAb),
        notiz: e.notiz ?? "",
      }}
      versteckt={{ id: e.id, baseVersion: String(e.version), ...(e.art === "VERTRAG" ? { art: "VERTRAG" } : {}) }}
    />
  );
}

/** Derselbe Schalter wie am Dokument (`aendereDokument`, nur Web-Sitzung); alle übrigen Felder unverändert mitgeschickt. */
function FreigabeDialog({ d }: { d: NonNullable<Vertragsdokument["dokument"]> }) {
  return (
    <FormularDialog
      knopf={d.fuerMieter ? "Freigabe ändern" : "Für Mieter freigeben"}
      titel="Für Mieter freigeben"
      beschreibung="Mieter sehen das Dokument dann im Mieterbereich unter „Dokumente“ (Titel und Datei, nie Notiz oder Text)."
      aktion={aendereDokumentAktion}
      felder={[{ name: "fuerMieter", beschriftung: "Für Mieter freigeben", typ: "schalter", breit: true }]}
      werte={{ fuerMieter: d.fuerMieter ? "ja" : "nein" }}
      versteckt={{
        id: d.id,
        baseVersion: String(d.version),
        titel: d.titel,
        kategorie: d.kategorie,
        datum: datumZuEingabe(d.datum),
        notiz: d.notiz ?? "",
      }}
    />
  );
}

function DokumentVerweis({ e, mietverhaeltnisId, schreiben }: { e: Vertragsdokument; mietverhaeltnisId: string; schreiben: boolean }) {
  const d = e.dokument;
  if (!d) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Verweis symbol={FileText} href={`/dokumente/${d.id}`}>{d.titel}</Verweis>
      {d.fuerMieter ? <Abzeichen ton="akzent">für Mieter</Abzeichen> : null}
      {schreiben && d.mietverhaeltnisId === mietverhaeltnisId && <FreigabeDialog d={d} />}
      {schreiben && d.mietverhaeltnisId !== mietverhaeltnisId && <span className="text-xs text-gedaempft">liegt an der Einheit (dort keine Freigabe für Mieter)</span>}
    </div>
  );
}

/** „Unterschrieben am 05.12.2026 von Vermieter (…) und Mieter (…)“ */
export function exemplarSatz(e: Pick<Vertragsdokument, "unterschriebenAm" | "vermieterUnterschrieben" | "mieterUnterschrieben">, namen: Namen): string {
  return `Unterschrieben am ${formatiereDatum(e.unterschriebenAm)} von ${unterzeichnerText(e, namen)}`;
}

function Zeile({ e, namen, mietverhaeltnisId, schreiben, waehlbar }: { e: Vertragsdokument; namen: Namen; mietverhaeltnisId: string; schreiben: boolean; waehlbar: WaehlbaresDokument[] }) {
  const z = vertragsZustand(null, e);
  return (
    <li className="flex flex-col gap-1.5 py-3 text-sm" data-testid="vertragsdokument">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{ART_BEZEICHNUNG[e.art].replace(" zum Mietvertrag", "")}: {e.bezeichnung}</span>
        {z.zustand === "teilweise" && <Abzeichen ton="warnung">teilweise unterschrieben</Abzeichen>}
      </div>
      <p className="text-gedaempft">
        {exemplarSatz(e, namen)}
        {e.gueltigAb ? ` · gilt ab ${formatiereDatum(e.gueltigAb)}` : ""}
      </p>
      {e.notiz && <p className="text-xs text-gedaempft">{e.notiz}</p>}
      {z.dokumentGeloescht ? <p className="text-xs font-medium text-fehler">Das verknüpfte Dokument wurde gelöscht.</p> : <DokumentVerweis e={e} mietverhaeltnisId={mietverhaeltnisId} schreiben={schreiben} />}
      {e.art === "NACHTRAG" && (
        <p className="text-xs text-gedaempft">
          Miete geändert?{" "}
          <Verweis imText href={mvAbschnittHref(mietverhaeltnisId, "miete")}>Mietstufe am Mietverhältnis anpassen</Verweis>{" "}
          – der Nachtrag ändert nichts von selbst.
        </p>
      )}
      {schreiben && (
        <div className="flex flex-wrap gap-2">
          <AendernDialog mietverhaeltnisId={mietverhaeltnisId} e={e} namen={namen} waehlbar={waehlbar} />
          <LoeschenDialog art="entfernen" was="Verknüpfung" knopf="Lösen" aktion={loeseVertragsdokumentAktion} id={e.id} text="Die Verknüpfung wird gelöst; das Dokument selbst bleibt am Mietverhältnis." />
        </div>
      )}
    </li>
  );
}

/**
 * Exemplar, Nachträge und Anlagen eines Vertrags. `kompakt`: nur die Zeile „Unterschrieben am …“ mit den Knöpfen
 * (Liste am Mietverhältnis); sonst mit allen Nachträgen (Vertragsseite).
 */
export function Vertragsdokumente({
  vertrag,
  mietverhaeltnisId,
  schreiben,
  waehlbar,
  heute,
  vorschlagId,
  kompakt = false,
  aufhebung = false,
}: {
  vertrag: AkteVertrag;
  mietverhaeltnisId: string;
  schreiben: boolean;
  waehlbar: WaehlbaresDokument[];
  heute: string;
  vorschlagId?: string | null;
  kompakt?: boolean;
  /** Paket „kuendigung“: `vertrag` ist ein Aufhebungsvertrag (keine Nachträge) */
  aufhebung?: boolean;
}) {
  const ex = vertrag.exemplar;
  const ziel = !vertrag.id ? { mietverhaeltnisId } : aufhebung ? { aufhebungsvertragId: vertrag.id } : { mietvertragsentwurfId: vertrag.id };
  return (
    <div className="flex flex-col gap-3" data-testid="vertrags-exemplar">
      {vertrag.dokumentGeloescht && (
        <Meldung>
          Das verknüpfte unterschriebene Exemplar wurde gelöscht. Der Vertrag gilt wieder als „erzeugt“ – bitte das
          Exemplar erneut anhängen.
        </Meldung>
      )}
      {ex ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <p>
            <span className="font-medium">{exemplarSatz(ex, vertrag.namen)}</span>
            {vertrag.zustand === "teilweise" && <span className="text-gedaempft"> – die andere Seite fehlt noch.</span>}
          </p>
          {vorDemErzeugen(ex.unterschriebenAm, vertrag.erzeugtAm) && (
            <p className="text-xs text-gedaempft">Hinweis: Das Datum der Unterschrift liegt vor dem Erzeugen dieses PDFs.</p>
          )}
          {ex.notiz && <p className="text-xs text-gedaempft">{ex.notiz}</p>}
          <DokumentVerweis e={ex} mietverhaeltnisId={mietverhaeltnisId} schreiben={schreiben} />
          {schreiben && (
            <div className="flex flex-wrap gap-2">
              <AendernDialog mietverhaeltnisId={mietverhaeltnisId} e={ex} namen={vertrag.namen} waehlbar={waehlbar} extern={!vertrag.id} />
              <LoeschenDialog
                art="entfernen"
                was="Verknüpfung"
                knopf="Lösen"
                aktion={loeseVertragsdokumentAktion}
                id={ex.id}
                text="Die Verknüpfung wird gelöst; das Dokument selbst bleibt. Der Vertrag gilt danach wieder als „erzeugt“."
              />
            </div>
          )}
        </div>
      ) : (
        schreiben && (
          <div>
            <AnhaengenDialog mietverhaeltnisId={mietverhaeltnisId} ziel={ziel} namen={vertrag.namen} waehlbar={waehlbar} heute={heute} vorschlagId={vorschlagId} primaer={!kompakt || aufhebung} mitBild={vertrag.mitBild} />
          </div>
        )
      )}
      {!kompakt && (
        <div>
          <h3 className="mt-2 text-sm font-semibold">Nachträge und Anlagen</h3>
          {vertrag.weitere.length === 0 ? (
            <p className="mt-1 text-sm text-gedaempft">Noch keine.</p>
          ) : (
            <KurzListe>
              {vertrag.weitere.map((e) => (
                <Zeile key={e.id} e={e} namen={vertrag.namen} mietverhaeltnisId={mietverhaeltnisId} schreiben={schreiben} waehlbar={waehlbar} />
              ))}
            </KurzListe>
          )}
          {schreiben && (
            <div className="mt-2">
              <AnhaengenDialog mietverhaeltnisId={mietverhaeltnisId} ziel={ziel} weitere namen={vertrag.namen} waehlbar={waehlbar} heute={heute} />
            </div>
          )}
        </div>
      )}
      {kompakt && vertrag.weitere.length > 0 && (
        <p className="text-xs text-gedaempft">
          {vertrag.weitere.length === 1 ? "1 Nachtrag bzw. Anlage" : `${vertrag.weitere.length} Nachträge bzw. Anlagen`}
        </p>
      )}
    </div>
  );
}
