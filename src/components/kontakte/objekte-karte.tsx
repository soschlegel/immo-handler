import Link from "next/link";
import { loeseKontaktAktion, ordneKontaktZuAktion, setzeKontaktFreigabeAktion, setzeKontaktFuerAlleAktion } from "@/app/(app)/kontakte/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { ortsOptionen } from "@/lib/orts-optionen";
import type { KontaktAnsicht } from "@/server/dienste/kontakte";

/**
 * Objekte, für die der Kontakt gilt: zuordnen, entfernen und je Objekt die Freigabe für Mieter. `auswahl`: Objekte, die die Person
 * bearbeiten darf (null = sie darf den Kontakt nicht ändern). Das letzte Objekt entfernt nur ein Administrator; ob der Kontakt
 * (zusätzlich) für alle Objekte wählbar ist, entscheidet auch nur er.
 */
export function ObjekteKarte({ k, name, auswahl, admin }: { k: KontaktAnsicht; name: string; auswahl: { id: string; name: string }[] | null; admin: boolean }) {
  const darf = new Set(auswahl?.map((o) => o.id));
  const offen = (auswahl ?? []).filter((o) => !k.objekte.some((x) => x.id === o.id));
  return (
    <Karte data-testid="kontakt-objekte">
      <KarteKopf
        titel="Gilt für"
        aktionen={
          offen.length > 0 && (
            <FormularDialog
              knopf="Objekt zuordnen"
              icon="plus"
              titel="Objekt zuordnen"
              aktion={ordneKontaktZuAktion}
              felder={[
                { name: "wohnobjektId", beschriftung: "Wohnobjekt", typ: "ort", pflicht: true, optionen: ortsOptionen({ objekte: offen, wohnungen: [] }, { objektWert: (id) => id }), auswahlTitel: "Wohnobjekt wählen", platzhalter: "Wohnobjekt wählen", breit: true },
                { name: "fuerMieter", beschriftung: "Für alle Mieter des Objekts sichtbar", typ: "schalter", breit: true, hinweis: "Mieter sehen den Kontakt dann im Mieter-Bereich (ohne Notiz)." },
              ]}
              versteckt={{ id: k.id }}
              absenden="Zuordnen"
              vorspann={k.allgemein ? <p className="text-sm text-gedaempft">Der Kontakt bleibt für alle Objekte wählbar. Mit der Zuordnung steht er zusätzlich bei diesem Objekt, im Schaden dort weiter oben, und lässt sich dessen Mietern zeigen.</p> : undefined}
            />
          )
        }
      />
      {(k.allgemein || (admin && auswahl)) && (
        <KarteInhalt className="flex items-start justify-between gap-3">
          <div className="min-w-0 text-sm">
            <p className="font-medium">{k.allgemein ? "Für alle Objekte wählbar" : "Nur für die genannten Objekte wählbar"}</p>
            {k.allgemein && (
              <p className="text-gedaempft">
                Alle Personen der Verwaltung sehen den Kontakt, ändern können ihn Administratoren. Mieter sehen ihn nur, wenn er unten an ihrem Objekt für sie freigegeben ist.
              </p>
            )}
          </div>
          {admin && auswahl && (k.objekte.length > 0 || !k.allgemein) && (
            <span className="-mr-2 shrink-0">
              <FormularDialog
                knopf="Für alle Objekte ändern"
                knopfVariante="geist"
                icon="stift"
                nurIcon
                titel="Für alle Objekte wählbar"
                aktion={setzeKontaktFuerAlleAktion}
                felder={[
                  {
                    name: "fuerAlleObjekte",
                    beschriftung: "Für alle Objekte wählbar",
                    typ: "schalter",
                    breit: true,
                    hinweis: "An: Alle Personen der Verwaltung sehen den Kontakt und können ihn überall wählen, ändern können ihn nur Administratoren. Aus: Er gilt nur für die zugeordneten Objekte.",
                  },
                ]}
                werte={{ fuerAlleObjekte: k.allgemein ? "ja" : "nein" }}
                versteckt={{ id: k.id }}
              />
            </span>
          )}
        </KarteInhalt>
      )}
      {k.objekte.length > 0 && (
        <ul className={`divide-y divide-rand ${k.allgemein || (admin && auswahl) ? "border-t border-rand" : ""}`}>
          {k.objekte.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <Link href={`/wohnobjekte/${o.id}`} className="font-medium break-words underline-offset-4 hover:text-akzent hover:underline">
                  {o.name}
                </Link>
                {o.fuerMieter && <Abzeichen ton="akzent">für Mieter</Abzeichen>}
              </span>
              {darf.has(o.id) && (
                <span className="-mr-2 flex shrink-0">
                  <FormularDialog
                    knopf={`Freigabe für Mieter: ${o.name}`}
                    knopfVariante="geist"
                    icon="stift"
                    nurIcon
                    titel={`Freigabe für Mieter: ${o.name}`}
                    aktion={setzeKontaktFreigabeAktion}
                    felder={[{ name: "fuerMieter", beschriftung: "Für alle Mieter des Objekts sichtbar", typ: "schalter", breit: true, hinweis: "Gilt nur für dieses Objekt. Mieter sehen den Kontakt ohne Notiz und ohne seine anderen Objekte." }]}
                    werte={{ fuerMieter: o.fuerMieter ? "ja" : "nein" }}
                    versteckt={{ id: k.id, wohnobjektId: o.id }}
                  />
                  {(admin || k.objekte.length > 1) && (
                    <LoeschenDialog
                      knopf={`${o.name} entfernen`}
                      nurIcon
                      art="entfernen"
                      was="Zuordnung"
                      aktion={loeseKontaktAktion}
                      id={k.id}
                      versteckt={{ wohnobjektId: o.id }}
                      text={
                        k.allgemein
                          ? `${name} gehört danach nicht mehr zu ${o.name}, bleibt aber für alle Objekte wählbar.`
                          : k.objekte.length === 1
                            ? `${name} gilt danach für alle Objekte: Alle Personen der Verwaltung sehen den Kontakt, ändern können ihn nur Administratoren.`
                            : `${name} gehört danach nicht mehr zu ${o.name}. Schäden und Aufgaben, an denen der Kontakt schon steht, bleiben.`
                      }
                    />
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Karte>
  );
}
