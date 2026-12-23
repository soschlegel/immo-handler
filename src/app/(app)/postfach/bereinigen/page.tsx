import { Copy, ImageOff } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { groesseText } from "@/components/dokumente/felder";
import { BereinigungsAuswahl, type BereinigungsEintrag } from "@/components/emails/bereinigung-auswahl";
import { ZEITPUNKT } from "@/components/emails/anzeige";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { ORT_BEZEICHNUNG, type Ort } from "@/lib/dokument-ort";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { listeBereinigungsKandidaten } from "@/server/dienste/mail-bereinigung";
import { bereinigeAktion } from "./aktionen";

export const metadata: Metadata = { title: "Bereinigen · Postfach" };

function ortText(ort: Ort | null): string {
  // „an der Einheit“, „am Wohnobjekt“: Artikel nach dem Geschlecht der Bezeichnung
  const weiblich = ort?.art === "wohnung" || ort?.art === "abrechnung";
  return ort ? `${weiblich ? "an der" : "am"} ${ORT_BEZEICHNUNG[ort.art]}` : "nur an der E-Mail";
}

function umfang(anzeige: number, gesamt: number): string {
  return anzeige < gesamt ? `Die ersten ${anzeige} von ${gesamt}; nach dem Löschen erscheinen die weiteren.` : `${gesamt} ${gesamt === 1 ? "Kandidat" : "Kandidaten"}.`;
}

/** Bereinigung des Altbestands aus dem E-Mail-Abruf (nur ADMIN): Vorschau, Auswahl, Bestätigung. */
export default async function BereinigenSeite() {
  const akteur = await akteurFuerSeite();
  if (!darfVerwalten(akteur)) notFound();
  const { bilder, doppelte } = await listeBereinigungsKandidaten(akteur);

  const bildEintraege: BereinigungsEintrag[] = bilder.liste.map((b) => ({
    id: b.id,
    titel: b.dateiname,
    bild: true,
    zeilen: [`${groesseText(b.groesse)}${b.abmessungen ? ` · ${b.abmessungen.breite} × ${b.abmessungen.hoehe} px` : ""} · ${ortText(b.ort)}`, b.gruende.join(" · ")],
    link: b.email ? { text: `${ZEITPUNKT.format(b.email.datum)} · ${b.email.betreff || "(ohne Betreff)"}`, href: `/postfach/${b.email.id}` } : null,
  }));
  const doppelEintraege: BereinigungsEintrag[] = doppelte.liste.flatMap((g) =>
    g.duplikate.map((d) => ({
      id: d.id,
      titel: d.titel,
      bild: false,
      zeilen: [`${d.dateiname} · ${groesseText(d.groesse)} · ${ortText(g.ort)}`],
      link: d.email ? { text: `aus E-Mail: ${d.email.betreff || "(ohne Betreff)"}`, href: `/postfach/${d.email.id}` } : null,
      zusatz: `Bleibt: „${g.behalten.titel}“ (${g.behalten.dateiname})`,
    })),
  );

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Postfach", href: "/postfach" }, { text: "Bereinigen" }]} />}
        titel="Bereinigen"
        beschreibung="Altbestand aus dem E-Mail-Abruf aufräumen. Nichts geschieht automatisch: Sie wählen aus und bestätigen. Verwendete oder bearbeitete Dokumente (Beleg, Vertrag, Abrechnung, Freigabe, Exposé, KI, Notiz, umbenannt, umgehängt) erscheinen hier nie."
      />
      <div className="flex flex-col gap-6">
        <Karte>
          <KarteKopf
            titel="Eingebettete Bilder"
            beschreibung={`Signaturen, Logos und Symbole, die vor der Erkennung beim Abruf als Dokumente abgelegt wurden: kleine Bilder (bis 400 px) oder dasselbe Bild in mindestens drei E-Mails. ${bilder.gesamt ? umfang(bilder.liste.length, bilder.gesamt) : ""}`}
          />
          {bildEintraege.length === 0 ? (
            <LeererZustand icon={ImageOff} titel="Keine eingebetteten Bilder" text="Es gibt nichts zu bereinigen." className="py-8" />
          ) : (
            <BereinigungsAuswahl art="bilder" eintraege={bildEintraege} aktion={bereinigeAktion} was="Bilder" />
          )}
        </Karte>
        <Karte>
          <KarteKopf
            titel="Doppelte Dokumente"
            beschreibung={`Gleicher Inhalt am selben Ort. Es bleibt jeweils das verwendete bzw. bearbeitete, sonst das älteste Dokument; an der E-Mail des gelöschten steht danach ein Verweis darauf. ${doppelte.gesamt ? `${doppelte.gesamt} ${doppelte.gesamt === 1 ? "Gruppe" : "Gruppen"}.` : ""}`}
          />
          {doppelEintraege.length === 0 ? (
            <LeererZustand icon={Copy} titel="Keine doppelten Dokumente" text="Jeder Inhalt liegt an jedem Ort nur einmal." className="py-8" />
          ) : (
            <BereinigungsAuswahl art="doppelte" eintraege={doppelEintraege} aktion={bereinigeAktion} was="Duplikate" />
          )}
        </Karte>
      </div>
    </>
  );
}
