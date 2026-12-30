"use client";

import { Fragment, startTransition, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { DateiOderFotos } from "@/components/dokumente/datei-oder-fotos";
import { TitelVorschlag } from "@/components/dokumente/titel-vorschlag";
import { Auswahl } from "@/components/ui/auswahl";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { Dokumentauswahl } from "@/components/ui/dokumentauswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { Ortsauswahl } from "@/components/ui/ortsauswahl";
import { Textbereich } from "@/components/ui/textbereich";
import { VorgangFeld } from "@/components/ui/vorgang-feld";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { cn } from "@/lib/cn";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { teileFelder, versteckterWert } from "@/lib/ansicht/felder";
import { abschnitteAus } from "@/lib/formular/abschnitte";
import { feldAnker } from "@/lib/formular/adresse";
import { weitererWerte } from "@/lib/formular/weiterer";
import { fragtGeheimnis, useBereit } from "./bereit";
import { FormularAbschnitt } from "./formular-abschnitt";
import { START, type Aktion, type AktionsErgebnis, type FeldDefinition } from "./typen";

interface EingabeProps {
  def: FeldDefinition;
  wert: string;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
}

/** Eingabeelement zu einer Felddefinition. `verknuepfung` (id, aria-…) kommt vom Formularfeld. */
function Eingabe(props: EingabeProps) {
  if (!props.def.gesperrt) return <EingabeElement {...props} />;
  // Ausgegraute Felder schickt der Browser nicht mit; der gespeicherte Wert steht deshalb versteckt daneben.
  return (
    <>
      <input type="hidden" name={props.def.name} value={props.wert} />
      <EingabeElement {...props} />
    </>
  );
}

function EingabeElement({ def, wert, ...rest }: EingabeProps) {
  const verknuepfung = { ...rest, disabled: def.gesperrt };
  const gemeinsam = { ...verknuepfung, name: def.name, defaultValue: wert, placeholder: def.platzhalter };
  switch (def.typ) {
    case "textbereich":
      return <Textbereich rows={def.zeilen ?? 3} {...gemeinsam} />;
    case "auswahl":
      return <Auswahl optionen={def.optionen ?? []} leer={def.leer} {...verknuepfung} name={def.name} defaultValue={wert} />;
    case "ort":
      return <Ortsauswahl optionen={def.optionen ?? []} vorschlaege={def.ortsVorschlaege} leer={def.leer} platzhalter={def.platzhalter} titel={def.auswahlTitel} suchtext={def.suchtext} {...verknuepfung} name={def.name} defaultValue={wert} />;
    case "vorgang":
      return <VorgangFeld {...rest} name={def.name} fuer={def.fuer ?? "dokument"} />;
    case "dokument":
      return <DokumentFeld def={def} wert={wert} {...verknuepfung} />;
    case "datum":
      return <Eingabefeld type="date" {...gemeinsam} />;
    case "euro":
      return <Eingabefeld inputMode="decimal" autoComplete="off" {...gemeinsam} placeholder={def.platzhalter ?? "0,00"} />;
    case "zahl":
      return <Eingabefeld inputMode="decimal" autoComplete="off" {...gemeinsam} />;
    case "email":
      return <Eingabefeld type="email" autoComplete={def.autoVervollstaendigen ?? "off"} {...gemeinsam} />;
    case "passwort":
      return <Eingabefeld type="password" autoComplete={def.autoVervollstaendigen ?? "off"} {...gemeinsam} />;
    case "tel":
      return <Eingabefeld type="tel" autoComplete="off" {...gemeinsam} />;
    case "datei":
      if (def.fotosAlsPdf) return <DateiOderFotos {...verknuepfung} name={def.name} accept={def.accept} />;
      // Am Handy bietet das Feld (ohne `capture`) Kamera und Dateien an.
      return (
        <input
          type="file"
          {...verknuepfung}
          name={def.name}
          accept={def.accept}
          className={cn(
            FELD_KLASSEN,
            "h-auto min-w-0 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text",
          )}
        />
      );
    default:
      return <Eingabefeld type="text" autoComplete={def.autoVervollstaendigen} {...gemeinsam} />;
  }
}

/** Dokumentauswahl; „Neu hochladen“ stellt das steuernde Feld um, danach steht statt der Auswahl das Datei-Feld da. */
function DokumentFeld({ def, wert, ...rest }: EingabeProps & { disabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { neu, ...auswahl } = def.auswahl!;
  const hochladen = () => {
    const form = ref.current?.closest("form");
    const feld = form?.elements.namedItem(neu!.feld);
    if (!(feld instanceof HTMLSelectElement)) return;
    feld.value = neu!.wert;
    feld.dispatchEvent(new Event("input", { bubbles: true }));
    feld.dispatchEvent(new Event("change", { bubbles: true }));
    requestAnimationFrame(() => form?.querySelector<HTMLInputElement>("input[type='file']")?.focus());
  };
  return (
    <div ref={ref} className="min-w-0">
      <Dokumentauswahl {...auswahl} {...rest} name={def.name} defaultValue={wert} leer={def.leer} platzhalter={def.platzhalter} titel={def.auswahlTitel} onNeu={neu && hochladen} />
    </div>
  );
}

/** Ankreuzfeld „ja“/„nein“. Das versteckte „nein“ vorweg sorgt dafür, dass auch ohne Haken ein Wert ankommt. */
function Schalter({ def, wert, fehler }: { def: FeldDefinition; wert: string; fehler?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", def.breit && "sm:col-span-2")}>
      <input type="hidden" name={def.name} value="nein" />
      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          name={def.name}
          value="ja"
          defaultChecked={wert === "ja"}
          aria-invalid={fehler ? true : undefined}
          className="mt-0.5 size-4 shrink-0 accent-akzent"
        />
        <span>
          <span className="font-medium">{def.beschriftung}</span>
          {def.hinweis && <span className="mt-0.5 block text-xs text-gedaempft">{def.hinweis}</span>}
        </span>
      </label>
      {fehler && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
    </div>
  );
}

/** Mehrere Werte zum Ankreuzen (`typ: "mehrfach"`). */
function Mehrfach({ def, wert, fehler }: { def: FeldDefinition; wert: string; fehler?: string }) {
  const gewaehlt = wert.split(",");
  return (
    <fieldset className={cn("min-w-0", def.breit && "sm:col-span-2")}>
      <legend className="mb-1.5 text-sm font-medium">{def.beschriftung}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-x-4 gap-y-2">
        {(def.optionen ?? []).map((o, i) => (
          <label key={o.wert} className="flex min-w-0 items-start gap-2.5 text-sm">
            <input type="checkbox" name={`${def.name}.${i}.wert`} value={o.wert} defaultChecked={gewaehlt.includes(o.wert)} aria-invalid={fehler ? true : undefined} className="mt-0.5 size-4 shrink-0 accent-akzent" />
            <span className="min-w-0 break-words">{o.text}</span>
          </label>
        ))}
      </div>
      {def.hinweis && <p className="mt-1.5 text-xs text-gedaempft">{def.hinweis}</p>}
      {fehler && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
    </fieldset>
  );
}

export interface DatenFormularProps {
  aktion: Aktion;
  felder: FeldDefinition[];
  werte?: Record<string, string>;
  versteckt?: Record<string, string>;
  absenden?: string;
  absendenVariante?: ButtonVariante;
  /** Text über den Feldern, z. B. eine Rückfrage. */
  vorspann?: ReactNode;
  /** Weitere Felder unter den Feldern (nur aus Client-Komponenten), bekommt die Feldfehler. */
  zusatz?: (feldFehler: Record<string, string>, werte: Record<string, string>) => ReactNode;
  /** Paket „kuendigung“: `zusatz` direkt nach dem Feld mit diesem Namen zeigen statt unter allen Feldern (nicht auf Formularseiten) */
  zusatzNach?: string;
  /**
   * Gespeichert: schon beim Eintreffen des Ergebnisses, bevor die Seite neu gezeichnet ist (vgl. `rueckmeldung`). Mit
   * `weiter`, wenn über „… und weiterer Eintrag“ gespeichert wurde: die Werte, die stehen bleiben.
   */
  onGespeichert?: (weiter?: Record<string, string>) => void;
  /** Zweiter Knopf „… und weiterer Eintrag“ (Paket „optik“); die Felder, die dabei stehen bleiben */
  weiterer?: readonly string[] | null;
  /** Formularseite: Felder mit `abschnitt` unter Überschriften in Karten zeigen */
  mitAbschnitten?: boolean;
  /** Name des Formulars für Vorleseprogramme (Formularseite) */
  bezeichnung?: string;
  onErfolg?: () => void;
  onAbbrechen?: () => void;
  /**
   * Kurze Rückmeldung nach Erfolg (`zeigeRueckmeldung`). Sie geht schon beim Eintreffen des Ergebnisses raus: Lädt die
   * Seite dabei neu und verschwindet das Formular (z. B. aus einem leeren Zustand), käme `onErfolg` nicht mehr an.
   */
  rueckmeldung?: string;
}

/**
 * Formular für eine Server Action: Felder aus Definitionen, Feldfehler am Feld, sonstige Fehler
 * (Konflikt, Regel, Rechte) als Meldung oben. Eingaben bleiben bei Fehlern erhalten. Bei einem Konflikt hat die
 * Aktion die Seite neu geladen: Das Formular trägt dann die neue Version, unveränderte Felder zeigen den neuen
 * Stand, und ein Hinweis bittet, vor dem erneuten Speichern zu prüfen.
 */
export function DatenFormular({
  aktion,
  felder,
  werte = {},
  versteckt = {},
  absenden = "Speichern",
  absendenVariante = "primaer",
  vorspann,
  zusatz,
  zusatzNach,
  onGespeichert,
  mitAbschnitten = false,
  bezeichnung,
  weiterer,
  onErfolg,
  onAbbrechen,
  rueckmeldung,
}: DatenFormularProps) {
  const mitWeiterem = useRef(false);
  const [zustand, ausloesen, laeuft] = useActionState(async (vorher: AktionsErgebnis, daten: FormData) => {
    const ergebnis = await aktion(vorher, daten);
    if (ergebnis.status === "ok" && (ergebnis.hinweis || rueckmeldung)) zeigeRueckmeldung(ergebnis.hinweis ?? rueckmeldung ?? "");
    if (ergebnis.status === "ok") onGespeichert?.(weiterer && mitWeiterem.current ? weitererWerte(weiterer, daten) : undefined);
    return ergebnis;
  }, START);
  const gesperrt = !useBereit() && fragtGeheimnis(felder);
  const weitererGedrueckt = useRef(false);
  const basis = useId();
  const formRef = useRef<HTMLFormElement>(null);
  // Felder, von denen andere abhängen (`nurWenn`), mit ihrem aktuellen Wert.
  const steuernd = new Set(felder.flatMap((f) => (f.nurWenn ? [f.nurWenn.feld] : [])));
  const [steuerWerte, setSteuerWerte] = useState<Record<string, string>>(() =>
    Object.fromEntries([...steuernd].map((name) => [name, werte[name] ?? ""])),
  );
  const gelten = felder.filter((f) => !f.nurWenn || f.nurWenn.werte.includes(steuerWerte[f.nurWenn.feld] ?? ""));
  // Paket „ansicht“: ausgeblendete Felder behalten ihren Wert
  const { sichtbar, versteckt: ausgeblendet } = teileFelder(gelten, usePersoenlich().ansicht);

  useEffect(() => {
    if (zustand.status === "ok" && !mitWeiterem.current) onErfolg?.();
    if (zustand.status === "fehler") {
      // Fehler sichtbar machen, auch wenn der Knopf am Ende eines langen Formulars lag:
      // erstes markiertes Feld fokussieren, sonst die Meldung oben zeigen.
      const feld = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
      if (feld) feld.focus();
      else formRef.current?.querySelector("[role='alert']")?.scrollIntoView({ block: "nearest" });
    }
    // Nur auf ein neues Ergebnis reagieren.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zustand]);

  const eingabe = (def: FeldDefinition) =>
    def.typ === "schalter" ? (
      <Schalter key={def.name} def={def} wert={werte[def.name] ?? ""} fehler={feldFehler[def.name]} />
    ) : def.typ === "mehrfach" ? (
      <Mehrfach key={def.name} def={def} wert={werte[def.name] ?? ""} fehler={feldFehler[def.name]} />
    ) : (
      <Formularfeld
        key={def.name}
        id={`${basis}-${def.name}`}
        beschriftung={def.beschriftung}
        hinweis={def.hinweis}
        pflicht={def.pflicht}
        fehler={feldFehler[def.name]}
        className={cn(def.breit && "sm:col-span-2")}
        anker={mitAbschnitten ? feldAnker(def.name) : undefined}
        zusatz={def.titelVorschlag && <TitelVorschlag feld={def.name} {...def.titelVorschlag} />}
      >
        <Eingabe def={def} wert={werte[def.name] ?? ""} />
      </Formularfeld>
    );
  const steuere = (e: { target: EventTarget }) => {
    const ziel = e.target as HTMLInputElement;
    if (steuernd.has(ziel.name)) setSteuerWerte((alt) => (alt[ziel.name] === ziel.value ? alt : { ...alt, [ziel.name]: ziel.value }));
  };
  const feldFehler = zustand.status === "fehler" ? (zustand.feldFehler ?? {}) : {};

  return (
    <form
      method="post"
      ref={formRef}
      noValidate
      aria-label={bezeichnung}
      onChange={steuere}
      // Versteckte Felder (Ortsauswahl, Dokumentauswahl) lösen in React kein `onChange` aus.
      onInput={steuere}
      onSubmit={(e) => {
        e.preventDefault();
        const daten = new FormData(e.currentTarget);
        mitWeiterem.current = weitererGedrueckt.current;
        weitererGedrueckt.current = false;
        startTransition(() => ausloesen(daten));
      }}
      className={cn("flex flex-col", mitAbschnitten ? "gap-6" : "gap-4")}
    >
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      {vorspann}
      {Object.entries(versteckt).map(([name, wert]) => (
        <input key={name} type="hidden" name={name} value={wert} />
      ))}
      {ausgeblendet.map((f) => (
        <input key={f.name} type="hidden" name={f.name} value={versteckterWert(f, werte[f.name])} />
      ))}
      {mitAbschnitten
        ? abschnitteAus(sichtbar).map((a, i) => (
            <FormularAbschnitt key={a.titel ?? i} titel={a.titel}>
              <div className="felder-raster">{a.felder.map(eingabe)}</div>
            </FormularAbschnitt>
          ))
        : sichtbar.length > 0 && (
            <div className="felder-raster">
              {sichtbar.map((f) => (
                <Fragment key={f.name}>
                  {eingabe(f)}
                  {zusatzNach === f.name && <div className="sm:col-span-2">{zusatz?.(feldFehler, werte)}</div>}
                </Fragment>
              ))}
            </div>
          )}
      {!zusatzNach && zusatz?.(feldFehler, werte)}
      <div className="formular-knoepfe flex flex-wrap justify-end gap-2 pt-1">
        {weiterer && (
          // Kein zweiter Absende-Knopf: Die Eingabetaste in einem Feld soll „Anlegen“ auslösen.
          <Button
            variante="sekundaer"
            className="basis-full @min-[29rem]:mr-auto @min-[29rem]:basis-auto"
            disabled={laeuft}
            onClick={() => {
              weitererGedrueckt.current = true;
              formRef.current?.requestSubmit();
            }}
          >
            {absenden} und weiterer Eintrag
          </Button>
        )}
        {onAbbrechen && (
          <Button variante="sekundaer" onClick={onAbbrechen} disabled={laeuft}>
            Abbrechen
          </Button>
        )}
        <Button type="submit" variante={absendenVariante} disabled={laeuft || gesperrt}>
          {laeuft ? "Bitte warten …" : absenden}
        </Button>
      </div>
    </form>
  );
}
