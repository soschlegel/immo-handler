// Reiter „Exposé“ an der Einheit (Paket „Exposé“): Fotos, Grundriss, Energieausweis des Gebäudes, Angaben fürs
// Exposé und das Erzeugen als PDF. Serverkomponente; die Bedienung steckt in galerie.tsx und expose-teile.tsx.

import Link from "next/link";
import { aendereEnergieausweisAktion, legeEnergieausweisAnAktion, loescheEnergieausweisAktion } from "@/app/(app)/wohnungen/expose-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereDatum } from "@/lib/datum";
import { ausstattungsListe, energieausweisZeilen } from "@/lib/expose";
import { formatiereEuro } from "@/lib/geld";
import type { Akteur } from "@/server/access/regeln";
import { rechteAmOrt, type OrtRechte } from "@/server/access/sicht";
import { holeExpose } from "@/server/dienste/expose";
import { AngabenDialog, ExposeErzeugen, Grundrisse } from "./expose-teile";
import { energieausweisWerte, ENERGIEAUSWEIS_FELDER, EXPOSE_ANGEBOT_FELDER, EXPOSE_TEXT_FELDER, exposeWerte } from "./felder";
import { Galerie } from "./galerie";

/** Wert oder Vorschlag aus den Daten (gekennzeichnet). */
function mitVorschlag(wert: string | null, vorschlag: string | null) {
  if (wert) return wert;
  if (vorschlag) return <span className="text-gedaempft">{vorschlag} (Vorschlag)</span>;
  return null;
}

export async function ExposeReiter({ akteur, wohnungId, rechte: rechteVorab }: { akteur: Akteur; wohnungId: string; rechte?: OrtRechte }) {
  const [x, rechte] = await Promise.all([holeExpose(akteur, wohnungId), rechteVorab ?? rechteAmOrt(akteur, { wohnungId })]);
  const schreiben = rechte.schreiben;
  const loeschen = rechte.unterangabeLoeschen;
  const e = x.angaben;
  const v = x.vorschlaege;
  const ea = x.energieausweis;
  const werte = exposeWerte(e, v);
  const euro = (c: number | null) => (c === null ? null : formatiereEuro(c));
  const ausstattung = ausstattungsListe(e.merkmale, e.freieMerkmale);
  const ortText = ea.ort === "wohnung" ? "dieses Haus" : `das Gebäude (Wohnobjekt ${x.wohnung.wohnobjekt.name}, gilt für alle Einheiten darin)`;

  const ausweisDialog =
    schreiben &&
    (ea.angaben ? (
      <FormularDialog
        adresse={formularName("energieausweis", ea.angaben.id)}
        knopf="Bearbeiten"
        icon="stift"
        titel="Energieausweis bearbeiten"
        beschreibung={`Angaben für ${ortText}.`}
        aktion={aendereEnergieausweisAktion}
        felder={ENERGIEAUSWEIS_FELDER}
        werte={energieausweisWerte(ea.angaben, x.wohnung.wohnobjekt.baujahr)}
        versteckt={{ id: ea.angaben.id, baseVersion: String(ea.angaben.version) }}
      />
    ) : (
      <FormularDialog
        adresse="energieausweis-neu"
        knopf="Angaben eintragen"
        icon="plus"
        titel="Energieausweis eintragen"
        beschreibung={`Angaben für ${ortText}.`}
        aktion={legeEnergieausweisAnAktion}
        felder={ENERGIEAUSWEIS_FELDER}
        werte={energieausweisWerte(null, x.wohnung.wohnobjekt.baujahr)}
        versteckt={ea.ort === "wohnung" ? { wohnungId: ea.ortId } : { wohnobjektId: ea.ortId }}
        absenden="Eintragen"
      />
    ));

  return (
    <div className="flex flex-col gap-6">
      <Karte className="min-w-0">
        <KarteKopf titel="Fotos" beschreibung="Reihenfolge wie im Exposé; das Titelbild steht auf der ersten Seite." />
        <KarteInhalt>
          <Galerie wohnungId={x.wohnung.id} version={e.version} fotos={x.fotos} schreiben={schreiben} loeschen={loeschen} />
        </KarteInhalt>
      </Karte>

      <div className="spalten-karte">
      <Karte className="min-w-0">
        <KarteKopf
          titel="Angaben fürs Exposé"
          aktionen={
            schreiben && (
              <AngabenDialog
                wohnungId={x.wohnung.id}
                version={e.version}
                felder={EXPOSE_TEXT_FELDER}
                werte={werte}
                merkmale={e.merkmale}
                titel="Beschreibung und Ausstattung"
                knopf="Texte"
              />
            )
          }
        />
        <KarteInhalt className="flex flex-col gap-4">
          <Datenliste
            eintraege={[
              { titel: "Überschrift", wert: mitVorschlag(e.ueberschrift, v.ueberschrift), breit: true },
              { titel: "Objektbeschreibung", wert: e.beschreibung, breit: true },
              { titel: "Ausstattung", wert: [e.ausstattungText, ausstattung.length ? `• ${ausstattung.join("\n• ")}` : null].filter(Boolean).join("\n\n"), breit: true },
              { titel: "Lage", wert: e.lageText, breit: true },
              ...(e.sonstiges ? [{ titel: "Sonstiges", wert: e.sonstiges, breit: true }] : []),
            ]}
          />
        </KarteInhalt>
      </Karte>

      <Karte className="min-w-0">
        <KarteKopf
          titel="Angebot und Kontakt"
          aktionen={
            schreiben && (
              <AngabenDialog
                wohnungId={x.wohnung.id}
                version={e.version}
                felder={EXPOSE_ANGEBOT_FELDER}
                werte={werte}
                titel="Angebot und Kontakt"
                knopf="Bearbeiten"
              />
            )
          }
        />
        <KarteInhalt>
          <Datenliste
            eintraege={[
              { titel: "Kaltmiete", wert: mitVorschlag(euro(e.kaltmieteCent), euro(v.kaltmieteCent)) },
              { titel: "Nebenkosten", wert: mitVorschlag(euro(e.nebenkostenCent), euro(v.nebenkostenCent)) },
              { titel: "Kaution", wert: mitVorschlag(euro(e.kautionCent), euro(v.kautionCent)) },
              { titel: "Frei ab", wert: e.freiAb ? formatiereDatum(e.freiAb) : "nach Vereinbarung" },
              { titel: "Kontakt", wert: mitVorschlag(e.kontaktName, v.kontaktName) },
              { titel: "Telefon / E-Mail", wert: mitVorschlag([e.kontaktTelefon, e.kontaktEmail].filter(Boolean).join(" · ") || null, [v.kontaktTelefon, v.kontaktEmail].filter(Boolean).join(" · ") || null) },
              {
                titel: "3D-Rundgang",
                breit: true,
                wert: e.rundgangUrl && (
                  <a href={e.rundgangUrl} target="_blank" rel="noopener noreferrer" className="break-all text-akzent underline-offset-4 hover:underline">
                    {e.rundgangUrl}
                  </a>
                ),
              },
            ]}
          />
          <p className="mt-3 text-xs text-gedaempft">
            Vorschläge stammen aus dem letzten Mietverhältnis und den Vermieter-Angaben; sie gelten im Exposé, bis Sie eigene Werte speichern.
          </p>
        </KarteInhalt>
      </Karte>

      <Karte className="min-w-0">
        <KarteKopf titel="Grundriss" beschreibung="Der gewählte Grundriss erscheint im Exposé (nur als Bild)." />
        <KarteInhalt>
          <Grundrisse wohnungId={x.wohnung.id} version={e.version} grundrisse={x.grundrisse} schreiben={schreiben} loeschen={loeschen} />
        </KarteInhalt>
      </Karte>

      {ea.noetig ? (
        <Karte className="min-w-0">
          <KarteKopf
            titel="Energieausweis"
            beschreibung={ea.ort === "wohnung" ? "Gilt für dieses Haus." : `Gilt für das Gebäude: ${x.wohnung.wohnobjekt.name}.`}
            aktionen={
              <>
                {ausweisDialog}
                {loeschen && ea.angaben && (
                  <LoeschenDialog
                    knopf="Energieausweis löschen"
                    nurIcon
                    titel="Energieausweis-Angaben löschen?"
                    was="Energieausweis"
                    aktion={loescheEnergieausweisAktion}
                    id={ea.angaben.id}
                  />
                )}
              </>
            }
          />
          <KarteInhalt>
            <Datenliste eintraege={energieausweisZeilen(ea.angaben).map(([titel, wert]) => ({ titel, wert }))} />
          </KarteInhalt>
        </Karte>
      ) : (
        <Karte className="min-w-0">
          <KarteKopf titel="Energieausweis" />
          <KarteInhalt>
            <p className="text-sm text-gedaempft">Für einen Stellplatz oder eine Garage braucht das Exposé keine Energieausweis-Angaben.</p>
          </KarteInhalt>
        </Karte>
      )}
      </div>

      <Karte className="min-w-0">
        <KarteKopf titel="Exposé als PDF" beschreibung="Ohne Angaben zu Mietern. Das PDF wird heruntergeladen und als Dokument an der Einheit abgelegt (nicht für Mieter freigegeben)." />
        <KarteInhalt className="flex flex-col gap-4">
          {schreiben ? (
            <ExposeErzeugen wohnungId={x.wohnung.id} fehlend={ea.fehlend} />
          ) : (
            <p className="text-sm text-gedaempft">Ein Exposé erzeugen können Bearbeiter und Administratoren.</p>
          )}
          {x.erzeugte.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-gedaempft">Bisher erzeugt</p>
              <ul className="flex flex-col gap-1 text-sm">
                {x.erzeugte.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-x-3">
                    <Link href={`/dokumente/${d.id}`} className="text-akzent underline-offset-4 hover:underline">
                      {d.titel}
                    </Link>
                    <a href={`/api/dokumente/${d.id}/datei`} target="_blank" rel="noopener" className="text-gedaempft hover:underline">
                      öffnen
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </KarteInhalt>
      </Karte>
    </div>
  );
}
