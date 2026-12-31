// Reiter „Übersicht“ des Mietverhältnisses (Paket „mietreiter“): was offen ist, Saldo und nächste Fälligkeit, Kaution kurz, dazu Mieter mit
// Kontakt, Vertragsdaten und weitere Kontakte. Alles Ausführliche steht in den übrigen Reitern.

import { UserRound } from "lucide-react";
import { DRINGLICHKEIT_TON } from "@/components/schaeden/felder";
import { KontaktListe } from "@/components/kontakte/kontakt-liste";
import { AnsichtKnopf } from "@/components/mieter-zugang/ansicht-knopf";
import { ZugangSteuerung } from "@/components/mieter-zugang/zugang-steuerung";
import { saldoAnzeige } from "@/components/mietkonto/texte";
import { HerkunftVerweise } from "@/components/neuvermietung/herkunft-verweise";
import { NeuvermietungHinweis } from "@/components/neuvermietung/hinweis-am-mv";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { KurzListe } from "@/components/ui/kurz-liste";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { aufgabeHref } from "@/lib/aufgabe-adresse";
import { istUeberfaellig } from "@/lib/aufgaben";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { feldAnker } from "@/lib/formular/adresse";
import { euroText, formatiereEuro } from "@/lib/geld";
import { STATUS_TEXT } from "@/lib/kaution/regeln";
import { mieterAdresse } from "@/lib/mieter-image";
import { SICHTBAR_IN_KARTE } from "@/lib/kurzliste";
import { ERHOEHUNG_TEXT, offen, zustandText, zustandVon } from "@/lib/mieterhoehung/arten";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { doppelteAufgaben, dringendesZuerst, offenePunkte, type OffenerPunkt, type PunkteDaten, type PunktTon } from "@/lib/mietverhaeltnis/offene-punkte";
import { naechsteFaelligkeit } from "@/lib/mietkonto/naechste-faelligkeit";
import { DRINGLICHKEIT_TEXT, SCHADEN_STATUS_TEXT } from "@/lib/schaeden/arten";
import { anredeZeile } from "@/lib/schreiben/anrede";
import { neueAnschriftVorhanden } from "@/lib/schreiben/empfaenger";
import { listeAufgaben } from "@/server/dienste/aufgaben";
import { holeKaution, type KautionAnsicht } from "@/server/dienste/kaution";
import { listeKuendigungen } from "@/server/dienste/kuendigungen";
import { listeMahnschreiben } from "@/server/dienste/mahnwesen";
import { listeZugaenge } from "@/server/dienste/mieter-zugang";
import { listeMieterhoehungen } from "@/server/dienste/mieterhoehungen";
import { nebenkostenFristen } from "@/server/dienste/nebenkosten-fristen";
import { listeSchaeden } from "@/server/dienste/schaeden";
import { ladeVertragsakte } from "@/server/dienste/vertragsakte";
import { holeWohnungsgeber } from "@/server/dienste/wohnungsgeber";
import type { MvAngaben } from "./mietverhaeltnis";

/** Offenes aus Geld, Vertrag und Abrechnung, dazu die nächsten offenen Schäden und Aufgaben; jede Zeile führt an ihre Stelle. */
async function WasStehtAn({ akteur, mv, heute, mietkonto, kaution, imWeg }: MvAngaben & { kaution: KautionAnsicht }) {
  const id = mv.id;
  const vorgaenge = { mietverhaeltnisId: id, status: "offen", proSeite: SICHTBAR_IN_KARTE } as const;
  const [mahnungen, kuendigungen, fristen, erhoehungen, akte, wohnungsgeber, schaeden] = await Promise.all([
    listeMahnschreiben(akteur, id),
    listeKuendigungen(akteur, id),
    nebenkostenFristen(akteur, heute, id),
    listeMieterhoehungen(akteur, id),
    ladeVertragsakte(akteur, id),
    holeWohnungsgeber(akteur, id),
    listeSchaeden(akteur, vorgaenge),
  ]);
  const daten: PunkteDaten = {
    id,
    ende: mv.ende,
    konto: mietkonto.konto,
    mahnungen: mietkonto.konto ? mahnungen : [],
    kuendigungen,
    kaution,
    frist: fristen[0] ?? null,
    erhoehungen: erhoehungen.filter(offen).map((m) => ({ titel: `${ERHOEHUNG_TEXT[m.art]} vom ${formatiereDatum(m.datum)}`, zustand: zustandText(m, heute), dringend: ["frist-abgelaufen", "zu-uebernehmen"].includes(zustandVon(m, heute)) })),
    vertrag: imWeg ? null : (akte.erinnerung?.art ?? null),
    wohnungsgeberFrist: wohnungsgeber.stand.art === "offen" ? wohnungsgeber.frist : null,
  };
  const aufgaben = await listeAufgaben(akteur, { ...vorgaenge, ohneAnlaesse: doppelteAufgaben(daten) });
  const zeilen: OffenerPunkt[] = [
    ...offenePunkte(daten, heute),
    ...schaeden.eintraege.map((s) => ({
      schluessel: s.id,
      titel: s.titel,
      text: `Schaden · gemeldet ${formatiereDatum(s.gemeldetAm)} · ${SCHADEN_STATUS_TEXT[s.status]}`,
      href: `/schaeden/${s.id}`,
      ton: DRINGLICHKEIT_TON[s.dringlichkeit] as PunktTon,
      marke: s.dringlichkeit === "NORMAL" ? null : DRINGLICHKEIT_TEXT[s.dringlichkeit],
    })),
    ...aufgaben.eintraege.map((a) => {
      const spaet = istUeberfaellig(a, heute);
      return { schluessel: a.id, titel: a.titel, text: `Aufgabe${a.faelligAm ? ` · fällig ${formatiereDatum(a.faelligAm)}` : ""}`, href: aufgabeHref(a.id), ton: (spaet ? "fehler" : "neutral") as PunktTon, marke: spaet ? "überfällig" : null };
    }),
  ];
  const weitere = schaeden.gesamt - schaeden.eintraege.length + aufgaben.gesamt - aufgaben.eintraege.length;
  const gesamt = zeilen.length + weitere;
  return (
    <Karte data-testid="mv-steht-an">
      <KarteKopf titel={gesamt > 0 ? `Was steht an (${gesamt})` : "Was steht an"} />
      {gesamt === 0 ? (
        <KarteInhalt className="text-sm text-gedaempft">Nichts offen.</KarteInhalt>
      ) : (
        <KurzListe listenKlasse="divide-y divide-rand text-sm" aria-label="Was steht an">
          {dringendesZuerst(zeilen).map((p) => (
            <li key={p.schluessel} data-linkzeile className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5">
              <span className="min-w-0">
                <ZeilenLink href={p.href}>{p.titel}</ZeilenLink>
                {p.text && <span className="block text-xs text-gedaempft">{p.text}</span>}
              </span>
              {p.marke && <Abzeichen ton={p.ton}>{p.marke}</Abzeichen>}
            </li>
          ))}
        </KurzListe>
      )}
      {weitere > 0 && (
        <p className="border-t border-rand px-5 py-3 text-sm">
          <Verweis href={mvAbschnittHref(id, "schaeden")}>Alle Vorgänge</Verweis>
        </p>
      )}
    </Karte>
  );
}

/** Saldo, nächste Fälligkeit, Miete heute und Kaution in Kürze. */
function GeldKurz({ mv, heute, mietkonto, kaution }: MvAngaben & { kaution: KautionAnsicht }) {
  const { konto } = mietkonto;
  const naechste = konto && naechsteFaelligkeit(konto, heute);
  const saldo = konto && saldoAnzeige(konto);
  const warm = mv.kaltmieteCent + (mv.nebenkostenVorauszahlungCent ?? 0);
  const gefuehrt = kaution.angaben !== null || kaution.bewegungen.length > 0 || kaution.erledigung !== null;
  return (
    <Karte data-testid="mv-geld-kurz">
      <KarteKopf titel="Miete und Konto" aktionen={konto && <Verweis href={mvAbschnittHref(mv.id, "mietkonto")} className="text-sm">Mietkonto</Verweis>} />
      <KarteInhalt className="flex flex-col gap-4">
        {konto && saldo && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className={cn("text-2xl font-semibold tracking-tight tabular-nums", konto.rueckstandCent > 0 ? "text-fehler" : konto.saldoCent >= 0 && "text-erfolg")}>
              <span className="sr-only">Saldo </span>
              {euroText(konto.saldoCent)}
            </p>
            <Abzeichen ton={saldo.ton}>{saldo.text}</Abzeichen>
          </div>
        )}
        <Datenliste
          eintraege={[
            ...(naechste ? [{ titel: "Nächste Fälligkeit", wert: `${formatiereDatum(naechste.am)} · ${euroText(naechste.offenCent)}`, breit: true }] : []),
            { titel: "Miete heute", wert: `${euroText(warm)} warm`, breit: true },
            {
              titel: "Kaution",
              wert:
                mv.kautionCent === null && !gefuehrt ? null : (
                  <Verweis imText href={mvAbschnittHref(mv.id, "kaution")}>
                    {gefuehrt ? `${euroText(kaution.stand.eingezahltCent)} eingegangen${mv.kautionCent !== null ? ` von ${euroText(mv.kautionCent)}` : ""}${kaution.status === "offen" ? "" : `, ${STATUS_TEXT[kaution.status]}`}` : `${euroText(mv.kautionCent!)} vereinbart, kein Eingang erfasst`}
                  </Verweis>
                ),
              breit: true,
            },
          ]}
        />
      </KarteInhalt>
    </Karte>
  );
}

async function MieterKarte({ akteur, mv, rechte }: MvAngaben) {
  const zugaenge = rechte.verwalten ? await listeZugaenge(akteur, mv.id) : null;
  const zugangVon = new Map(zugaenge?.map((z) => [z.mieterId, z]) ?? []);
  return (
    <Karte>
      <KarteKopf titel={mv.mieter.length === 1 ? "Mieter" : `Mieter (${mv.mieter.length})`} />
      <ul className="divide-y divide-rand">
        {mv.mieter.map((m) => {
          const zugang = zugangVon.get(m.id);
          return (
            <li key={m.id} className="flex items-start gap-3 px-5 py-3.5 text-sm">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-flaeche-2 text-gedaempft">
                <UserRound className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{m.name}</p>
                <div className="verweis-stapel flex flex-col items-start">
                  {m.email && <Verweis href={`mailto:${m.email}`} className="mt-0.5 break-all">{m.email}</Verweis>}
                  {m.telefon && <Verweis href={`tel:${m.telefon.replace(/\s/g, "")}`} className="mt-0.5">{m.telefon}</Verweis>}
                </div>
                {!m.email && !m.telefon && <p className="text-gedaempft">Keine Kontaktdaten</p>}
                {mieterAdresse() && rechte.schreiben && <AnsichtKnopf mieterId={m.id} name={m.name} />}
                {zugang && <ZugangSteuerung mieterId={m.id} name={m.name} hatEmail={Boolean(m.email)} zugang={{ art: zugang.art, linkBis: zugang.linkBis?.getTime() ?? null, zweiterFaktor: zugang.zweiterFaktor }} />}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-rand px-5 py-3 text-xs text-gedaempft">Anrede in Schreiben: „{anredeZeile(mv.mieter)}“</p>
    </Karte>
  );
}

function Vertragsdaten({ mv, herkunft, rechte }: MvAngaben) {
  const eintragen = (feld: string) => rechte.schreiben && `/mietverhaeltnisse/${mv.id}/bearbeiten#${feldAnker(feld)}`;
  const neu = { strasse: mv.anschriftNachAuszugStrasse, plz: mv.anschriftNachAuszugPlz, ort: mv.anschriftNachAuszugOrt };
  return (
    <Karte>
      <KarteKopf titel="Vertragsdaten" />
      <KarteInhalt>
        <Datenliste
          eintraege={[
            { titel: "Zeitraum", wert: zeitraumText(mv.beginn, mv.ende), breit: true },
            ...(herkunft ? [{ titel: "Entstanden aus", wert: <HerkunftVerweise h={herkunft} />, breit: true }] : []),
            { titel: "Kaltmiete (heute)", wert: formatiereEuro(mv.kaltmieteCent) },
            { titel: "Nebenkosten-Vorauszahlung (heute)", wert: formatiereEuro(mv.nebenkostenVorauszahlungCent), eintragen: eintragen("nebenkostenVorauszahlung") },
            { titel: "Warmmiete (heute)", wert: formatiereEuro(mv.kaltmieteCent + (mv.nebenkostenVorauszahlungCent ?? 0)) },
            { titel: "Kaution", wert: formatiereEuro(mv.kautionCent), eintragen: eintragen("kaution") },
            ...(mv.ende || neueAnschriftVorhanden(neu)
              ? [{ titel: "Anschrift nach Auszug", wert: neueAnschriftVorhanden(neu) ? `${neu.strasse}, ${[neu.plz, neu.ort].filter(Boolean).join(" ")}` : null, breit: true, eintragen: eintragen("anschriftNachAuszugStrasse") }]
              : []),
            { titel: "Notiz", wert: mv.notiz, aufklappbar: true },
          ]}
        />
      </KarteInhalt>
    </Karte>
  );
}

export async function ReiterUebersicht(a: MvAngaben) {
  const kaution = await holeKaution(a.akteur, a.mv.id);
  return (
    <>
      {sichtbarFuer(a.akteur)("interessenten") && <NeuvermietungHinweis akteur={a.akteur} mietverhaeltnisId={a.mv.id} />}
      <div className="detail">
        {/* Am Handy zuerst, was sich ändert (offene Punkte, Saldo); Mieter und Vertragsdaten rücken darunter. Wie am Wohnobjekt. */}
        <div className="spalten-karte max-lg:order-2">
          <MieterKarte {...a} />
          <Vertragsdaten {...a} />
          <KontaktListe kontakte={a.mv.kontakte} ort="mietverhaeltnis" ortId={a.mv.id} ueberschrift="Weitere Kontakte" schreiben={a.rechte.schreiben} />
        </div>
        <div className="raster-karte items-start">
          <WasStehtAn {...a} kaution={kaution} />
          <GeldKurz {...a} kaution={kaution} />
        </div>
      </div>
    </>
  );
}
