import { Contact, Mail, MapPin, Phone, Smartphone } from "lucide-react";
import { aendereKontaktAktion, legeKontaktAnAktion, loescheKontaktAktion } from "@/app/(app)/kontakte/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { gruppiereKontakte, kontaktAnzeigeName, KONTAKT_ROLLE_BEZEICHNUNG, type KontaktOrt } from "@/lib/kontakt-rolle";
import { kontaktFelder, kontaktWerte } from "./felder";

type Text = string | null;

export interface KontaktZeile {
  id: string;
  version: number;
  rolle: string;
  bezeichnung: Text;
  name: string;
  firma: Text;
  email: Text;
  telefon: Text;
  mobil: Text;
  anschrift: Text;
  notiz: Text;
  fuerMieter?: boolean;
}

const LINK = "flex min-w-0 items-center gap-1.5 text-gedaempft hover:text-akzent";

function telefonHref(nummer: string): string {
  return `tel:${nummer.replace(/[^\d+]/g, "")}`;
}

/** Kontakte eines Orts (Wohnobjekt oder Mietverhältnis), gruppiert nach Rolle, mit Anlegen/Bearbeiten/Löschen. */
export function KontaktListe({
  kontakte,
  ort,
  ortId,
  ueberschrift,
  schreiben,
  loeschen,
}: {
  kontakte: KontaktZeile[];
  ort: KontaktOrt;
  ortId: string;
  ueberschrift: string;
  schreiben: boolean;
  loeschen: boolean;
}) {
  const felder = kontaktFelder(ort);
  const gruppen = gruppiereKontakte(kontakte);
  const anlegen = schreiben ? (
    <FormularDialog
      knopf="Kontakt anlegen"
      icon="plus"
      titel="Kontakt anlegen"
      beschreibung={ort === "wohnobjekt" ? "am Wohnobjekt" : "am Mietverhältnis (nicht Vertragspartner)"}
      aktion={legeKontaktAnAktion}
      felder={felder}
      versteckt={ort === "wohnobjekt" ? { wohnobjektId: ortId } : { mietverhaeltnisId: ortId }}
      absenden="Anlegen"
    />
  ) : null;

  return (
    <Karte aria-label={ueberschrift} role="region">
      <KarteKopf
        titel={kontakte.length > 1 ? `${ueberschrift} (${kontakte.length})` : ueberschrift}
        aktionen={anlegen}
      />
      {gruppen.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-4 text-sm text-gedaempft">
          <Contact className="size-4 shrink-0" aria-hidden />
          <p>
            Noch keine Kontakte.
            {schreiben &&
              (ort === "wohnobjekt"
                ? " Zum Beispiel WEG-Verwaltung, Hausmeister oder Verwaltungsbeirat."
                : " Zum Beispiel Bürge, Betreuer oder Angehörige.")}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-rand">
          {gruppen.map((g) => (
            <section key={g.rolle} aria-label={KONTAKT_ROLLE_BEZEICHNUNG[g.rolle]} className="px-5 py-3">
              <h3 className="text-xs font-medium tracking-wide text-gedaempft uppercase">
                {KONTAKT_ROLLE_BEZEICHNUNG[g.rolle]}
              </h3>
              <ul className="mt-1 divide-y divide-rand/60">
                {g.kontakte.map((k) => {
                  const name = kontaktAnzeigeName(k);
                  return (
                    <li key={k.id} className="flex items-start gap-2 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium break-words">
                          {name}
                          {k.bezeichnung && <span className="font-normal text-gedaempft"> · {k.bezeichnung}</span>}
                          {k.fuerMieter && (
                            <Abzeichen ton="akzent" className="ml-2 align-middle">
                              für Mieter
                            </Abzeichen>
                          )}
                        </p>
                        {k.name && k.firma && <p className="text-gedaempft break-words">{k.firma}</p>}
                        {k.email && (
                          <a href={`mailto:${k.email}`} className={`mt-0.5 ${LINK} break-all`}>
                            <Mail className="size-3.5 shrink-0" aria-hidden />
                            {k.email}
                          </a>
                        )}
                        {(k.telefon || k.mobil) && (
                          <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
                            {k.telefon && (
                              <a href={telefonHref(k.telefon)} className={LINK}>
                                <Phone className="size-3.5 shrink-0" aria-hidden />
                                {k.telefon}
                              </a>
                            )}
                            {k.mobil && (
                              <a href={telefonHref(k.mobil)} className={LINK}>
                                <Smartphone className="size-3.5 shrink-0" aria-hidden />
                                {k.mobil}
                              </a>
                            )}
                          </div>
                        )}
                        {k.anschrift && (
                          <p className="mt-0.5 flex items-start gap-1.5 whitespace-pre-line text-gedaempft">
                            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                            {k.anschrift}
                          </p>
                        )}
                        {k.notiz && <Klapptext text={k.notiz} zeilenumbrueche className="mt-1 text-gedaempft" />}
                      </div>
                      {(schreiben || loeschen) && (
                        <div className="-mt-1 -mr-2 flex shrink-0">
                          {schreiben && (
                            <FormularDialog
                              knopf={`${name} bearbeiten`}
                              knopfVariante="geist"
                              icon="stift"
                              nurIcon
                              titel="Kontakt bearbeiten"
                              aktion={aendereKontaktAktion}
                              felder={felder}
                              werte={kontaktWerte(k)}
                              versteckt={{ id: k.id, baseVersion: String(k.version) }}
                            />
                          )}
                          {loeschen && (
                            <FormularDialog
                              knopf={`${name} löschen`}
                              knopfVariante="geist"
                              icon="loeschen"
                              nurIcon
                              titel="Kontakt löschen?"
                              aktion={loescheKontaktAktion}
                              felder={[]}
                              versteckt={{ id: k.id }}
                              absenden="Löschen"
                              absendenVariante="gefahr"
                              vorspann={
                                <p className="text-gedaempft">
                                  {name} ({KONTAKT_ROLLE_BEZEICHNUNG[g.rolle]}) wird entfernt. Das lässt sich nicht
                                  rückgängig machen.
                                </p>
                              }
                            />
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Karte>
  );
}
