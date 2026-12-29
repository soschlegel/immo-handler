import { Merge } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { kontaktFelder, kontaktWerte } from "@/components/kontakte/felder";
import { ObjekteKarte } from "@/components/kontakte/objekte-karte";
import { VerlaufKarten } from "@/components/kontakte/verlauf-karten";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { formularName } from "@/lib/formular/adresse";
import { KONTAKT_ROLLE_BEZEICHNUNG, kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { gewerkeText, hatGewerke } from "@/lib/kontakte/gewerk";
import { telefonHref } from "@/lib/kontakte/telefon";
import { parameter, type Suchparameter } from "@/lib/listen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { kontaktObjektAuswahl } from "@/server/dienste/kontakt-objekte";
import { holeKontaktVerlauf, VERLAUF_ARTEN } from "@/server/dienste/kontakt-verlauf";
import { holeKontakt, kontaktRechte } from "@/server/dienste/kontakte";
import { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { aendereKontaktAktion, loescheKontaktUndZurueckAktion } from "../aktionen";

export const metadata: Metadata = { title: "Kontakt" };

export default async function KontaktSeite({ params, searchParams }: PageProps<"/kontakte/[id]">) {
  const { id } = await params;
  const sp = (await searchParams) as Suchparameter;
  const akteur = await akteurFuerSeite();
  const alle = VERLAUF_ARTEN.find((a) => a === parameter(sp, "liste")) ?? null;
  const [k, rechte] = await oder404(Promise.all([holeKontakt(akteur, id), kontaktRechte(akteur, id)]));
  const [verlauf, mv, auswahl] = await Promise.all([
    holeKontaktVerlauf(akteur, id, alle ? { alle, seite: Number(parameter(sp, "seite")) || 1 } : {}),
    k.mietverhaeltnisId ? holeMietverhaeltnis(akteur, k.mietverhaeltnisId) : null,
    rechte.aendern && !k.mietverhaeltnisId ? kontaktObjektAuswahl(akteur) : null,
  ]);
  const name = kontaktAnzeigeName(k);
  const felder = kontaktFelder(mv ? "mietverhaeltnis" : "wohnobjekt", { mitFreigabe: false });

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Adressbuch", href: "/kontakte" }, { text: name }]} />}
        titel={
          <span className="inline-flex flex-wrap items-center gap-2">
            {name}
            <Abzeichen ton="neutral">{KONTAKT_ROLLE_BEZEICHNUNG[k.rolle]}</Abzeichen>
            {k.allgemein && <Abzeichen ton="akzent">allgemein</Abzeichen>}
            {k.bevorzugt && <Abzeichen ton="erfolg">bevorzugt</Abzeichen>}
          </span>
        }
        beschreibung={[k.name ? k.firma : null, k.bezeichnung].filter(Boolean).join(" · ") || undefined}
        aktionen={
          <>
            {rechte.aendern && (
              <FormularDialog
                adresse={formularName("kontakt", k.id)}
                knopf="Bearbeiten"
                icon="stift"
                titel="Kontakt bearbeiten"
                aktion={aendereKontaktAktion}
                felder={felder}
                werte={kontaktWerte(k)}
                versteckt={{ id: k.id, baseVersion: String(k.version) }}
              />
            )}
            {rechte.aendern && akteur.art === "sitzung" && (
              <Link href={`/kontakte/${k.id}/zusammenfuehren`} className={buttonKlassen("sekundaer", "klein")}>
                <Merge aria-hidden />
                Mit anderem Kontakt zusammenführen
              </Link>
            )}
            {rechte.loeschen && (
              <LoeschenDialog
                aktion={loescheKontaktUndZurueckAktion}
                id={k.id}
                was="Kontakt"
                text={`${name} (${KONTAKT_ROLLE_BEZEICHNUNG[k.rolle]}) wird gelöscht${k.objekte.length > 1 ? `, auch an den ${k.objekte.length} Objekten, für die er gilt` : ""}. Schäden, Aufgaben und E-Mails bleiben, verlieren aber den Verweis. Das lässt sich nicht rückgängig machen.`}
              />
            )}
          </>
        }
      />
      <div className="detail">
        <div className="flex min-w-0 flex-col gap-6">
          <Karte className="self-stretch">
            <KarteKopf titel="Stammdaten" />
            <KarteInhalt>
              <Datenliste
                eintraege={[
                  { titel: "Telefon", wert: k.telefon && <Verweis href={telefonHref(k.telefon)}>{k.telefon}</Verweis> },
                  { titel: "Mobil", wert: k.mobil && <Verweis href={telefonHref(k.mobil)}>{k.mobil}</Verweis> },
                  { titel: "E-Mail", wert: k.email && <Verweis href={`mailto:${k.email}`} className="break-all">{k.email}</Verweis>, breit: true },
                  ...(hatGewerke(k.rolle) ? [{ titel: "Gewerke", wert: gewerkeText(k.gewerke), breit: true }] : []),
                  { titel: "Anschrift", wert: k.anschrift, breit: true },
                  { titel: "Notiz", wert: k.notiz, aufklappbar: true },
                ]}
              />
              {rechte.grund && <p className="mt-4 border-t border-rand pt-3 text-xs text-gedaempft">{rechte.grund}</p>}
            </KarteInhalt>
          </Karte>
          {mv ? (
            <Karte>
              <KarteKopf titel="Gehört zu" beschreibung="Fest an diesem Mietverhältnis." />
              <ZeilenLink art="zeile" href={`/mietverhaeltnisse/${mv.id}`}>
                <span className="min-w-0">
                <span className="block font-medium break-words">{mv.mieter.map((m) => m.name).join(", ") || "Mietverhältnis"}</span>
                <span className="block break-words text-gedaempft">
                  {mv.wohnung.wohnobjekt.name} · {mv.wohnung.bezeichnung}
                </span>
                </span>
              </ZeilenLink>
            </Karte>
          ) : (
            <ObjekteKarte k={k} name={name} auswahl={auswahl} admin={darfVerwalten(akteur)} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <VerlaufKarten kontaktId={k.id} v={verlauf} alle={alle} />
        </div>
      </div>
    </>
  );
}
