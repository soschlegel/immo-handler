import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ZugangFormular } from "@/components/einstellungen/zugang-formular";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { SICHT_TEXT } from "@/lib/zugang";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten, istRolle, ROLLEN_BEZEICHNUNG } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { listeWohnobjekte } from "@/server/dienste/wohnobjekte";
import { holeZugang } from "@/server/dienste/zugang";

export const metadata: Metadata = { title: "Zugriff · Einstellungen" };

/** Zugriff einer Person (Paket „zugang“, nur ADMIN): alles oder eingeschränkt, Eigentümer, Freigaben. */
export default async function ZugriffSeite({ params }: PageProps<"/einstellungen/zugang/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  if (!darfVerwalten(akteur)) notFound();
  const z = await oder404(holeZugang(akteur, id));
  const [eigentuemer, objekte] = await Promise.all([listeEigentuemer(akteur), listeWohnobjekte(akteur, "alle")]);
  const gewaehlt = new Set(z.eigentuemer.map((e) => e.id));
  const freigaben = new Map(z.freigaben.map((f) => [f.wohnobjektId, f.recht]));
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Zugang", href: "/einstellungen/zugang" }, { text: z.email }]} />}
        titel={z.email}
        beschreibung={`${istRolle(z.rolle) ? ROLLEN_BEZEICHNUNG[z.rolle] : z.rolle} · ${z.zusammenfassung}`}
      />
      {/* Paket „einstieg2“: fehlt die Zuordnung, sagt die Seite, was fehlt und was die Person sonst sieht */}
      {z.eingeschraenkt && z.eigentuemer.length === 0 && z.freigaben.length === 0 && (
        <div className="mb-6 rounded-xl border border-warnung/30 bg-warnung-weich px-4 py-3 text-sm" data-zugriff-ohne-zuordnung>
          <p className="font-medium">Diese Person sieht derzeit nichts und kann kein Wohnobjekt anlegen.</p>
          <p className="mt-1">
            Wählen Sie unten einen Eigentümer, für den sie handelt (dann gehören ihre neuen Wohnobjekte ihm), oder geben Sie
            einzelne Wohnobjekte frei. Bis dahin zeigt ihr die App auf jeder Seite, dass ein Administrator das hier einrichten
            muss.
            {eigentuemer.length === 0 && (
              <>
                {" "}
                Es gibt noch keinen Eigentümer –{" "}
                <Link href="/eigentuemer" className="font-medium text-akzent underline-offset-4 hover:underline">
                  Eigentümer anlegen
                </Link>
                .
              </>
            )}
          </p>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Karte>
          <KarteKopf titel="Zugriff" beschreibung="Änderungen gelten ab der nächsten Anfrage der Person, auch für ihre API-Keys." />
          <KarteInhalt>
            <ZugangFormular
              id={z.id}
              version={z.version}
              istAdmin={z.rolle === "ADMIN"}
              eingeschraenkt={z.eingeschraenkt}
              eigentuemer={eigentuemer.map((e) => ({ id: e.id, name: e.name, gewaehlt: gewaehlt.has(e.id) }))}
              objekte={objekte.map((o) => ({ id: o.id, name: o.name, freigabe: freigaben.get(o.id) ?? null }))}
            />
          </KarteInhalt>
        </Karte>
        <Karte>
          <KarteKopf titel="Sieht" beschreibung={z.eingeschraenkt ? z.zusammenfassung : "alle Objekte"} />
          {z.eingeschraenkt && (
            <ul className="divide-y divide-rand">
              {z.objekte.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span className="min-w-0 truncate">{o.name}</span>
                  <Abzeichen ton={o.art === "eigen" ? "akzent" : "neutral"}>{SICHT_TEXT[o.art]}</Abzeichen>
                </li>
              ))}
              {z.objekte.length === 0 && <li className="px-5 py-3 text-sm text-gedaempft">Noch nichts – bitte Eigentümer oder Freigaben wählen.</li>}
            </ul>
          )}
        </Karte>
      </div>
    </>
  );
}
