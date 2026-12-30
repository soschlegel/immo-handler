// Abschnitt „E-Mails und Dokumente“ an einem Vorgang (Paket „vorgang“): Schaden, Aufgabe, Neuvermietung, Interessent, Kündigung. Beides in einer
// Liste, neueste zuerst; daran zuordnen, lösen und hochladen. `eingebettet`: ohne eigene Karte (Kündigung). Was zu sehen und zu ändern
// ist, sagt der Dienst (`listeVorgangsPost`).

import { FileImage, FileText, Mail } from "lucide-react";
import type { ReactNode } from "react";
import { legeVorgangsDokumentAnAktion, loeseVonVorgangAktion, ordneVorgangZuAktion } from "@/app/(app)/dokumente/vorgang-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { absenderAnzeige, ZEITPUNKT } from "@/components/emails/anzeige";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { KurzListe } from "@/components/ui/kurz-liste";
import { ZeilenLink } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/dokumente/kategorien";
import { formularName } from "@/lib/formular/adresse";
import type { OrtsOption } from "@/lib/orts-optionen";
import { DOKUMENT_ROLLE_TEXT } from "@/lib/schaeden/arten";
import type { Bezug } from "@/lib/vorgang/vorgang";
import type { VorgangsPostDaten } from "@/server/dienste/vorgaenge";
import type { PostEintrag } from "@/server/dienste/vorgaenge";
import { bezugTexte, bezugWert, vorgangDokumentFelder } from "./felder";

const KNOEPFE = "flex flex-wrap gap-2";

function Zeile({ x, bezug, loesen, aktion }: { x: PostEintrag; bezug: Bezug; loesen: boolean; aktion?: ReactNode }) {
  const Icon = x.art === "email" ? Mail : x.mimeTyp?.startsWith("image/") ? FileImage : FileText;
  const angaben =
    x.art === "email"
      ? [ZEITPUNKT.format(x.datum), "E-Mail", absenderAnzeige(x.von ?? ""), x.vermerk]
      : [formatiereDatum(x.datum), x.schadenRolle ? DOKUMENT_ROLLE_TEXT[x.schadenRolle] : (KATEGORIE_BEZEICHNUNG[x.kategorie ?? ""] ?? x.kategorie), x.vermerk, x.ausEmail && "aus einer E-Mail", x.geschuetzt && "geschützt", x.fuerMieter && "für Mieter freigegeben"];
  return (
    <li data-linkzeile data-post={x.art} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
      <span className="flex min-w-0 items-start gap-3">
        <Icon className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
        <span className="min-w-0 break-words">
          <ZeilenLink href={x.art === "email" ? `/postfach/${x.id}` : `/dokumente/${x.id}`}>{x.titel}</ZeilenLink>
          <span className="block text-xs text-gedaempft">{angaben.filter(Boolean).join(" · ")}</span>
        </span>
      </span>
      {aktion ??
        (loesen && x.loesbar && (
          <LoeschenDialog
            aktion={loeseVonVorgangAktion}
            versteckt={{ vorgang: bezugWert(bezug), eintragArt: x.art, [x.art === "email" ? "emailId" : "dokumentId"]: x.id }}
            was="Zuordnung"
            art="loesen"
            nurIcon
            knopf={`Zuordnung von „${x.titel}“ lösen`}
            text={
              bezug.art === "abrechnung"
                ? "Die E-Mail bleibt und liegt danach am Mietverhältnis bzw. an der Einheit dieser Abrechnung."
                : `${x.art === "email" ? "Die E-Mail" : "Das Dokument"} bleibt am bisherigen Ort.`
            }
          />
        ))}
    </li>
  );
}

/** Liste allein, z. B. unter den Dokumenten einer Abrechnung */
export function PostListe({ eintraege, bezug, loesen, aktionFuer }: { eintraege: PostEintrag[]; bezug: Bezug; loesen: boolean; /** eigene Aktion statt „Zuordnung lösen“ */ aktionFuer?: (x: PostEintrag) => ReactNode }) {
  return (
    <KurzListe aria-label="E-Mails und Dokumente">
      {eintraege.map((x) => (
        <Zeile key={`${x.art}-${x.id}`} x={x} bezug={bezug} loesen={loesen} aktion={aktionFuer?.(x)} />
      ))}
    </KurzListe>
  );
}

/** „E-Mail zuordnen“: E-Mails am passenden Ort, die noch zu keinem Vorgang gehören */
export function MailZuordnenDialog({ bezug, mails, mehr }: { bezug: Bezug; mails: VorgangsPostDaten["mails"]; mehr: boolean }) {
  const optionen: OrtsOption[] = mails.map((m) => ({ wert: m.id, text: `${m.betreff || "(ohne Betreff)"} · ${absenderAnzeige(m.von)}, ${ZEITPUNKT.format(m.datum)}` }));
  return (
    <FormularDialog
      knopf="E-Mail zuordnen"
      titel="E-Mail zuordnen"
      beschreibung={`Zur Wahl stehen E-Mails desselben Hauses bzw. derselben Einheit, die noch zu keinem Vorgang gehören.${mehr ? " Es sind die 100 neuesten; ältere ordnen Sie im Postfach an der E-Mail zu." : ""} E-Mails ohne Ort bekommen ihren Ort im Postfach.`}
      aktion={ordneVorgangZuAktion}
      felder={[{ name: "emailId", beschriftung: "E-Mail", typ: "ort", optionen, pflicht: true, breit: true, auswahlTitel: "E-Mail wählen", suchtext: "Betreff oder Absender suchen", platzhalter: "Bitte wählen" }]}
      versteckt={{ vorgang: bezugWert(bezug), eintragArt: "email" }}
      absenden="Zuordnen"
    />
  );
}

/** Zuordnen und Hochladen; `ohneDokumente`: Dokumente laufen über andere Knöpfe (Schaden, Abrechnung) */
export function PostAktionen({ bezug, daten, ohneDokumente = false, hinweis, children }: { bezug: Bezug; daten: VorgangsPostDaten; ohneDokumente?: boolean; /** Satz im Dialog „Hochladen“ */ hinweis?: string; children?: ReactNode }) {
  if (!daten.schreiben) return null;
  const dokumente: DokumentEintrag[] = daten.dokumente;
  return (
    <>
      {children}
      {!ohneDokumente && (
        <FormularDialog
          adresse={formularName("vorgangsdokument", bezug.id)}
          mindestens="mittel"
          knopf="Hochladen"
          icon="plus"
          titel="Dokument hochladen"
          beschreibung={`Liegt danach am Ort und ${bezugTexte(bezug).am} und ist nicht für Mieter freigegeben.${hinweis ? ` ${hinweis}` : ""}`}
          aktion={legeVorgangsDokumentAnAktion}
          felder={vorgangDokumentFelder}
          werte={{ kategorie: "KORRESPONDENZ" }}
          versteckt={{ vorgang: bezugWert(bezug) }}
          absenden="Hochladen"
        />
      )}
      {daten.mails.length > 0 && <MailZuordnenDialog bezug={bezug} mails={daten.mails} mehr={daten.mehrMails} />}
      {!ohneDokumente && dokumente.length > 0 && (
        <FormularDialog
          knopf="Dokument zuordnen"
          titel="Dokument zuordnen"
          beschreibung="Zur Wahl stehen Dokumente desselben Hauses bzw. derselben Einheit, die noch zu keinem Vorgang gehören."
          aktion={ordneVorgangZuAktion}
          felder={[{ name: "dokumentId", beschriftung: "Dokument", typ: "dokument", pflicht: true, breit: true, auswahl: { dokumente, verwendung: "vorgang", quelle: `vorgang:${bezugWert(bezug)}` } }]}
          versteckt={{ vorgang: bezugWert(bezug), eintragArt: "dokument" }}
          absenden="Zuordnen"
        />
      )}
    </>
  );
}

export function VorgangsPost({ bezug, daten, eingebettet = false, ohneEigene = false, hinweis }: { bezug: Bezug; daten: VorgangsPostDaten; eingebettet?: boolean; /** ohne die Schreiben, die an der Kündigung selbst stehen: Direkt darüber sind sie schon verlinkt */ ohneEigene?: boolean; hinweis?: string }) {
  const { schreiben } = daten;
  const eintraege = ohneEigene ? daten.eintraege.filter((x) => x.vermerk === null || x.loesbar) : daten.eintraege;
  const titel = `E-Mails und Dokumente${eintraege.length > 0 ? ` (${eintraege.length})` : ""}`;
  const leer = "Noch nichts zugeordnet.";
  if (eingebettet) {
    if (eintraege.length === 0 && !schreiben) return null;
    return (
      <section aria-label="E-Mails und Dokumente" data-testid="vorgang-post" className="overflow-hidden rounded-lg border border-rand">
        <h3 className="px-5 pt-3 text-sm font-semibold">{titel}</h3>
        {eintraege.length === 0 ? <p className="px-5 pt-1 pb-3 text-sm text-gedaempft">{leer}</p> : <PostListe eintraege={eintraege} bezug={bezug} loesen={schreiben} />}
        {schreiben && (
          <div className={cn(KNOEPFE, "border-t border-rand px-5 py-3")}>
            <PostAktionen bezug={bezug} daten={daten} hinweis={hinweis} />
          </div>
        )}
      </section>
    );
  }
  return (
    <Karte data-testid="vorgang-post">
      <KarteKopf titel={titel} />
      {eintraege.length === 0 ? <KarteInhalt className="text-sm text-gedaempft">{leer}</KarteInhalt> : <PostListe eintraege={eintraege} bezug={bezug} loesen={schreiben} />}
      {schreiben && (
        <div className={cn(KNOEPFE, "border-t border-rand px-5 py-4")}>
          <PostAktionen bezug={bezug} daten={daten} hinweis={hinweis} />
        </div>
      )}
    </Karte>
  );
}

/** An der Abrechnung ist die Abrechnung selbst der Ort: Ihre Dokumente stehen mit Rolle und Freigabe schon darüber, hier die E-Mails dazu. */
export function AbrechnungsPost({ abrechnungId, daten }: { abrechnungId: string; daten: VorgangsPostDaten }) {
  const bezug = { art: "abrechnung", id: abrechnungId } as const;
  const emails = daten.eintraege.filter((x) => x.art === "email");
  return (
    <Karte data-testid="vorgang-post">
      <KarteKopf titel={`E-Mails${emails.length > 0 ? ` (${emails.length})` : ""}`} />
      {emails.length === 0 ? <KarteInhalt className="text-sm text-gedaempft">Noch keine E-Mail zu dieser Abrechnung.</KarteInhalt> : <PostListe eintraege={emails} bezug={bezug} loesen={daten.schreiben} />}
      {daten.schreiben && daten.mails.length > 0 && (
        <div className={cn(KNOEPFE, "border-t border-rand px-5 py-4")}>
          <PostAktionen bezug={bezug} daten={daten} ohneDokumente />
        </div>
      )}
    </Karte>
  );
}
