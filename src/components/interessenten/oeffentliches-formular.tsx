"use client";

// Öffentliche Formulare der Interessenten je Phase (Paket „interessenten“), zuerst fürs Handy. Fragen und Texte kommen aus
// src/lib/interessenten/fragen.ts; was der Dienst nicht annimmt, prüft und verwirft er selbst.

import { CircleCheck } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { DatenFormular } from "@/components/formular/daten-formular";
import type { Aktion } from "@/components/formular/typen";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Textbereich } from "@/components/ui/textbereich";
import type { AngabenAnmietung, AngabenBesichtigung, AngabenEntscheidung } from "@/lib/interessenten/angaben";
import { MAX_PERSONEN } from "@/lib/interessenten/arten";
import { FRAGE, frageSchwelle, HINWEIS } from "@/lib/interessenten/fragen";
import { centZuEingabe } from "@/lib/geld";
import { formatiereIban } from "@/lib/iban";
import { JaNein } from "./ja-nein";
import { PersonenFelder, type PersonFeldDefinition } from "./personen-felder";

type Fehler = Record<string, string>;

function Abschnitt({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-rand pt-5 first:border-t-0 first:pt-0">
      <h2 className="text-base font-semibold tracking-tight">{titel}</h2>
      {children}
    </section>
  );
}

/** Dank nach dem Absenden über den offenen Link (die Angaben erscheinen dort nie wieder). */
export function BesichtigungFormular({ aktion, offen, werte }: { aktion: Aktion; offen: boolean; werte: AngabenBesichtigung | null }) {
  const [fertig, setFertig] = useState(false);
  if (fertig) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
        <CircleCheck className="size-10 text-erfolg" aria-hidden />
        <p className="text-base font-semibold">Vielen Dank, Ihre Anfrage ist angekommen.</p>
        <p className="lesebreite text-sm text-gedaempft">Der Vermieter meldet sich bei Ihnen. Sie müssen nichts weiter tun.</p>
      </div>
    );
  }
  return (
    <DatenFormular
      bezeichnung="Besichtigung anfragen"
      aktion={aktion}
      absenden={offen ? "Anfrage absenden" : "Angaben speichern"}
      rueckmeldung={offen ? "Gesendet" : "Gespeichert"}
      onErfolg={offen ? () => setFertig(true) : undefined}
      felder={[
        { name: "vorname", beschriftung: "Vorname", pflicht: true, autoVervollstaendigen: "given-name" },
        { name: "name", beschriftung: "Name", pflicht: true, autoVervollstaendigen: "family-name" },
        { name: "telefon", beschriftung: "Telefon", typ: "tel", hinweis: "Eine der drei Kontaktangaben genügt." },
        { name: "email", beschriftung: "E-Mail", typ: "email", autoVervollstaendigen: "email" },
        { name: "anschrift", beschriftung: "Anschrift", breit: true, autoVervollstaendigen: "street-address" },
        { name: "wunschtermine", beschriftung: FRAGE.wunschtermine, breit: true, hinweis: "Freiwillig, zum Beispiel „werktags ab 17 Uhr“." },
      ]}
      werte={werte ? { vorname: werte.vorname, name: werte.name, telefon: werte.telefon ?? "", email: werte.email ?? "", anschrift: werte.anschrift ?? "", wunschtermine: werte.wunschtermine ?? "" } : {}}
    />
  );
}

export interface AnmietungFragen {
  haustiere: boolean;
  einkommenArt: "BETRAG" | "SCHWELLE";
  schwelleCent: number | null;
}

function AnmietungFelder({ fragen, a, fehler }: { fragen: AnmietungFragen; a: AngabenAnmietung | null; fehler: Fehler }) {
  const basis = useId();
  const [stelle, setStelle] = useState(a?.oeffentlicheStelle ?? null);
  const [tiere, setTiere] = useState(a?.haustiere ?? null);
  const nachBetrag = fragen.einkommenArt === "BETRAG";
  const personFelder: PersonFeldDefinition[] = [
    { name: "vorname", beschriftung: "Vorname", pflicht: true, autofill: "given-name" },
    { name: "name", beschriftung: "Name", pflicht: true, autofill: "family-name" },
    { name: "beruf", beschriftung: "Derzeit ausgeübter Beruf" },
    { name: "arbeitgeber", beschriftung: "Derzeitiger Arbeitgeber" },
    ...(nachBetrag && stelle !== true ? [{ name: "einkommen", beschriftung: FRAGE.einkommenBetrag, typ: "euro" as const, breit: true, hinweis: "In Euro. Wofür Belastungen entstehen, möchten wir nicht wissen." }] : []),
  ];
  return (
    <div className="flex flex-col gap-6">
      <Abschnitt titel="Zahlung der Miete">
        <JaNein name="oeffentlicheStelle" frage={FRAGE.oeffentlicheStelle} hinweis="Bei „Ja“ entfällt die Frage nach dem Einkommen." wert={a?.oeffentlicheStelle ?? null} fehler={fehler.oeffentlicheStelle} onWahl={setStelle} />
      </Abschnitt>
      <Abschnitt titel="Künftige Vertragspartner">
        <PersonenFelder
          felder={personFelder}
          start={(a?.personen ?? []).map((p) => ({ vorname: p.vorname, name: p.name, beruf: p.beruf ?? "", arbeitgeber: p.arbeitgeber ?? "", einkommen: p.einkommenCent === null ? "" : centZuEingabe(p.einkommenCent) }))}
          fehler={fehler}
          max={MAX_PERSONEN}
          hinzufuegen="Weiteren Vertragspartner hinzufügen"
        />
        {!nachBetrag && fragen.schwelleCent !== null && stelle !== true && <JaNein name="schwelleErreicht" frage={frageSchwelle(fragen.schwelleCent)} wert={a?.schwelleErreicht ?? null} fehler={fehler.schwelleErreicht} />}
      </Abschnitt>
      <Abschnitt titel="Wer zieht ein?">
        <div className="felder-raster">
          <Formularfeld id={`${basis}-erw`} beschriftung="Zahl der Erwachsenen" fehler={fehler.erwachsene}>
            <Eingabefeld name="erwachsene" inputMode="numeric" autoComplete="off" defaultValue={a?.erwachsene ?? ""} />
          </Formularfeld>
          <Formularfeld id={`${basis}-kind`} beschriftung="Zahl der Kinder" fehler={fehler.kinder}>
            <Eingabefeld name="kinder" inputMode="numeric" autoComplete="off" defaultValue={a?.kinder ?? ""} />
          </Formularfeld>
        </div>
        <p className="text-xs text-gedaempft">{HINWEIS.mitbewohner}</p>
      </Abschnitt>
      <Abschnitt titel="Weitere Fragen">
        {fragen.haustiere && (
          <>
            <JaNein name="haustiere" frage={FRAGE.haustiere} hinweis={HINWEIS.haustiere} wert={a?.haustiere ?? null} fehler={fehler.haustiere} onWahl={setTiere} />
            {tiere && (
              <Formularfeld id={`${basis}-tiere`} beschriftung="Welche Tiere?" fehler={fehler.haustiereWelche}>
                <Eingabefeld name="haustiereWelche" autoComplete="off" maxLength={200} defaultValue={a?.haustiereWelche ?? ""} />
              </Formularfeld>
            )}
          </>
        )}
        <JaNein name="insolvenz" frage={FRAGE.insolvenz} wert={a?.insolvenz ?? null} fehler={fehler.insolvenz} />
        <JaNein name="raeumungstitel" frage={FRAGE.raeumungstitel} wert={a?.raeumungstitel ?? null} fehler={fehler.raeumungstitel} />
        <p className="text-xs text-gedaempft">{HINWEIS.mehrerePersonen}</p>
      </Abschnitt>
    </div>
  );
}

export function AnmietungFormular({ aktion, fragen, werte }: { aktion: Aktion; fragen: AnmietungFragen; werte: AngabenAnmietung | null }) {
  return <DatenFormular bezeichnung="Selbstauskunft" aktion={aktion} felder={[]} absenden="Angaben speichern" rueckmeldung="Gespeichert" zusatz={(fehler) => <AnmietungFelder fragen={fragen} a={werte} fehler={fehler} />} />;
}

const VERTRAG_FELDER: PersonFeldDefinition[] = [
  { name: "anrede", beschriftung: "Anrede", typ: "anrede" },
  { name: "geburtsdatum", beschriftung: "Geburtsdatum", typ: "datum", autofill: "bday" },
  { name: "vorname", beschriftung: "Vorname", pflicht: true, autofill: "given-name" },
  { name: "name", beschriftung: "Name", pflicht: true, autofill: "family-name" },
  { name: "anschrift", beschriftung: "Bisherige Anschrift", breit: true, autofill: "street-address" },
  { name: "telefon", beschriftung: "Telefon", typ: "tel", autofill: "tel" },
  { name: "email", beschriftung: "E-Mail", typ: "email", autofill: "email" },
];

function EntscheidungFelder({ a, fehler }: { a: AngabenEntscheidung | null; fehler: Fehler }) {
  const basis = useId();
  const [ja, setJa] = useState({ eins: a?.verzugZweiMonate ?? null, zwei: a?.verzugLaenger ?? null, kuendigung: a?.kuendigung ?? null });
  const feld = (name: string, beschriftung: string, wert: string | null | undefined, o: { breit?: boolean; hinweis?: string; tel?: boolean } = {}) => (
    <Formularfeld id={`${basis}-${name}`} beschriftung={beschriftung} fehler={fehler[name]} hinweis={o.hinweis} className={o.breit ? "sm:col-span-2" : undefined}>
      <Eingabefeld name={name} type={o.tel ? "tel" : "text"} autoComplete="off" defaultValue={wert ?? ""} />
    </Formularfeld>
  );
  return (
    <div className="flex flex-col gap-6">
      <Abschnitt titel="Angaben für den Vertrag">
        <PersonenFelder
          felder={VERTRAG_FELDER}
          start={(a?.personen ?? []).map((p) => ({ anrede: p.anrede ?? "", vorname: p.vorname, name: p.name, geburtsdatum: p.geburtsdatum ?? "", anschrift: p.anschrift ?? "", telefon: p.telefon ?? "", email: p.email ?? "" }))}
          fehler={fehler}
          max={MAX_PERSONEN}
          ueberschrift="Mieter"
          hinzufuegen="Weiteren künftigen Mieter hinzufügen"
        />
      </Abschnitt>
      <Abschnitt titel="Bankverbindung">
        <p className="-mt-2 text-xs text-gedaempft">{HINWEIS.bank}</p>
        <div className="felder-raster">
          {feld("iban", "IBAN", a?.iban ? formatiereIban(a.iban) : "", { breit: true })}
          {feld("kontoinhaber", "Kontoinhaber", a?.kontoinhaber, { breit: true })}
        </div>
      </Abschnitt>
      <Abschnitt titel="Notfallkontakt (freiwillig)">
        <p className="-mt-2 text-xs text-gedaempft">{HINWEIS.notfall}</p>
        <div className="felder-raster">
          {feld("notfallName", "Name", a?.notfallName)}
          {feld("notfallTelefon", "Telefon", a?.notfallTelefon, { tel: true })}
          {feld("notfallBeziehung", "Beziehung zu Ihnen", a?.notfallBeziehung, { breit: true, hinweis: "Zum Beispiel „Schwester“ oder „Nachbar“." })}
        </div>
      </Abschnitt>
      <Abschnitt titel="Bisheriges Mietverhältnis">
        <JaNein name="verzugZweiMonate" frage={FRAGE.verzugZweiMonate} wert={a?.verzugZweiMonate ?? null} onWahl={(eins) => setJa((x) => ({ ...x, eins }))} />
        <JaNein name="verzugLaenger" frage={FRAGE.verzugLaenger} wert={a?.verzugLaenger ?? null} onWahl={(zwei) => setJa((x) => ({ ...x, zwei }))} />
        <JaNein name="kuendigung" frage={FRAGE.kuendigung} wert={a?.kuendigung ?? null} onWahl={(kuendigung) => setJa((x) => ({ ...x, kuendigung }))} />
        {ja.kuendigung && feld("kuendigungWelche", FRAGE.kuendigungWelche, a?.kuendigungWelche)}
        {(ja.eins || ja.zwei || ja.kuendigung) && (
          <Formularfeld id={`${basis}-gruende`} beschriftung={FRAGE.gruende} hinweis={HINWEIS.gruende} fehler={fehler.gruende}>
            <Textbereich name="gruende" rows={4} maxLength={1000} defaultValue={a?.gruende ?? ""} />
          </Formularfeld>
        )}
        <p className="text-xs text-gedaempft">{HINWEIS.mehrerePersonen} Wer Ihr bisheriger Vermieter ist, fragen wir nicht.</p>
      </Abschnitt>
    </div>
  );
}

export function EntscheidungFormular({ aktion, werte }: { aktion: Aktion; werte: AngabenEntscheidung | null }) {
  return <DatenFormular bezeichnung="Angaben für den Vertrag" aktion={aktion} felder={[]} absenden="Angaben speichern" rueckmeldung="Gespeichert" zusatz={(fehler) => <EntscheidungFelder a={werte} fehler={fehler} />} />;
}

