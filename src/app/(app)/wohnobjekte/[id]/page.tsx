import { FolderArchive } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { KandidatLeiste } from "@/components/kaufrechner/kandidat-leiste";
import { ObjektReiter } from "@/components/kaufrechner/objekt-reiter";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { StatusAbzeichen } from "@/components/ui/status-filter";
import { waehleObjektReiter, type ObjektBereich } from "@/lib/objekt-reiter";
import { istKandidat } from "@/lib/objekt-status";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { darfAmOrt, istEingeschraenkt, rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { abschreibungsVorschlaege } from "@/server/dienste/kaufkandidaten-uebernahme";
import { listeSzenarien } from "@/server/dienste/szenarien";
import { holeWohnobjekt, mitgeloeschtMitWohnobjekt } from "@/server/dienste/wohnobjekte";
import { loescheWohnobjektAktion } from "../aktionen";
import { AlterAnker } from "./alter-anker";
import type { ObjektAngaben } from "./objekt";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { UmlageKarte } from "@/components/mietvertrag/umlage-karte";
import { Allgemeinzaehler, Aufgaben, Dokumente, Einheiten, Emails, Fernablesung, Finanzen, HauskostenKarte, Schaeden, Vertraege } from "./reiter-bereiche";
import { ReiterUebersicht } from "./reiter-uebersicht";

export const metadata: Metadata = { title: "Wohnobjekt" };

/** Inhalt des offenen Reiters; nur er wird geladen (Paket „objektseite“). */
function Inhalt({ reiter, ...a }: ObjektAngaben & { reiter: ObjektBereich }) {
  switch (reiter) {
    case "uebersicht":
      return (
        <>
          <AlterAnker wohnobjektId={a.objekt.id} />
          <ReiterUebersicht {...a} />
        </>
      );
    case "einheiten":
      return (
        <div className="flex flex-col gap-8">
          <Einheiten {...a} />
          {a.eintraege && <Allgemeinzaehler {...a} />}
        </div>
      );
    case "dokumente":
      return <Dokumente {...a} />;
    case "geld":
      return (
        <div className="flex flex-col gap-8">
          <HauskostenKarte {...a} />
          <div className="raster-karte items-start empty:hidden">
            {/* Paket „bedingungen“: Vorgabe der Umlageschlüssel für neue Mietverträge */}
            {a.eintraege && sichtbarFuer(a.akteur)("mietvertraege") && <UmlageKarte akteur={a.akteur} wohnobjektId={a.objekt.id} schreiben={a.rechte.schreiben} />}
            <Fernablesung {...a} />
          </div>
          <Finanzen {...a} />
          <Vertraege {...a} />
        </div>
      );
    case "vorgaenge":
      return (
        <div className="spalten-liste">
          <Schaeden {...a} />
          <Aufgaben {...a} />
          <Emails {...a} />
        </div>
      );
  }
}

/** Kaufkandidat oder verworfen: alles auf der Übersicht, wie bisher. */
function KandidatInhalt(a: ObjektAngaben) {
  return (
    <>
      <ReiterUebersicht
        {...a}
        hauptteil={
          <div className="flex min-w-0 flex-col gap-6">
            <Einheiten {...a} />
            {a.eintraege && <Finanzen {...a} />}
          </div>
        }
      />
      {a.eintraege && (
        <div className="spalten-liste mt-6">
          <Schaeden {...a} />
          <Aufgaben {...a} />
          <Vertraege {...a} />
          <Allgemeinzaehler {...a} />
          <Dokumente {...a} />
          <Emails {...a} />
        </div>
      )}
    </>
  );
}

export default async function WohnobjektSeite({ params, searchParams }: PageProps<"/wohnobjekte/[id]">) {
  const { id } = await params;
  const suche = await searchParams;
  const akteur = await akteurFuerSeite();
  const objekt = await oder404(holeWohnobjekt(akteur, id));
  // Eingeschränkte Sicht (Paket „zugang“): Knöpfe nach dem Recht an diesem Objekt (Hülle und Freigabe „lesen“: keine).
  const [rechte, eintraege] = await Promise.all([rechteAmOrt(akteur, { wohnobjektId: objekt.id }), darfAmOrt(akteur, { wohnobjektId: objekt.id }, "lesen")]);
  // Paket „kaufrechner“: Kaufkandidat oder verworfen – Leiste mit Status und Übernahme in den Bestand.
  const kandidat = objekt.status !== "BESTAND";
  const wahl = waehleObjektReiter(suche.reiter, { gefaltet: kandidat, eintraege, formular: suche.formular });
  if (wahl.umleiten) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(suche)) if (typeof v === "string" && k !== "reiter") p.set(k, v);
    if (wahl.reiter !== "uebersicht") p.set("reiter", wahl.reiter);
    redirect(`/wohnobjekte/${objekt.id}${p.size > 0 ? `?${p.toString()}` : ""}${wahl.abschnitt ? `#${wahl.abschnitt}` : ""}`);
  }
  const [szenarien, mitgeloescht, afaVorschlaege] = await Promise.all([
    kandidat && eintraege ? listeSzenarien(akteur, { wohnobjektId: objekt.id }).then((x) => x.eintraege, () => []) : [],
    // Rückfrage beim Löschen nennt, was mitgeht (nur für Administratoren, die löschen dürfen).
    darfVerwalten(akteur) ? mitgeloeschtMitWohnobjekt(akteur, objekt.id) : null,
    // Paket „steuer“: Abschreibung als Vorschlag der Übernahme
    (kandidat ? abschreibungsVorschlaege(akteur, objekt.id).catch(() => ({})) : {}) as Promise<Awaited<ReturnType<typeof abschreibungsVorschlaege>>>,
  ]);
  const angaben: ObjektAngaben = { akteur, objekt, rechte, eintraege };

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Wohnobjekte", href: "/wohnobjekte" }, { text: objekt.name }]} />}
        titel={
          <span className="inline-flex flex-wrap items-center gap-2">
            {objekt.name} <StatusAbzeichen status={objekt.status} />
          </span>
        }
        beschreibung={`${objekt.strasse}, ${objekt.plz} ${objekt.ort}`}
        aktionen={
          <>
            <Link href={`/belege?wohnobjekt=${objekt.id}`} className={buttonKlassen("sekundaer", "normal")}>
              <FolderArchive aria-hidden />
              Jahresmappe
            </Link>
            {rechte.schreiben && (
              <FormularLink href={`/wohnobjekte/${objekt.id}/bearbeiten`} icon="stift">
                Bearbeiten
              </FormularLink>
            )}
            {mitgeloescht && <LoeschenDialog aktion={loescheWohnobjektAktion} id={objekt.id} was="Wohnobjekt" mitgeloescht={mitgeloescht} sperre />}
          </>
        }
      />

      <ObjektReiter akteur={akteur} wohnobjektId={objekt.id} aktiv={wahl.reiter} eintraege={eintraege} status={objekt.status} />
      {kandidat && (
        <KandidatLeiste
          objekt={{ id: objekt.id, version: objekt.version, status: objekt.status, anzeigeUrl: objekt.anzeigeUrl, angebotspreisCent: objekt.angebotspreisCent }}
          schreiben={rechte.schreiben}
          uebernehmen={akteur.art === "sitzung" && istKandidat(objekt.status) && (istEingeschraenkt(akteur) ? rechte.schreiben : darfVerwalten(akteur))}
          szenarien={szenarien.map((s) => ({ id: s.id, name: s.name, hauptszenario: s.hauptszenario, darlehen: s.eingaben.finanzierung.darlehen.map((d) => ({ name: d.name, betragCent: d.betragCent })), abschreibung: afaVorschlaege[s.id] ?? null }))}
        />
      )}
      {kandidat ? <KandidatInhalt {...angaben} /> : <Inhalt reiter={wahl.reiter} {...angaben} />}
    </>
  );
}
