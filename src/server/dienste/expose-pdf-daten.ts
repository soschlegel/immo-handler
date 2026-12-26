// Bilder und Angaben für das Exposé-PDF (Paket „pflege3“: aus expose.ts gelöst). Nur aus erzeugeExposePdf aufgerufen,
// das die Rechte vorher prüft; liest Dateien aus der Ablage und verkleinert Bilder über bildFuerPdf.

import { formatiereDatum } from "@/lib/datum";
import { ausstattungsListe, eckdaten, energieausweisZeilen, MAX_FOTOS } from "@/lib/expose";
import { RegelFehler } from "@/server/access/fehler";
import { bildFuerPdf, ladeSharp, MELDUNG_BILD_ZU_GROSS } from "@/server/pdf/bilder";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import type { ExposeAnsicht, ExposeRoh } from "./expose";

/** Ohne sharp (siehe src/server/pdf/bilder.ts) werden Fotos unverkleinert eingebettet; dann höchstens so viele. */
const FOTOS_OHNE_VERKLEINERN = 12;

async function lies(sha: string, was: string): Promise<Uint8Array> {
  if (!(await dateiVorhanden(sha))) throw new RegelFehler(`${was} fehlt in der Ablage.`);
  return leseAbgelegteDatei(sha);
}

/** Bilder und Angaben fürs PDF; verkleinert über sharp, ohne sharp höchstens 12 Fotos unverkleinert. */
export async function exposePdfDaten(w: ExposeRoh, a: ExposeAnsicht, stichtag: Date) {
  const e = a.angaben;
  const v = a.vorschlaege;
  const sha = new Map(w.dokumente.map((d) => [d.id, d.sha256]));
  const titel = a.fotos.find((f) => f.titelbild) ?? null;
  const mitSharp = !!(await ladeSharp());
  const weitere = a.fotos.filter((f) => f.id !== titel?.id).slice(0, mitSharp ? MAX_FOTOS : FOTOS_OHNE_VERKLEINERN);

  const titelPdf = titel ? await bildFuerPdf(await lies(sha.get(titel.id)!, `Das Titelbild „${titel.titel}“`), titel.mimeTyp, { kante: 2000 }) : null;
  const fotos = [];
  for (const f of weitere) {
    const b = await bildFuerPdf(await lies(sha.get(f.id)!, `Das Foto „${f.titel}“`), f.mimeTyp, { kante: 1400 });
    const platzhalter = b.zuGross ? `Foto „${f.titel}“: ${MELDUNG_BILD_ZU_GROSS}.` : `Foto „${f.titel}“ ließ sich nicht einbetten.`;
    fotos.push({ daten: b.daten ?? undefined, beschriftung: f.titel, platzhalter });
  }
  const gr = a.grundrisse.find((g) => g.gewaehlt && g.mimeTyp.startsWith("image/"));
  const grPdf = gr ? await bildFuerPdf(await lies(sha.get(gr.id)!, "Der Grundriss"), gr.mimeTyp, { kante: 2400, pngBehalten: true }) : null;
  const titelbild = titelPdf?.daten ?? null;
  const grundriss = grPdf?.daten ?? null;

  const texte = [
    { titel: "Objektbeschreibung", text: e.beschreibung },
    { titel: "Ausstattung", text: e.ausstattungText, liste: ausstattungsListe(e.merkmale, e.freieMerkmale) },
    { titel: "Lage", text: e.lageText },
    { titel: "Sonstiges", text: e.sonstiges },
  ];
  const ob = a.wohnung.wohnobjekt;
  return {
    titel: e.ueberschrift ?? v.ueberschrift,
    unterzeile: `${ob.strasse}, ${ob.plz} ${ob.ort}${a.wohnung.lage ? ` · ${a.wohnung.lage}` : ""}`,
    stand: formatiereDatum(stichtag),
    titelbild,
    titelbildHinweis: titelPdf?.zuGross ? `Titelbild: ${MELDUNG_BILD_ZU_GROSS}.` : null,
    eckdaten: eckdaten({
      art: a.wohnung.art,
      lage: a.wohnung.lage,
      wohnflaecheQm: a.wohnung.art === "STELLPLATZ" ? null : a.wohnung.wohnflaecheQm,
      zimmer: a.wohnung.art === "STELLPLATZ" ? null : a.wohnung.zimmer,
      grundstuecksflaecheQm: a.wohnung.art === "HAUS" ? a.wohnung.grundstuecksflaecheQm : null,
      baujahr: a.wohnung.art === "STELLPLATZ" ? null : (a.energieausweis.angaben?.baujahr ?? ob.baujahr),
      kaltmieteCent: a.angebot.kaltmieteCent,
      nebenkostenCent: a.angebot.nebenkostenCent,
      heizkostenCent: a.angebot.kalteNebenkostenCent === null ? null : a.angebot.heizkostenCent,
      kautionCent: a.angebot.kautionCent,
      freiAb: a.angebot.freiAb,
    }),
    texte,
    fotos,
    grundriss,
    grundrissHinweis: grPdf?.zuGross ? `Grundriss: ${MELDUNG_BILD_ZU_GROSS}.` : null,
    energieausweis: a.energieausweis.noetig ? energieausweisZeilen(a.energieausweis.angaben) : null,
    kontakt: {
      name: e.kontaktName ?? v.kontaktName,
      telefon: e.kontaktTelefon ?? v.kontaktTelefon,
      email: e.kontaktEmail ?? v.kontaktEmail,
    },
    rundgangUrl: e.rundgangUrl,
  };
}
