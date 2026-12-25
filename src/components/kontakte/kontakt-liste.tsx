import { Contact, Mail, MapPin, Phone, Smartphone } from "lucide-react";
import Link from "next/link";
import { aendereKontaktAktion, loescheKontaktAktion, loeseKontaktAktion } from "@/app/(app)/kontakte/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { gruppiereKontakte, kontaktAnzeigeName, KONTAKT_ROLLE_BEZEICHNUNG, type KontaktOrt } from "@/lib/kontakt-rolle";
import { gewerkeText } from "@/lib/kontakte/gewerk";
import { telefonHref } from "@/lib/kontakte/telefon";
import { kontaktFelder, kontaktWerte } from "./felder";
import { KontaktAnlegen } from "./kontakt-dialog";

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
  gewerke: string[];
  bevorzugt: boolean;
  fuerMieter: boolean;
  /** für alle Objekte wählbar: hier nur lösen, gelöscht wird auf der Kontaktkarte */
  allgemein: boolean;
  objekte: { id: string; name: string }[];
  aenderbar: boolean;
  loeschbar: boolean;
}

const LINK = "flex min-w-0 items-center gap-1.5 text-gedaempft hover:text-akzent";

/**
 * Kontakte eines Orts (Wohnobjekt oder Mietverhältnis), gruppiert nach Rolle, mit Anlegen/Bearbeiten/Löschen. Ein Kontakt an
 * mehreren Objekten wird hier nur vom Objekt gelöst; gelöscht wird er auf seiner Karte.
 */
export function KontaktListe({
  kontakte,
  ort,
  ortId,
  ueberschrift,
  schreiben,
}: {
  kontakte: KontaktZeile[];
  ort: KontaktOrt;
  ortId: string;
  ueberschrift: string;
  schreiben: boolean;
}) {
  const felder = kontaktFelder(ort);
  const gruppen = gruppiereKontakte(kontakte);
  const anlegen = schreiben ? (
    <KontaktAnlegen
      beschreibung={ort === "wohnobjekt" ? "am Wohnobjekt" : "am Mietverhältnis (nicht Vertragspartner)"}
      felder={felder}
      versteckt={ort === "wohnobjekt" ? { wohnobjektId: ortId } : { mietverhaeltnisId: ortId }}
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
                          <Link href={`/kontakte/${k.id}`} className="underline-offset-4 hover:text-akzent hover:underline">
                            {name}
                          </Link>
                          {k.bezeichnung && <span className="font-normal text-gedaempft"> · {k.bezeichnung}</span>}
                          {k.fuerMieter && (
                            <Abzeichen ton="akzent" className="ml-2 align-middle">
                              für Mieter
                            </Abzeichen>
                          )}
                          {k.allgemein && <Abzeichen className="ml-2 align-middle">für alle Objekte</Abzeichen>}
                          {k.bevorzugt && (
                            <Abzeichen ton="erfolg" className="ml-2 align-middle">
                              bevorzugt
                            </Abzeichen>
                          )}
                        </p>
                        {k.gewerke.length > 0 && <p className="text-gedaempft break-words">{gewerkeText(k.gewerke)}</p>}
                        {k.objekte.length > 1 && (
                          <p className="text-gedaempft break-words">
                            auch:{" "}
                            {k.objekte
                              .filter((o) => o.id !== ortId)
                              .map((o) => o.name)
                              .join(", ")}
                          </p>
                        )}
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
                      {(k.aenderbar || k.loeschbar) && (
                        <div className="-mt-1 -mr-2 flex shrink-0">
                          {k.aenderbar && (
                            <FormularDialog
                              adresse={formularName("kontakt", k.id)}
                              knopf={`${name} bearbeiten`}
                              knopfVariante="geist"
                              icon="stift"
                              nurIcon
                              titel="Kontakt bearbeiten"
                              aktion={aendereKontaktAktion}
                              felder={felder}
                              werte={kontaktWerte(k)}
                              versteckt={{ id: k.id, baseVersion: String(k.version), ...(ort === "wohnobjekt" ? { wohnobjektId: ortId } : {}) }}
                            />
                          )}
                          {(k.objekte.length > 1 || k.allgemein) && k.aenderbar && schreiben && (
                            <LoeschenDialog
                              knopf={`${name} von diesem Objekt entfernen`}
                              nurIcon
                              art="entfernen"
                              was="Zuordnung"
                              aktion={loeseKontaktAktion}
                              id={k.id}
                              versteckt={{ wohnobjektId: ortId }}
                              text={`${name} gehört danach nicht mehr zu diesem Objekt. ${k.allgemein ? "Er bleibt für alle Objekte wählbar." : "Der Kontakt selbst und seine anderen Objekte bleiben."}`}
                            />
                          )}
                          {k.objekte.length <= 1 && !k.allgemein && k.loeschbar && (
                            <LoeschenDialog
                              knopf={`${name} löschen`}
                              nurIcon
                              was="Kontakt"
                              aktion={loescheKontaktAktion}
                              id={k.id}
                              text={`${name} (${KONTAKT_ROLLE_BEZEICHNUNG[g.rolle]}) wird gelöscht. Das lässt sich nicht rückgängig machen.`}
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
