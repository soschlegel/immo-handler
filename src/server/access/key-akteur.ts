import { pruefeApiKey } from "@/server/dienste/api-keys";
import { keyBegrenzung } from "@/server/schnittstellen/begrenzung";
import { keyAusKopf } from "@/server/schnittstellen/key-format";
import { NichtAngemeldetFehler, ZuVieleAnfragenFehler } from "./fehler";
import type { Akteur } from "./regeln";

/** Immer dieselbe Meldung, egal ob Key fehlt, unbekannt, widerrufen oder abgelaufen ist. */
export const KEY_UNGUELTIG = "API-Key fehlt oder ist ungültig.";

/**
 * Akteur für REST- und MCP-Routen: ausschließlich aus `Authorization: Bearer <key>`.
 * Ein mitgeschicktes Sitzungs-Cookie wird nicht beachtet. Wirft 401 bzw. 429 (Begrenzung je Key).
 */
export async function verlangeKeyAkteur(request: Request): Promise<Akteur> {
  const key = keyAusKopf(request.headers.get("authorization"));
  const akteur = key ? await pruefeApiKey(key) : null;
  if (!akteur || akteur.art !== "key") throw new NichtAngemeldetFehler(KEY_UNGUELTIG);
  const begrenzung = keyBegrenzung.pruefe(akteur.keyPraefix);
  if (!begrenzung.erlaubt) throw new ZuVieleAnfragenFehler(begrenzung.wartenSekunden);
  return akteur;
}
