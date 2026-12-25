import { FileText } from "lucide-react";
import type { Metadata } from "next";
import { NachweiseFormular } from "@/components/interessenten/nachweise-formular";
import { FreigabeHalten, PinFormular } from "@/components/interessenten/pin-formular";
import { AnmietungFormular, BesichtigungFormular, EntscheidungFormular } from "@/components/interessenten/oeffentliches-formular";
import { ThemaUmschalter } from "@/components/rahmen/thema-umschalter";
import { RechtlicheLinks } from "@/components/rechtliches/rechtliche-links";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { formatiereZeitpunkt } from "@/lib/datum";
import { MAX_UNTERLAGEN, PHASE_TEXT } from "@/lib/interessenten/arten";
import { datenschutzHinweis, einleitung, KEINE_WEITEREN, NICHT_SCHICKEN, PFLICHT_HINWEIS } from "@/lib/interessenten/fragen";
import { ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { absender } from "@/server/anmeldung/cookie";
import { LINK_UNGUELTIG, LinkGesperrtFehler, oeffneLink, PinNoetigFehler, type LinkAnsicht } from "@/server/dienste/interessentenportal";
import { leseFreigabe } from "@/server/interessenten/pin-cookie";
import { entferneNachweisAktion, ladeNachweisHochAktion, pruefePinAktion, speichereAngabenAktion, verlaengereFreigabeAktion } from "./aktionen";

// Öffentliches Formular für Interessenten (Paket „interessenten“): ohne Sitzung, bei Links ohne PIN auch ohne Cookies. Mit
// PIN fragt die Seite zuerst nur nach ihr und zeigt sonst nichts. Der Titel ist immer derselbe, nennt also weder Wohnung noch Vermieter; kein Referrer, weil die Adresse das Token enthält (weitere Kopfzeilen: src/lib/kopfzeilen.ts).
export const metadata: Metadata = { title: { absolute: "Angaben zur Mietanfrage" }, description: null, referrer: "no-referrer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

async function lade(token: string): Promise<{ l: LinkAnsicht | "pin" | null; meldung: string }> {
  try {
    return { l: await oeffneLink(token, await absender(), await leseFreigabe()), meldung: `${LINK_UNGUELTIG} Bitte wenden Sie sich an den Vermieter, wenn Sie noch etwas angeben möchten.` };
  } catch (fehler) {
    if (fehler instanceof PinNoetigFehler) return { l: "pin", meldung: "" };
    if (fehler instanceof LinkGesperrtFehler) return { l: null, meldung: fehler.message };
    // Die Grenze je Absender greift vor der Prüfung des Links und sagt deshalb nichts über ihn.
    if (fehler instanceof ZuVieleAnfragenFehler) return { l: null, meldung: fehler.message };
    throw fehler;
  }
}

function Formular({ l, token }: { l: LinkAnsicht; token: string }) {
  const speichern = speichereAngabenAktion.bind(null, token);
  if (l.phase === "BESICHTIGUNG") return <BesichtigungFormular aktion={speichern} offen={l.offen} werte={l.angaben?.phase === "BESICHTIGUNG" ? l.angaben.daten : null} />;
  if (l.phase === "ANMIETUNG") return <AnmietungFormular aktion={speichern} fragen={l.fragen} werte={l.angaben?.phase === "ANMIETUNG" ? l.angaben.daten : null} />;
  return <EntscheidungFormular aktion={speichern} werte={l.angaben?.phase === "ENTSCHEIDUNG" ? l.angaben.daten : null} />;
}

export default async function AngabenSeite({ params }: PageProps<"/angaben/[token]">) {
  const { token } = await params;
  const { l, meldung } = await lade(token);
  if (!l || l === "pin") {
    return (
      <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
        <div className="absolute top-4 right-4">
          <ThemaUmschalter />
        </div>
        <div className="w-full max-w-md">
          <Karte className="p-6">
            {l === "pin" ? (
              <>
                <h1 className="text-xl font-semibold tracking-tight">Bitte PIN eingeben</h1>
                <p className="mt-1 mb-5 text-sm text-gedaempft">Dieser Link ist mit einer PIN geschützt. Sie haben sie getrennt vom Link bekommen.</p>
                <PinFormular aktion={pruefePinAktion.bind(null, token)} />
              </>
            ) : (
              <Meldung ton="hinweis">{meldung}</Meldung>
            )}
          </Karte>
          <RechtlicheLinks className="mt-6 justify-center" />
        </div>
      </main>
    );
  }
  const namen = l.verantwortliche.map((v) => v.name).join(", ");
  const teile = (
    <>
      {l.unterlagenArten.length > 0 && (
        <Karte className="p-4 sm:p-6">
          <h2 className="mb-1 text-base font-semibold tracking-tight">Nachweise</h2>
          <p className="lesebreite mb-4 text-sm text-gedaempft">Je Datei ein PDF oder Foto bis 10 MB, zusammen höchstens {MAX_UNTERLAGEN}. Bei mehreren künftigen Mietern dürfen es mehrere je Art sein.</p>
          <NachweiseFormular
            arten={l.unterlagenArten}
            vorhanden={l.unterlagen.map((u) => ({ id: u.id, art: u.art, typ: u.mimeTyp === "application/pdf" ? "PDF" : "Foto", am: formatiereZeitpunkt(u.erstelltAm) }))}
            max={MAX_UNTERLAGEN}
            hochladen={ladeNachweisHochAktion.bind(null, token)}
            entfernen={entferneNachweisAktion.bind(null, token)}
          />
        </Karte>
      )}
      <Karte className="@container p-4 sm:p-6">
        <Formular l={l} token={token} />
      </Karte>
    </>
  );
  return (
    <main className="relative mx-auto min-h-screen w-full max-w-6xl px-4 pt-16 pb-12 sm:px-6 lg:pt-12">
      <div className="absolute top-4 right-4">
        <ThemaUmschalter />
      </div>
      <div className="mb-6 flex items-start gap-3 lg:pr-14">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-akzent text-akzent-text shadow-karte">
          <FileText className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">{PHASE_TEXT[l.phase].titel}</h1>
          <p className="text-sm break-words text-gedaempft">{namen}</p>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <Karte className="p-4 sm:p-6">
            <ul className="mb-3 text-sm font-medium">
              {l.einheit.map((z) => (
                <li key={z} className="break-words">
                  {z}
                </li>
              ))}
            </ul>
            <div className="lesebreite flex flex-col gap-2 text-sm text-gedaempft">
              <p>{einleitung(l.phase, l.offen)}</p>
              <p>{PFLICHT_HINWEIS}</p>
              <p>{l.phase === "ENTSCHEIDUNG" ? NICHT_SCHICKEN : KEINE_WEITEREN}</p>
              <p>
                {l.offen ? "Dieser Link gilt" : "Bis zum Ablauf können Sie diesen Link erneut öffnen und Ihre Angaben ändern. Er gilt"} bis {formatiereZeitpunkt(l.gueltigBis)} Uhr.{" "}
                <a href="#datenschutz" className="text-akzent underline underline-offset-4">
                  Was mit Ihren Angaben geschieht
                </a>
              </p>
              {l.angabenAm && <p className="font-medium text-text">Zuletzt gespeichert am {formatiereZeitpunkt(l.angabenAm)} Uhr.</p>}
            </div>
          </Karte>
          {l.mitPin ? <FreigabeHalten verlaengern={verlaengereFreigabeAktion.bind(null, token)}>{teile}</FreigabeHalten> : teile}
        </div>
        <aside id="datenschutz" aria-labelledby="datenschutz-titel" className="min-w-0 scroll-mt-4">
          <Karte className="p-4 sm:p-5">
            <h2 id="datenschutz-titel" className="text-base font-semibold tracking-tight">
              Was mit Ihren Angaben geschieht
            </h2>
            <p className="mt-0.5 text-xs text-gedaempft">Information nach Art. 13 DSGVO</p>
            <dl className="mt-4 flex flex-col gap-3 text-sm">
              {datenschutzHinweis(l.phase, l.verantwortliche, l.mitPin).map((h) => (
                <div key={h.titel}>
                  <dt className="font-medium">{h.titel}</dt>
                  <dd className="lesebreite mt-0.5 break-words text-gedaempft">{h.text}</dd>
                </div>
              ))}
            </dl>
          </Karte>
        </aside>
      </div>
      <RechtlicheLinks className="mt-8 justify-center" />
    </main>
  );
}
