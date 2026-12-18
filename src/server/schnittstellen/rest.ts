// REST /api/v1: gemeinsame Abläufe der Route-Handler. Akteur nur aus dem Bearer-Key, Fehlerform über
// `antwort.ts`, Fachlogik ausschließlich in den Diensten (über ARTEN).

import { fehlerAntwort } from "@/server/access/antwort";
import { EingabeFehler, NichtAngemeldetFehler, NichtGefundenFehler, ZugriffsFehler } from "@/server/access/fehler";
import { verlangeKeyAkteur } from "@/server/access/key-akteur";
import type { Akteur } from "@/server/access/regeln";
import { findeArt, type Art, type Filter } from "./arten";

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
export function nichtErlaubt(erlaubt: string): () => Promise<Response> {
  return async () =>
    Response.json(
      { fehler: "Diese Methode wird nicht unterstützt. Löschen ist über die API nicht möglich." },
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
  const filter: Filter = {};
  const fehler: Record<string, string> = {};
  for (const [name, wert] of parameter) {
    const def = art.filter.find((f) => f.name === name);
    if (!def) fehler[name] = "Unbekannter Filter.";
    else if (def.typ === "boolean") {
      if (wert === "true" || wert === "false") filter[name] = wert === "true";
      else fehler[name] = "Bitte true oder false angeben.";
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
    if (!a.anlegen) throw new NurLesenFehler();
    const neu = (await a.anlegen(akteur, await leseJson(request))) as { id: string };
    return antwort(neu, 201, { Location: `/api/v1/${a.name}/${neu.id}` });
  }),
};

export const einzelObjekt = {
  GET: mitKey<ArtIdParam>(async (_request, akteur, { art, id }) => antwort(await verlangeArt(art).hole(akteur, id))),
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
