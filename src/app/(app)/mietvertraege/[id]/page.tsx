import { FileSignature, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { MietvertragFormular } from "@/components/mietvertrag/mietvertrag-formular";
import { VertragsVorschau } from "@/components/mietvertrag/vorschau";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { datumZuEingabe, heute } from "@/lib/datum";
import { werteAus } from "@/lib/mietvertrag/angaben";
import { VORLAGE } from "@/lib/mietvertrag/vorlage";
import { setzeVertrag } from "@/lib/mietvertrag/zusammenbau";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { holeMietvertragsentwurf } from "@/server/dienste/mietvertraege";
import { kopiereMietvertragsentwurfAktion, verwerfeMietvertragsentwurfAktion } from "../aktionen";

export const metadata: Metadata = { title: "Mietvertrag" };

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });

function Kopieren({ id, primaer }: { id: string; primaer?: boolean }) {
  return (
    <FormularDialog
      knopf="Als neuen Entwurf kopieren"
      knopfVariante={primaer ? "primaer" : "sekundaer"}
      icon="plus"
      titel="Als neuen Entwurf kopieren?"
      aktion={kopiereMietvertragsentwurfAktion}
      felder={[]}
      versteckt={{ id }}
      absenden="Kopieren"
      vorspann={<p className="text-gedaempft">Der neue Entwurf übernimmt alle Angaben und nutzt die aktuelle Vorlage {VORLAGE.version}.</p>}
    />
  );
}

export default async function MietvertragSeite({ params }: PageProps<"/mietvertraege/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  if (!darfSchreiben(akteur)) {
    return (
      <>
        <Seitenkopf titel="Mietvertrag" />
        <LeererZustand icon={FileSignature} titel="Kein Zugriff" text="Mietverträge erstellen und ansehen können Bearbeiter und Administratoren." />
      </>
    );
  }
  const e = await oder404(holeMietvertragsentwurf(akteur, id));
  const mv = e.mietverhaeltnis;
  const erzeugt = e.status === "ERZEUGT";
  const mieter = mv.mieter.map((m) => m.name).join(", ");

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: mv.wohnung.wohnobjekt.name, href: `/wohnobjekte/${mv.wohnung.wohnobjekt.id}` },
              { text: mv.wohnung.bezeichnung, href: `/wohnungen/${mv.wohnung.id}?reiter=mietverhaeltnisse` },
              { text: "Mietverhältnis", href: `/mietverhaeltnisse/${mv.id}` },
              { text: "Mietvertrag" },
            ]}
          />
        }
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Mietvertrag
            <Abzeichen ton={erzeugt ? "erfolg" : "warnung"}>{erzeugt ? "erzeugt" : "Entwurf"}</Abzeichen>
          </span>
        }
        beschreibung={`${mieter} · ${mv.wohnung.bezeichnung}, ${mv.wohnung.wohnobjekt.name}`}
        aktionen={
          !erzeugt && (
            <>
              <Kopieren id={e.id} />
              <FormularDialog
                knopf="Verwerfen"
                knopfVariante="geist"
                icon="loeschen"
                titel="Entwurf verwerfen?"
                aktion={verwerfeMietvertragsentwurfAktion}
                felder={[]}
                versteckt={{ id: e.id }}
                absenden="Verwerfen"
                absendenVariante="gefahr"
                vorspann={<p className="text-gedaempft">Der Entwurf wird gelöscht. Das lässt sich nicht rückgängig machen.</p>}
              />
            </>
          )
        }
      />

      <Meldung ton="hinweis" className="mb-6">
        Muster der App (Vorlage {e.vorlageVersion}), nicht anwaltlich geprüft – keine Rechtsberatung. Bitte den Vertrag vor der
        Verwendung prüfen bzw. prüfen lassen; die Rechtslage kann sich ändern. Mehr in der{" "}
        <Link href="/hilfe" className="underline underline-offset-4">
          Hilfe
        </Link>
        .
      </Meldung>

      {!erzeugt && !e.vermieterVorhanden && (
        <Meldung className="mb-6">
          Dieser Einheit ist kein Eigentümer zugeordnet und es sind keine Angaben des Betreibers hinterlegt; bitte
          Vermieter und Bankverbindung unten eintragen.{" "}
          {darfVerwalten(akteur) ? (
            <Link href={`/wohnungen/${e.mietverhaeltnis.wohnung.id}`} className="underline underline-offset-4">
              Eigentümer an der Einheit zuordnen
            </Link>
          ) : (
            "Ein Administrator kann Eigentümer am Objekt oder an der Einheit zuordnen."
          )}
        </Meldung>
      )}

      {erzeugt ? (
        <div className="flex flex-col gap-6">
          <Karte>
            <KarteKopf
              titel="Vertrag erzeugt"
              beschreibung={`${e.erzeugtAm ? ZEIT.format(e.erzeugtAm) : ""} · Vorlage ${e.vorlageVersion}. Der Entwurf ist gesperrt; für Änderungen als neuen Entwurf kopieren.`}
            />
            <KarteInhalt className="flex flex-wrap gap-2">
              {e.dokument ? (
                <>
                  <a href={`/api/dokumente/${e.dokument.id}/datei`} target="_blank" rel="noopener" className={buttonKlassen("primaer", "klein")}>
                    <FileText aria-hidden />
                    PDF öffnen
                  </a>
                  <Link href={`/dokumente/${e.dokument.id}`} className={buttonKlassen("sekundaer", "klein")}>
                    Dokument ansehen
                  </Link>
                </>
              ) : (
                <p className="text-sm text-gedaempft">Das erzeugte Dokument wurde gelöscht.</p>
              )}
              <Kopieren id={e.id} />
            </KarteInhalt>
          </Karte>
          <Karte>
            <KarteKopf titel="Vertragstext" beschreibung="Zusammengesetzt aus den gespeicherten Angaben; maßgeblich ist das PDF." />
            <KarteInhalt>
              <VertragsVorschau vertrag={setzeVertrag(werteAus(e.angaben).werte)} />
            </KarteInhalt>
          </Karte>
        </div>
      ) : (
        <MietvertragFormular id={e.id} version={e.version} angaben={e.angaben} heute={datumZuEingabe(heute())} konten={e.konten} />
      )}
    </>
  );
}
