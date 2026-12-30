import type { Metadata } from "next";
import { AufgabeDialog } from "@/components/aufgaben/aufgabe-dialog";
import { AufgabenAbzeichen } from "@/components/aufgaben/aufgaben-liste";
import { aufgabenOptionen, aufgabeWerte, ortHref, STATUS_TON } from "@/components/aufgaben/felder";
import { StatusAuswahl } from "@/components/aufgaben/status-auswahl";
import { ortText } from "@/components/finanzen/felder";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { postBleibtText } from "@/components/vorgang/felder";
import { VorgangsPost } from "@/components/vorgang/vorgangs-post";
import { PRIORITAET_BEZEICHNUNG, STATUS_BEZEICHNUNG } from "@/lib/aufgaben";
import { formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { aufgabenAuswahl, holeAufgabe } from "@/server/dienste/aufgaben";
import { finanzOrtFelder, finanzOrtVon } from "@/server/dienste/finanz-ort";
import { ladeVorgangsPost } from "@/server/dienste/vorgaenge";
import { aendereAufgabeAktion, loescheUndZurListeAktion } from "../aktionen";

export const metadata: Metadata = { title: "Aufgabe" };

/** Eine Aufgabe mit ihren Angaben und dem, was ihr zugeordnet ist (Paket „vorgang“). */
export default async function AufgabeSeite({ params }: PageProps<"/aufgaben/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const a = await oder404(holeAufgabe(akteur, id));
  const ort = finanzOrtVon(a);
  const rechte = await rechteAmOrt(akteur, finanzOrtFelder(ort));
  const [post, auswahl] = await Promise.all([ladeVorgangsPost(akteur, { art: "aufgabe", id }), rechte.schreiben ? aufgabenAuswahl(akteur, ort) : null]);
  const ortName = ortText(a);
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Aufgaben", href: "/aufgaben" }, { text: ortName, href: ortHref(a) }, { text: "Aufgabe" }]} />}
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 break-words">{a.titel}</span>
            <Abzeichen ton={STATUS_TON[a.status]}>{STATUS_BEZEICHNUNG[a.status]}</Abzeichen>
            <AufgabenAbzeichen a={a} heute={heuteBerechnen()} />
          </span>
        }
        beschreibung={ortName}
        aktionen={
          <>
            {auswahl && (
              <AufgabeDialog
                knopf="Bearbeiten"
                icon="stift"
                titel="Aufgabe bearbeiten"
                beschreibung={ortName}
                aktion={aendereAufgabeAktion}
                optionen={aufgabenOptionen(auswahl)}
                ortFest={`${ort.art}:${ort.id}`}
                werte={aufgabeWerte(a)}
                versteckt={{ id: a.id, baseVersion: String(a.version) }}
              />
            )}
            {rechte.unterangabeLoeschen && (
              <LoeschenDialog aktion={loescheUndZurListeAktion} id={a.id} was="Aufgabe" text={`„${a.titel}“ wird gelöscht. Das lässt sich nicht rückgängig machen.${postBleibtText(a._count)}`} />
            )}
          </>
        }
      />
      <div className="detail">
        <Karte className="self-start">
          <KarteKopf titel="Angaben" />
          <KarteInhalt className="flex flex-col gap-5">
            {a.beschreibung && <p className="lesebreite text-sm break-words whitespace-pre-line">{a.beschreibung}</p>}
            {rechte.schreiben && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-gedaempft">Status</span>
                <StatusAuswahl key={a.version} id={a.id} version={a.version} status={a.status} titel={a.titel} />
              </div>
            )}
            <Datenliste
              eintraege={[
                { titel: "Ort", wert: <Verweis href={ortHref(a)}>{ortName}</Verweis>, breit: true },
                { titel: "Fällig am", wert: formatiereDatum(a.faelligAm) },
                { titel: "Priorität", wert: PRIORITAET_BEZEICHNUNG[a.prioritaet] },
                { titel: "Kategorie", wert: a.kategorie },
                { titel: "Zuständig", wert: a.kontakt && kontaktAnzeigeName(a.kontakt) },
                ...(a.mietverhaeltnis ? [{ titel: "Mietverhältnis", wert: <Verweis href={`/mietverhaeltnisse/${a.mietverhaeltnis.id}`}>{a.mietverhaeltnis.mieter.map((m) => m.name).join(", ") || "ohne Mieter"}</Verweis>, breit: true }] : []),
                ...(a.erledigtAm ? [{ titel: "Erledigt am", wert: formatiereDatum(a.erledigtAm) }] : []),
              ]}
            />
          </KarteInhalt>
        </Karte>
        <div className="min-w-0">
          <VorgangsPost bezug={{ art: "aufgabe", id }} daten={post} />
        </div>
      </div>
    </>
  );
}
