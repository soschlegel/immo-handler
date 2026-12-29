// Zwei Kontakte zusammenführen (Paket „kleinkram“): anderen Kontakt wählen, Vorschau, ein Klick. Regeln und Rechte im Dienst
// (kontakt-zusammenfuehren.ts); die Vorschau rechnet dasselbe wie das Speichern.

import { ArrowLeftRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ZusammenfuehrenKnopf } from "@/components/kontakte/zusammenfuehren-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Auswahl } from "@/components/ui/auswahl";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { parameter, type Suchparameter } from "@/lib/listen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { ZugriffsFehler } from "@/server/access/fehler";
import { oder404 } from "@/server/aktion";
import { holeKontaktZusammenfuehrung, kontakteZumZusammenfuehren, type KontaktZusammenfuehrung } from "@/server/dienste/kontakt-zusammenfuehren";
import { holeKontakt, kontaktRechte } from "@/server/dienste/kontakte";

export const metadata: Metadata = { title: "Kontakte zusammenführen" };

const menge = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`;

function Felder({ v }: { v: KontaktZusammenfuehrung }) {
  return (
    <ul className="divide-y divide-rand text-sm" aria-label="Angaben danach">
      {v.felder
        .filter((f) => f.danach !== null || f.entfaellt !== null)
        .map((f) => (
          <li key={f.feld} className="grid gap-x-4 gap-y-1 px-5 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]" data-feld={f.feld}>
            <span className="text-xs font-medium text-gedaempft sm:pt-0.5">{f.titel}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                <span className="lesebreite min-w-0 break-words whitespace-pre-line">{f.danach ?? "–"}</span>
                {f.uebernommen && <Abzeichen ton="erfolg">übernommen</Abzeichen>}
              </div>
              {f.entfaellt !== null && (
                <p className="lesebreite mt-1 break-words whitespace-pre-line text-warnung">
                  Entfällt: <span className="line-through">{f.entfaellt}</span>
                </p>
              )}
            </div>
          </li>
        ))}
    </ul>
  );
}

function Umgehaengt({ v }: { v: KontaktZusammenfuehrung }) {
  const u = v.umgehaengt;
  const zeilen = [
    u.schaeden > 0 && menge(u.schaeden, "Schaden", "Schäden"),
    u.aufgaben > 0 && menge(u.aufgaben, "Aufgabe", "Aufgaben"),
    u.emails > 0 && menge(u.emails, "E-Mail", "E-Mails"),
    u.weitere && "weitere Vorgänge außerhalb Ihrer Objekte",
  ].filter((x): x is string => Boolean(x));
  const leer = zeilen.length + u.objekte.length + u.doppelt.length === 0 && !v.wirdAllgemein;
  return (
    <ul className="list-disc space-y-1.5 pl-5 text-sm" aria-label="Wird umgehängt">
      {leer && <li>Nichts: An diesem Kontakt hängen keine Vorgänge.</li>}
      {zeilen.map((z) => (
        <li key={z}>{z}</li>
      ))}
      {u.objekte.map((o) => (
        <li key={o.id}>
          Zuordnung zu {o.name}
          {o.fuerMieter && " (für die Mieter dort sichtbar)"}
        </li>
      ))}
      {u.doppelt.map((o) => (
        <li key={o.id}>An {o.name} stehen beide; es bleibt eine Zuordnung mit der Freigabe des bleibenden Kontakts.</li>
      ))}
      {v.wirdAllgemein && <li>Der Kontakt ist danach für alle Objekte wählbar.</li>}
    </ul>
  );
}

export default async function KontakteZusammenfuehrenSeite({ params, searchParams }: PageProps<"/kontakte/[id]/zusammenfuehren">) {
  const { id } = await params;
  const mit = parameter((await searchParams) as Suchparameter, "mit");
  const akteur = await akteurFuerSeite();
  const [k, rechte] = await oder404(Promise.all([holeKontakt(akteur, id), kontaktRechte(akteur, id)]));
  if (!rechte.aendern) redirect(`/kontakte/${id}`);
  const [auswahl, vorschau] = await Promise.all([
    kontakteZumZusammenfuehren(akteur, id),
    // Ein unpassender Kontakt in der Adresse ist eine Meldung, kein Fehler der Seite
    mit ? holeKontaktZusammenfuehrung(akteur, id, mit).catch((e: unknown) => (e instanceof ZugriffsFehler ? e.message : Promise.reject(e))) : null,
  ]);
  const v = typeof vorschau === "string" ? null : vorschau;
  const name = kontaktAnzeigeName(k);
  // Tauschen löscht diesen Kontakt; das Recht dazu ist nicht dasselbe wie das zum Ändern.
  const tauschbar = v !== null && rechte.loeschen;
  const emailEntfaellt = v?.felder.some((f) => f.feld === "email" && f.entfaellt !== null);
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Adressbuch", href: "/kontakte" }, { text: name, href: `/kontakte/${id}` }, { text: "Zusammenführen" }]} />}
        titel="Kontakte zusammenführen"
        beschreibung={`„${name}“ bleibt. Der andere Kontakt geht darin auf: Leere Angaben werden aus ihm gefüllt, seine Vorgänge umgehängt, danach wird er gelöscht.`}
      />
      <div className="flex flex-col gap-6">
        <Karte>
          <KarteKopf titel="Anderer Kontakt" />
          <KarteInhalt>
            {auswahl.length === 0 ? (
              <p className="text-sm text-gedaempft">Es gibt keinen anderen Kontakt, den Sie mit diesem zusammenführen können.</p>
            ) : (
              <form method="get" className="flex flex-wrap items-end gap-3">
                <label className="flex min-w-0 grow flex-col gap-1.5 text-sm font-medium sm:max-w-xl">
                  Geht in „{name}“ auf
                  <Auswahl key={mit} name="mit" required leer="Bitte wählen" optionen={auswahl.map((a) => ({ wert: a.id, text: a.text }))} defaultValue={mit} />
                </label>
                <button type="submit" className={buttonKlassen(v ? "sekundaer" : "primaer")}>
                  Vorschau
                </button>
              </form>
            )}
          </KarteInhalt>
        </Karte>
        {typeof vorschau === "string" && <Meldung>{vorschau}</Meldung>}
        {v && (
          <>
            <Karte data-testid="zusammenfuehren-vorschau">
              <KarteKopf
                titel={`Es bleibt: ${v.bleibt.name}`}
                beschreibung={`Gelöscht wird: ${v.weg.name}`}
                aktionen={
                  tauschbar && (
                    <Link href={`/kontakte/${v.weg.id}/zusammenfuehren?mit=${v.bleibt.id}`} className={buttonKlassen("geist", "klein")}>
                      <ArrowLeftRight aria-hidden />
                      Tauschen
                    </Link>
                  )
                }
              />
              <Felder v={v} />
            </Karte>
            <Karte>
              <KarteKopf titel="Wird umgehängt" />
              <KarteInhalt className="flex flex-col gap-4">
                <Umgehaengt v={v} />
                {emailEntfaellt && <Meldung ton="hinweis">Post der wegfallenden E-Mail-Adresse ordnet die App danach nicht mehr diesem Kontakt zu.</Meldung>}
                {v.fuerMieterSichtbar && <Meldung ton="hinweis">Mieter sehen an den umgehängten Objekten danach die Angaben des bleibenden Kontakts (ohne Notiz).</Meldung>}
                <Meldung ton="hinweis">Das lässt sich nicht rückgängig machen.</Meldung>
                <ZusammenfuehrenKnopf id={v.bleibt.id} version={v.bleibt.version} andereId={v.weg.id} andereVersion={v.weg.version} />
              </KarteInhalt>
            </Karte>
          </>
        )}
      </div>
    </>
  );
}
