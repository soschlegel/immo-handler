import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { FeldDefinition } from "@/components/formular/typen";
import { MietverhaeltnisFormular } from "@/components/formular/mietverhaeltnis-formular";
import { MIETVERHAELTNIS_FELDER } from "@/components/stammdaten/felder";
import { datumZuEingabe, formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";
import { formatiereIban } from "@/lib/iban";
import { PRUEFDATEN_WOCHEN_MAX, PRUEFDATEN_WOCHEN_VORGABE } from "@/lib/interessenten/arten";
import { vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import { einheitText } from "@/lib/nutzung";
import { nachnameAus } from "@/lib/schreiben/anrede";
import { akteurFuerSeite } from "@/server/access/akteur";
import { VerbotenFehler } from "@/server/access/fehler";
import { oder404 } from "@/server/aktion";
import { holeInteressent } from "@/server/dienste/interessenten";
import { uebernahmeVorgaben } from "@/server/dienste/interessenten-uebernahme";
import { uebernimmAlsMieterAktion } from "../../aktionen";

/** Paket „hausstrom“ */
const HINWEIS_STROM = "Eine Summe: Betriebskosten mit dem Strom der Wohnung, dazu Heizung und Warmwasser.";

export const metadata: Metadata = { title: "Als Mieter übernehmen" };

const ZUSATZ: FeldDefinition[] = [
  { name: "iban", beschriftung: "IBAN des Mieters", abschnitt: "Bankverbindung für Guthaben und Kaution", breit: true },
  { name: "kontoinhaber", beschriftung: "Kontoinhaber", breit: true },
  { name: "notfallName", beschriftung: "Name", abschnitt: "Notfallkontakt", hinweis: "Wird ein Kontakt am Mietverhältnis." },
  { name: "notfallTelefon", beschriftung: "Telefon", typ: "tel" },
  { name: "notfallBeziehung", beschriftung: "Beziehung", breit: true },
];
const FRIST: FeldDefinition = { name: "pruefdatenWochen", beschriftung: "Nicht übernommene Nachweise löschen nach (Wochen)", typ: "zahl", abschnitt: "Was hier bleibt", breit: true, hinweis: `Gilt nur für Nachweise, bei denen Sie unten „nicht übernehmen“ wählen. Die App erinnert ans Löschen (0 bis ${PRUEFDATEN_WOCHEN_MAX} Wochen).` };

/** Prüfmaske „Als Mieter übernehmen“: Angelegt wird erst mit dem Absenden. */
export default async function UebernehmenSeite({ params }: PageProps<"/interessenten/[id]/uebernehmen">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const v = await oder404(
    uebernahmeVorgaben(akteur, id).catch((fehler) => {
      if (fehler instanceof VerbotenFehler) return null;
      throw fehler;
    }),
  );
  if (!v) notFound();
  if (v.stand !== "AUSGEWAEHLT") redirect(`/interessenten/${id}`);
  const a = v.angebot;
  const offen = (await holeInteressent(akteur, id)).pruefung?.vorschlaege.length ?? 0;
  return (
    <MietverhaeltnisFormular
      titel="Als Mieter übernehmen"
      beschreibung={`für ${einheitText(v.wohnung.art)} ${v.wohnung.bezeichnung}. Miete, Vorauszahlung, Kaution und Beginn sind aus dem Angebot vorbelegt. Bitte alles prüfen: Mit dem Absenden entsteht das Mietverhältnis, und die Neuvermietung ist abgeschlossen.${offen ? ` Achtung: ${offen === 1 ? "Eine Angabe" : `${offen} Angaben`} aus den Links ${offen === 1 ? "ist" : "sind"} noch nicht übernommen und ${offen === 1 ? "fehlt" : "fehlen"} hier.` : ""}`}
      pfad={[
        { text: "Interessenten", href: "/interessenten" },
        { text: v.mieter.map((m) => m.name).join(", "), href: `/interessenten/${id}` },
      ]}
      zurueck={`/interessenten/${id}`}
      aktion={uebernimmAlsMieterAktion}
      felder={[...MIETVERHAELTNIS_FELDER.filter((f) => !f.name.startsWith("anschriftNachAuszug")).map((f) => (f.name === "nebenkostenVorauszahlung" && v.stromImVertrag ? { ...f, hinweis: HINWEIS_STROM } : f)), ...ZUSATZ, ...(v.nachweise.length ? [FRIST] : [])]}
      werte={{
        beginn: datumZuEingabe(v.beginn),
        kaltmiete: centZuEingabe(a.kaltmieteCent),
        nebenkostenVorauszahlung: centZuEingabe(vorauszahlungCent(a)),
        kaution: centZuEingabe(a.kautionCent),
        personen: v.personen === null ? "" : String(v.personen),
        iban: v.iban ? formatiereIban(v.iban) : "",
        kontoinhaber: v.kontoinhaber ?? "",
        notfallName: v.notfallName ?? "",
        notfallTelefon: v.notfallTelefon ?? "",
        notfallBeziehung: v.notfallBeziehung ?? "",
        pruefdatenWochen: String(PRUEFDATEN_WOCHEN_VORGABE),
      }}
      versteckt={{ id, baseVersion: String(v.version), gezeigt: v.gezeigt }}
      kontoAbFrage
      mieter={v.mieter.map((m) => ({ id: "", name: m.name, email: m.email ?? "", telefon: m.telefon ?? "", anrede: m.anrede === "HERR" || m.anrede === "FRAU" ? m.anrede : "", anredeNachname: m.anrede && nachnameAus(m.name) !== m.nachname ? m.nachname : "", anredeFrei: "", geburtsdatum: datumZuEingabe(m.geburtsdatum), bisherigeAnschrift: m.bisherigeAnschrift ?? "" }))}
      unterlagen={v.selbstauskunft || v.nachweise.length || v.mietangebot ? { selbstauskunft: v.selbstauskunft, mietangebot: v.mietangebot && { am: formatiereZeitpunkt(v.mietangebot.erzeugtAm), gueltigBis: v.mietangebot.gueltigBis && formatiereDatum(v.mietangebot.gueltigBis) }, nachweise: v.nachweise.map((n) => ({ id: n.id, art: n.art, typ: n.typ, am: formatiereZeitpunkt(n.hochgeladenAm) })) } : undefined}
      einzugAufgabe={v.wohnung.art !== "STELLPLATZ"}
      absenden="Mietverhältnis anlegen"
    />
  );
}
