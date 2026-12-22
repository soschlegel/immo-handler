// Abruf je Gmail-Verbindung (Job „gmail-abruf“): nur Mails hinterlegter Adressen, beim ersten Mal für den
// Importzeitraum, danach ab dem letzten vollständigen Lauf mit Überlappung. Seitenweise, mit Obergrenze je Lauf;
// der Rest folgt im nächsten Lauf. Neue Adressen werden für den Importzeitraum nachgeholt.
// Paket „pflege3“: Eine einzelne nicht lesbare Nachricht beendet den Lauf nicht mehr (übersprungen, gezählt, gemerkt);
// nicht passende Treffer werden gemerkt und ohne Abruf übergangen; ein unterbrochener Lauf setzt je Suche an der
// gemerkten Seite fort (gedaechtnis.ts).

import type { Prisma } from "@/generated/prisma/client";
import { sichtFuerNutzer } from "@/server/access/sicht";
import { systemEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { EndgueltigerFehler, ZurueckstellenFehler } from "@/server/jobs/registry";
import { entschluesseln } from "@/server/secret-box";
import { ladeZuordnungsDaten, suchAdressen } from "./adressen";
import {
  gedaechtnisAlsJson,
  leseGedaechtnis,
  listenAbdruck,
  merkeNichtPassend,
  merkeUebersprungen,
  setzeListe,
  suchBasis,
  type Gedaechtnis,
} from "./gedaechtnis";
import { clientDaten, erneuereToken, leseAnhang, leseNachricht, sucheNachrichten } from "./google";
import {
  GoogleAbgelehntFehler,
  GoogleNichtErreichbarFehler,
  GoogleTokenUngueltigFehler,
  grundEinzelnerAblehnung,
  verdeckeTokens,
} from "./http";
import { werteNachrichtAus } from "./nachricht";
import { ZWECK_REFRESH_TOKEN } from "./oauth";
import { speichereNachricht } from "./speichern";
import { baueSuchen, importBeginn, passtAufListe, UEBERLAPPUNG_MS } from "./suche";
import { ordneZu } from "./zuordnung";

/** Höchstens so viele neue Nachrichten je Lauf (der Rest folgt im nächsten Lauf). */
export const MAX_NEU_JE_LAUF = 100;
/** Höchstens so viele Ergebnisseiten (je 500 Ids) je Suche und Lauf. */
export const MAX_SEITEN_JE_SUCHE = 20;
/**
 * Höchstdauer eines Laufs: Der Takt (takt.ts) hält die Abrufe unter der Grenze je Minute und macht Läufe länger;
 * danach endet der Lauf mit „Abruf wird fortgesetzt“, deutlich vor der Sperrdauer eines Jobs (10 min).
 */
export const MAX_LAUF_MS = 6 * 60 * 1000;
/**
 * So viele nicht lesbare Nachrichten hintereinander gelten als Störung des ganzen Postfachs (nicht der einzelnen
 * Nachrichten): Der Lauf endet wie früher mit dem Fehler, diese Nachrichten werden nicht gemerkt.
 */
export const MAX_UEBERSPRUNGEN_FOLGE = 10;
/** Sperre gegen einen zweiten gleichzeitigen Lauf (länger als ein Lauf dauern darf). */
const SPERRE_MS = 20 * 60 * 1000;

export interface AbrufErgebnis {
  neu: number;
  vorhanden: number;
  anhaengeUebersprungen: number;
  /** eingebettete Bilder (Signaturen, Logos), nicht als Dokument abgelegt */
  bilderUebersprungen: number;
  /** Anhänge, deren Inhalt am selben Ort schon als Dokument liegt (kein zweites Dokument) */
  anhaengeDoppelt: number;
  nichtPassend: number;
  /** nicht lesbare Nachrichten, übersprungen und für einige Tage gemerkt */
  nachrichtenUebersprungen: number;
  /** fester Grund → Anzahl */
  uebersprungenGruende: Record<string, number>;
  adressen: number;
  vollstaendig: boolean;
}

export type AbrufAusgang = { art: "fertig"; ergebnis: AbrufErgebnis } | { art: "uebersprungen"; grund: string };

/** Fester Text, wenn Google die Abrufe je Minute begrenzt (statt der rohen Meldung von Google). */
export const RATENBEGRENZUNG_TEXT = "Google begrenzt die Zahl der Abrufe je Minute; der Abruf wird automatisch fortgesetzt.";

/** AuditLog-Eintrag des Systems, wenn neue Mails gespeichert wurden. */
async function protokolliere(tx: Prisma.TransactionClient, v: { id: string; adresse: string }, e: AbrufErgebnis): Promise<void> {
  if (e.neu === 0) return;
  await systemEintrag(tx, "abrufen", "GmailVerbindung", v.id, {
    quelle: "Worker",
    adresse: v.adresse,
    neu: e.neu,
    anhaengeUebersprungen: e.anhaengeUebersprungen,
    bilderUebersprungen: e.bilderUebersprungen,
    anhaengeDoppelt: e.anhaengeDoppelt,
    ...(e.vollstaendig ? {} : { vollstaendig: false }),
  });
}

/** Meldung ohne Geheimnisse, gekürzt. */
function meldung(fehler: unknown, geheim: (string | null)[]): string {
  const roh = fehler instanceof Error ? fehler.message : String(fehler);
  return verdeckeTokens(roh, geheim, 500);
}

/** Grenzen eines Laufs (Tests setzen kleinere). */
export interface AbrufGrenzen {
  neuJeLauf: number;
  seitenJeSuche: number;
}

export async function fuehreAbrufAus(
  verbindungId: string,
  jetzt = new Date(),
  grenzen: AbrufGrenzen = { neuJeLauf: MAX_NEU_JE_LAUF, seitenJeSuche: MAX_SEITEN_JE_SUCHE },
): Promise<AbrufAusgang> {
  const { count } = await db.gmailVerbindung.updateMany({
    where: { id: verbindungId, neuVerbindenNoetig: false, OR: [{ abrufLaeuftBis: null }, { abrufLaeuftBis: { lt: jetzt } }] },
    data: { abrufLaeuftBis: new Date(jetzt.getTime() + SPERRE_MS) },
  });
  if (count === 0) return { art: "uebersprungen", grund: "nicht vorhanden, neu verbinden nötig oder läuft bereits" };

  const v = await db.gmailVerbindung.findUniqueOrThrow({ where: { id: verbindungId } });
  let refreshToken: string | null = null;
  let accessToken: string | null = null;
  // Außerhalb des try: Bricht der Lauf ab, bleibt der Teilfortschritt sichtbar (siehe catch).
  let ergebnis: AbrufErgebnis | null = null;
  const gedaechtnis: Gedaechtnis = leseGedaechtnis(v.abrufGedaechtnis, jetzt.getTime());
  /** nicht lesbare Nachrichten seit der letzten lesbaren (erst gezählt und gemerkt, wenn es keine Störung ist) */
  let folge: { id: string; grund: string }[] = [];
  const uebernimmFolge = () => {
    for (const { id, grund } of folge) {
      merkeUebersprungen(gedaechtnis, id, jetzt.getTime());
      if (!ergebnis) continue;
      ergebnis.nachrichtenUebersprungen++;
      ergebnis.uebersprungenGruende[grund] = (ergebnis.uebersprungenGruende[grund] ?? 0) + 1;
    }
    folge = [];
  };
  try {
    const client = clientDaten();
    if (!client) throw new EndgueltigerFehler("Google ist nicht eingerichtet (AUTH_GOOGLE_ID/AUTH_GOOGLE_SECRET fehlen).");
    try {
      refreshToken = entschluesseln(v.refreshTokenVerschluesselt, ZWECK_REFRESH_TOKEN);
    } catch {
      throw new GoogleTokenUngueltigFehler("Das gespeicherte Token ist nicht lesbar (AUTH_SECRET geändert?).");
    }
    accessToken = await erneuereToken(refreshToken, client);
    const token = accessToken;

    // Paket „zugang“: Verbindungen eingeschränkter Personen nur mit Adressen und Zielen ihres Bereichs.
    const sicht = await sichtFuerNutzer(v.nutzerId);
    const adressen = (await suchAdressen([v.adresse], sicht)).map((a) => a.adresse);
    ergebnis = {
      neu: 0,
      vorhanden: 0,
      anhaengeUebersprungen: 0,
      bilderUebersprungen: 0,
      anhaengeDoppelt: 0,
      nichtPassend: 0,
      nachrichtenUebersprungen: 0,
      uebersprungenGruende: {},
      adressen: adressen.length,
      vollstaendig: true,
    };
    const e = ergebnis;
    const g = gedaechtnis;
    setzeListe(g, listenAbdruck(adressen));
    /** Beginn der ältesten fortgesetzten Kette (dann sucht der nächste vollständige Lauf ab dort) */
    let kettenBeginn: number | null = null;
    if (adressen.length > 0) {
      const liste = new Set(adressen);
      const erledigt = new Set(v.erledigteAdressen);
      const bekannt = v.letzterVollstaendigerAbrufAm ? adressen.filter((a) => erledigt.has(a)) : [];
      const neu = adressen.filter((a) => !bekannt.includes(a));
      const suchen = [
        ...(bekannt.length ? baueSuchen(bekannt, new Date(v.letzterVollstaendigerAbrufAm!.getTime() - UEBERLAPPUNG_MS)) : []),
        ...(neu.length ? baueSuchen(neu, importBeginn(v.importMonate, jetzt)) : []),
      ];
      const zuordnungsDaten = await ladeZuordnungsDaten(sicht);
      let budget = grenzen.neuJeLauf;
      const beginn = Date.now();
      // Fortsetzungen zu Suchen, die es nicht mehr gibt (Adressliste geändert), gelten nicht mehr.
      const basen = new Set(suchen.map(suchBasis));
      for (const basis of Object.keys(g.fortsetzung)) if (!basen.has(basis)) delete g.fortsetzung[basis];

      suchschleife: for (const frisch of suchen) {
        const basis = suchBasis(frisch);
        const alt = g.fortsetzung[basis];
        let suche = alt?.suche ?? frisch;
        let seite: string | null = alt?.seite ?? null;
        const seit = alt?.seit ?? jetzt.getTime();
        if (alt) kettenBeginn = Math.min(kettenBeginn ?? alt.seit, alt.seit);
        // Stand der Suche: vor jeder Seite gemerkt, damit ein Abbruch (Budget, Zeit, Fehler) dort fortsetzt.
        const merke = (marke: string | null) => {
          if (marke) g.fortsetzung[basis] = { suche, seite: marke, seit, am: jetzt.getTime() };
          else delete g.fortsetzung[basis];
        };
        for (let s = 0; s < grenzen.seitenJeSuche; s++) {
          merke(seite);
          let treffer: Awaited<ReturnType<typeof sucheNachrichten>>;
          try {
            treffer = await sucheNachrichten(token, suche, seite);
          } catch (fehler) {
            // Gemerkte Seitenmarke gilt bei Google nicht mehr (400): diese Suche von vorn.
            if (!(alt && s === 0 && fehler instanceof GoogleAbgelehntFehler && !fehler.ursache && fehler.status === 400)) throw fehler;
            suche = frisch;
            seite = null;
            merke(null);
            treffer = await sucheNachrichten(token, suche, null);
          }
          const vorhanden = new Set(
            (await db.email.findMany({ where: { gmailId: { in: treffer.ids } }, select: { gmailId: true } })).map((e) => e.gmailId),
          );
          for (const id of treffer.ids) {
            if (vorhanden.has(id)) {
              e.vorhanden++;
              continue;
            }
            // Gemerkt (nicht lesbar bzw. nicht passend): ohne Abruf und ohne Budget übergehen.
            if (Object.hasOwn(g.uebersprungen, id) || Object.hasOwn(g.nichtPassend, id)) continue;
            if (budget <= 0 || Date.now() - beginn > MAX_LAUF_MS) {
              e.vollstaendig = false;
              break suchschleife;
            }
            budget--;
            let gespeichert: Awaited<ReturnType<typeof speichereNachricht>> | "nichtPassend";
            try {
              const n = werteNachrichtAus(await leseNachricht(token, id));
              // Doppelte Sicherung: nur speichern, was wirklich zu einer hinterlegten Adresse passt.
              const beteiligte = [n.vonAdresse, ...n.an.map((a) => a.adresse), ...n.cc.map((a) => a.adresse)];
              if (!beteiligte.some((a) => a && passtAufListe(a, liste))) gespeichert = "nichtPassend";
              else {
                const zuordnung = ordneZu(
                  { vonAdresse: n.vonAdresse, an: n.an.map((a) => a.adresse), cc: n.cc.map((a) => a.adresse), datum: n.datum },
                  zuordnungsDaten,
                );
                gespeichert = await speichereNachricht(n, zuordnung, (anhangId) => leseAnhang(token, id, anhangId), v.nutzerId, sicht);
              }
            } catch (fehler) {
              const grund = grundEinzelnerAblehnung(fehler);
              if (!grund) throw fehler;
              folge.push({ id, grund });
              if (folge.length >= MAX_UEBERSPRUNGEN_FOLGE) {
                // Wohl eine Störung des ganzen Postfachs: diese Nachrichten nicht merken, Lauf endet mit dem Fehler.
                folge = [];
                throw fehler;
              }
              continue;
            }
            uebernimmFolge();
            if (gespeichert === "nichtPassend") {
              e.nichtPassend++;
              merkeNichtPassend(g, id, jetzt.getTime());
              continue;
            }
            if (gespeichert.neu) e.neu++;
            else e.vorhanden++;
            e.anhaengeUebersprungen += gespeichert.uebersprungen.length;
            e.bilderUebersprungen += gespeichert.bilder;
            e.anhaengeDoppelt += gespeichert.doppelt;
          }
          if (!treffer.weiter) {
            merke(null);
            break;
          }
          seite = treffer.weiter;
          if (s === grenzen.seitenJeSuche - 1) {
            // Seitengrenze: der nächste Lauf setzt hier fort.
            merke(seite);
            e.vollstaendig = false;
          }
        }
      }
    }

    uebernimmFolge();
    await db.$transaction(async (tx) => {
      await tx.gmailVerbindung.update({
        where: { id: v.id },
        data: {
          letzterAbrufAm: jetzt,
          letzterFehler: null,
          letztesErgebnis: e as unknown as Prisma.InputJsonValue,
          abrufGedaechtnis: gedaechtnisAlsJson(g) as unknown as Prisma.InputJsonValue,
          // Endete eine fortgesetzte Kette, gilt als vollständig abgerufen erst ab ihrem Beginn.
          ...(e.vollstaendig
            ? { erledigteAdressen: adressen, letzterVollstaendigerAbrufAm: kettenBeginn === null ? jetzt : new Date(Math.min(kettenBeginn, jetzt.getTime())) }
            : {}),
        },
      });
      await protokolliere(tx, v, e);
    });
    return { art: "fertig", ergebnis: e };
  } catch (fehler) {
    uebernimmFolge();
    // Ratenbegrenzung: fester Text statt der Meldung von Google.
    const text =
      fehler instanceof GoogleNichtErreichbarFehler && fehler.ursache === "ratenbegrenzung"
        ? RATENBEGRENZUNG_TEXT
        : meldung(fehler, [refreshToken, accessToken]);
    if (fehler instanceof GoogleTokenUngueltigFehler) {
      await db.gmailVerbindung.update({ where: { id: v.id }, data: { neuVerbindenNoetig: true, letzterFehler: text } });
      return { art: "uebersprungen", grund: "neu verbinden nötig" };
    }
    // Teilfortschritt: Gespeichertes steht im Ergebnis (unvollständig); der nächste Lauf macht weiter, schon
    // Gespeichertes erkennt er. Ohne Fortschritt bleibt das Ergebnis des vorigen Laufs.
    const teil =
      ergebnis && ergebnis.neu + ergebnis.vorhanden + ergebnis.nichtPassend + ergebnis.nachrichtenUebersprungen > 0
        ? { ...ergebnis, vollstaendig: false }
        : null;
    await db.$transaction(async (tx) => {
      await tx.gmailVerbindung.update({
        where: { id: v.id },
        data: {
          letzterFehler: text,
          abrufGedaechtnis: gedaechtnisAlsJson(gedaechtnis) as unknown as Prisma.InputJsonValue,
          ...(teil ? { letzterAbrufAm: jetzt, letztesErgebnis: teil as unknown as Prisma.InputJsonValue } : {}),
        },
      });
      if (teil) await protokolliere(tx, v, teil);
    });
    if (fehler instanceof GoogleNichtErreichbarFehler) throw new ZurueckstellenFehler(text);
    if (fehler instanceof GoogleAbgelehntFehler || fehler instanceof EndgueltigerFehler) throw new EndgueltigerFehler(text);
    throw new Error(text);
  } finally {
    await db.gmailVerbindung.updateMany({ where: { id: v.id }, data: { abrufLaeuftBis: null } });
  }
}
