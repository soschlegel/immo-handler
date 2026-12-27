import { SICHTBAR_HAUPTLISTE } from "@/lib/kurzliste";
import { KurzListe } from "@/components/ui/kurz-liste";
import { Building2 } from "lucide-react";
import type { Metadata } from "next";
import { eigentuemerFelder, eigentuemerWerte } from "@/components/eigentuemer/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { ZugaengeKarte } from "@/components/einstellungen/zugriff-karten";
import { VersandwegeKarte } from "@/components/eigentuemer/versandwege-karte";
import { UnterschriftKarte } from "@/components/unterschrift/unterschrift-karte";
import { formatiereAnteil } from "@/lib/eigentum";
import { formatiereIban } from "@/lib/iban";
import { personenartAnzeige } from "@/lib/schreiben/form";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { holeEigentuemer, holeEigentuemerSteuerId, zugaengeZumEigentuemer } from "@/server/dienste/eigentuemer";
import { aendereEigentuemerAktion, loescheEigentuemerAktion } from "../aktionen";

export const metadata: Metadata = { title: "Eigentümer" };

export default async function EigentuemerDetailSeite({ params }: PageProps<"/eigentuemer/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const e = await oder404(holeEigentuemer(akteur, id));
  const admin = darfVerwalten(akteur);
  // Steuer-ID nur für ADMIN in der Web-Sitzung; ein nicht mehr lesbarer Wert erscheint als Hinweis.
  const [steuerId, zugaenge] = await Promise.all([
    admin && e.steuerIdHinterlegt ? holeEigentuemerSteuerId(akteur, id).catch(() => "nicht lesbar – bitte neu eingeben") : null,
    admin ? zugaengeZumEigentuemer(akteur, id) : 0,
  ]);
  const leer = e.objekte.length === 0 && e.einheiten.length === 0;

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Eigentümer", href: "/eigentuemer" }, { text: e.name }]} />}
        titel={e.name}
        beschreibung={e.anschrift.replace(/\s*\n\s*/g, ", ")}
        aktionen={
          admin && (
            <>
              <FormularDialog
                adresse={formularName("eigentuemer", e.id)}
                knopf="Bearbeiten"
                icon="stift"
                titel="Eigentümer bearbeiten"
                aktion={aendereEigentuemerAktion}
                felder={eigentuemerFelder(e.steuerIdHinterlegt, e.name)}
                werte={eigentuemerWerte(e)}
                versteckt={{ id: e.id, baseVersion: String(e.version) }}
              />
              <LoeschenDialog
                aktion={loescheEigentuemerAktion}
                id={e.id}
                was="Eigentümer"
                text={`Löschen geht nur, wenn er an keinem Objekt und keiner Einheit mehr eingetragen ist. Seine Versandwege und sein Unterschriftsbild werden mitgelöscht.${
                  zugaenge > 0
                    ? ` ${zugaenge === 1 ? "Eine Person verliert" : `${zugaenge} Personen verlieren`} dabei die Verknüpfung ihres Zugangs mit diesem Eigentümer (ihr Bereich umfasst seine Orte dann nicht mehr).`
                    : ""
                }`}
              />
            </>
          )
        }
      />
      <div className="detail">
        <Karte className="self-start">
          <KarteKopf titel="Angaben" />
          <KarteInhalt>
            <Datenliste
              eintraege={[
                { titel: "Anschrift", wert: e.anschrift, breit: true },
                { titel: "Vertreten durch", wert: e.vertretenDurch, breit: true },
                ...(e.nurName ? [] : [{ titel: "Person oder Gesellschaft", wert: personenartAnzeige(e), breit: true }]),
                { titel: "E-Mail", wert: e.email && <Verweis href={`mailto:${e.email}`}>{e.email}</Verweis> },
                { titel: "Telefon", wert: e.telefon },
                { titel: "IBAN", wert: e.iban && <span className="font-mono text-xs">{formatiereIban(e.iban)}</span>, breit: true },
                { titel: "Kontoinhaber", wert: e.kontoinhaber },
                { titel: "Bank", wert: e.bank },
                ...(admin ? [{ titel: "Steuer-ID bzw. Steuernummer", wert: steuerId, breit: true }] : []),
                { titel: "Notiz", wert: e.notiz, aufklappbar: true },
              ]}
            />
          </KarteInhalt>
        </Karte>
        <Karte className="self-start">
          <KarteKopf titel="Objekte und Einheiten" beschreibung="Anteile ändern am Wohnobjekt bzw. an der Einheit." />
          {leer ? (
            <KarteInhalt>
              <LeererZustand icon={Building2} titel="Noch keinem Ort zugeordnet" className="py-8" />
            </KarteInhalt>
          ) : (
            <KurzListe grenze={SICHTBAR_HAUPTLISTE}>
              {e.objekte.map((o) => (
                <li key={o.wohnobjekt.id}>
                  <ZeilenLink art="zeile" href={`/wohnobjekte/${o.wohnobjekt.id}`}>
                    <span className="min-w-0">
                      <span className="block font-medium">{o.wohnobjekt.name}</span>
                      <span className="block truncate text-gedaempft">
                        Wohnobjekt · {o.wohnobjekt.strasse}, {o.wohnobjekt.plz} {o.wohnobjekt.ort}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">{formatiereAnteil(o.basispunkte)}</span>
                  </ZeilenLink>
                </li>
              ))}
              {e.einheiten.map((x) => (
                <li key={x.wohnung.id}>
                  <ZeilenLink art="zeile" href={`/wohnungen/${x.wohnung.id}`}>
                    <span className="min-w-0">
                      <span className="block font-medium">{x.wohnung.bezeichnung}</span>
                      <span className="block truncate text-gedaempft">Einheit · {x.wohnung.wohnobjekt.name}</span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">{formatiereAnteil(x.basispunkte)}</span>
                  </ZeilenLink>
                </li>
              ))}
            </KurzListe>
          )}
        </Karte>
        <UnterschriftKarte akteur={akteur} eigentuemerId={e.id} />
        <VersandwegeKarte akteur={akteur} eigentuemerId={e.id} />
        <ZugaengeKarte akteur={akteur} eigentuemerId={e.id} />
      </div>
    </>
  );
}
