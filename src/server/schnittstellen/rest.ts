// REST /api/v1: gemeinsame Abläufe der Route-Handler. Akteur nur aus dem Bearer-Key, Fehlerform über
// `antwort.ts`, Fachlogik ausschließlich in den Diensten (über ARTEN).

import { fehlerAntwort } from "@/server/access/antwort";
import { EingabeFehler, NichtAngemeldetFehler, NichtGefundenFehler, ZugriffsFehler } from "@/server/access/fehler";
import { verlangeKeyAkteur } from "@/server/access/key-akteur";
import type { Akteur } from "@/server/access/regeln";
import { filterDefs, findeArt, type Art, type Filter, type FilterDef, type Unterpfad } from "./arten";

const MAX_KOERPER_BYTES = 1_000_000;
const OHNE_CACHE = { "Cache-Control": "no-store" };

function antwort(daten: unknown, status = 200, kopf: Record<string, string> = {}): Response {
  return Response.json({ daten }, { status, headers: { ...OHNE_CACHE, ...kopf } });
}

/** Fehler → JSON-Antwort; 401 mit `WWW-Authenticate`, damit Programme den Bearer-Key erkennen. */
export function apiFehler(fehler: unknown): Response {
  const r = fehlerAntwort(fehler);
  r.headers.set("Cache-Control", "no-store");
  if (fehler instanceof NichtAngemeldetFehler) r.headers.set("WWW-Authenticate", 'Bearer realm="immo"');
  return r;
}

/** Route-Handler mit Key-Akteur: prüft den Key vor allem anderen, setzt Fehler um. */
export function mitKey<P>(
  handler: (request: Request, akteur: Akteur, params: P) => Promise<Response>,
): (request: Request, ctx: { params: Promise<P> }) => Promise<Response> {
  return async (request, ctx) => {
    try {
      const akteur = await verlangeKeyAkteur(request);
      return await handler(request, akteur, await ctx.params);
    } catch (fehler) {
      return apiFehler(fehler);
    }
  };
}

/** 405 für nicht angebotene Methoden (kein DELETE über die API). */
export function nichtErlaubt(erlaubt: string, meldung = "Diese Methode wird nicht unterstützt. Löschen ist über die API nicht möglich."): () => Promise<Response> {
  return async () =>
    Response.json(
      { fehler: meldung },
      { status: 405, headers: { Allow: erlaubt, ...OHNE_CACHE } },
    );
}

function verlangeArt(name: string): Art {
  const art = findeArt(name);
  if (!art) throw new NichtGefundenFehler("Diesen Endpunkt gibt es nicht.");
  return art;
}

/** Abfrageparameter → Filter der Art; Unbekanntes ist ein Fehler. */
export function leseFilter(art: Art, parameter: URLSearchParams): Filter {
  return leseParameter(filterDefs(art), parameter);
}

/** Abfrageparameter → Werte nach den Definitionen (boolean: true/false/1/0, zahl: ganze Zahl ≥ 0). */
export function leseParameter(defs: FilterDef[], parameter: URLSearchParams): Filter {
  const filter: Filter = {};
  const fehler: Record<string, string> = {};
  for (const [name, wert] of parameter) {
    const def = defs.find((f) => f.name === name);
    if (!def) fehler[name] = "Unbekannter Filter.";
    else if (def.typ === "boolean") {
      if (["true", "false", "1", "0"].includes(wert)) filter[name] = wert === "true" || wert === "1";
      else fehler[name] = "Bitte true oder false angeben.";
    } else if (def.typ === "zahl") {
      if (/^\d{1,9}$/.test(wert.trim())) filter[name] = Number(wert.trim());
      else fehler[name] = "Bitte eine ganze Zahl ≥ 0 angeben.";
    } else if (wert.trim()) filter[name] = wert.trim();
    else fehler[name] = def.typ === "id" ? "Bitte eine Id angeben." : "Bitte einen Wert angeben.";
  }
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler);
  return filter;
}

async function leseJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_KOERPER_BYTES) throw new EingabeFehler({ _: "Die Anfrage ist zu groß." }, "Die Anfrage ist zu groß.");
  try {
    return JSON.parse(text);
  } catch {
    throw new EingabeFehler({ _: "Ungültiges JSON." }, "Ungültiges JSON.");
  }
}

/** 403 für Arten, die nur lesbar sind (z. B. E-Mails). */
class NurLesenFehler extends ZugriffsFehler {
  constructor() {
    super("Diese Daten sind über die API nur lesbar.", 403);
  }
}

type ArtParam = { art: string };
type ArtIdParam = { art: string; id: string };

export const listeOderAnlegen = {
  GET: mitKey<ArtParam>(async (request, akteur, { art }) => {
    const a = verlangeArt(art);
    const liste = await a.liste(akteur, leseFilter(a, new URL(request.url).searchParams));
    return antwort(liste);
  }),
  POST: mitKey<ArtParam>(async (request, akteur, { art }) => {
    const a = verlangeArt(art);
    let neu: { id: string };
    if (a.anlegenAusAnfrage) neu = (await a.anlegenAusAnfrage(akteur, request)) as { id: string };
    else if (a.anlegen) neu = (await a.anlegen(akteur, await leseJson(request))) as { id: string };
    else throw new NurLesenFehler();
    return antwort(neu, 201, { Location: `/api/v1/${a.name}/${neu.id}` });
  }),
};

export const einzelObjekt = {
  GET: mitKey<ArtIdParam>(async (request, akteur, { art, id }) => {
    const a = verlangeArt(art);
    const optionen = a.holeOptionen ? leseParameter(a.holeOptionen, new URL(request.url).searchParams) : {};
    return antwort(await a.hole(akteur, id, optionen));
  }),
  PATCH: mitKey<ArtIdParam>(async (request, akteur, { art, id }) => {
    const a = verlangeArt(art);
    if (!a.aendern) throw new NurLesenFehler();
    const koerper = await leseJson(request);
    if (typeof koerper !== "object" || koerper === null || Array.isArray(koerper)) {
      throw new EingabeFehler({ _: "Bitte ein JSON-Objekt senden." }, "Bitte ein JSON-Objekt senden.");
    }
    const { base_version: baseVersion, ...rest } = koerper as Record<string, unknown>;
    return antwort(await a.aendern(akteur, id, baseVersion, rest));
  }),
};

type UnterpfadParam = { art: string; id: string; unterpfad: string };
const UNTERPFAD_METHODEN = ["GET", "POST"] as const;

function verlangeUnterpfad(art: string, unterpfad: string): Unterpfad {
  const pfade = verlangeArt(art).unterpfade ?? {};
  if (!Object.hasOwn(pfade, unterpfad)) throw new NichtGefundenFehler("Diesen Endpunkt gibt es nicht.");
  return pfade[unterpfad];
}

/** /api/v1/{art}/{id}/{unterpfad}, z. B. Datei oder KI-Auswertung eines Dokuments. Nicht angebotene Methoden → 405. */
function unterpfadMethode(methode: (typeof UNTERPFAD_METHODEN)[number]) {
  return mitKey<UnterpfadParam>(async (request, akteur, { art, id, unterpfad }) => {
    const u = verlangeUnterpfad(art, unterpfad);
    const handler = u[methode];
    if (!handler) return nichtErlaubt(UNTERPFAD_METHODEN.filter((m) => u[m]).join(", "), `Diese Methode wird hier nicht unterstützt (erlaubt: ${UNTERPFAD_METHODEN.filter((m) => u[m]).join(", ")}).`)();
    return handler(akteur, id, request);
  });
}

export const unterpfad = {
  GET: unterpfadMethode("GET"),
  POST: unterpfadMethode("POST"),
  /** PATCH, PUT, DELETE: nach Key-Prüfung 405 (bzw. 404 für unbekannte Pfade). */
  andere: mitKey<UnterpfadParam>(async (_request, _akteur, { art, unterpfad: name }) => {
    const u = verlangeUnterpfad(art, name);
    return nichtErlaubt(UNTERPFAD_METHODEN.filter((m) => u[m]).join(", "), `Diese Methode wird hier nicht unterstützt (erlaubt: ${UNTERPFAD_METHODEN.filter((m) => u[m]).join(", ")}).`)();
  }),
};
