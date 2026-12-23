import type { Metadata } from "next";
import { RechtsSeite } from "@/components/rechtliches/rechts-seite";
import { Meldung } from "@/components/ui/meldung";
import { impressum } from "@/lib/rechtliches/impressum";
import { ladeRechtlichenKontext } from "@/server/rechtliches";

// Öffentlich (src/lib/kopfzeilen.ts, brauchtAnmeldung). Private Installation: nicht in Suchmaschinen.
export const metadata: Metadata = { title: "Impressum", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ImpressumSeite() {
  const i = impressum(await ladeRechtlichenKontext());
  return (
    <RechtsSeite titel="Impressum" pfad="/impressum">
      {i.betreiber === null ? (
        <Meldung ton="hinweis">
          {i.hinweis} Bei Fragen wenden Sie sich bitte an die Person, die Sie eingeladen hat – als Mieter an Ihre
          Vermieterin oder Ihren Vermieter.
        </Meldung>
      ) : (
        <section className="flex flex-col gap-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
          <div>
            <h2 className="mb-1 text-base font-semibold tracking-tight">Betreiber dieser Installation</h2>
            <p className="font-medium">{i.betreiber.name}</p>
            {i.anschrift.map((z) => (
              <p key={z}>{z}</p>
            ))}
            {i.betreiber.vertretenDurch && <p className="mt-2">Vertreten durch: {i.betreiber.vertretenDurch}</p>}
          </div>
          <div>
            <h2 className="mb-1 text-base font-semibold tracking-tight">Kontakt</h2>
            {i.betreiber.email && (
              <p>
                E-Mail:{" "}
                <a href={`mailto:${i.betreiber.email}`} className="text-akzent underline-offset-4 hover:underline">
                  {i.betreiber.email}
                </a>
              </p>
            )}
            {i.betreiber.telefon && <p>Telefon: {i.betreiber.telefon}</p>}
            {i.hinweis && <Meldung ton="hinweis" className="mt-2">{i.hinweis}</Meldung>}
          </div>
          <p className="text-gedaempft">
            Diese Installation ist ein privat betriebenes, nicht öffentliches Werkzeug zur Verwaltung von Einheiten (Wohnungen,
            Häuser, Stellplätze) und Mietverhältnissen. Anmelden kann sich nur, wer eingeladen wurde.
          </p>
        </section>
      )}
    </RechtsSeite>
  );
}
