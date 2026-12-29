// Begrenzung der Anfragen je API-Key (REST und MCP); der Zähler selbst steht in src/server/begrenzung.ts.

import { ANFRAGEN_JE_MINUTE, Begrenzung } from "@/server/begrenzung";

export { ANFRAGEN_JE_MINUTE, Begrenzung };

const globalFuerBegrenzung = globalThis as unknown as { immoBegrenzung?: Begrenzung };

/** Gemeinsame Begrenzung des Prozesses (überlebt Hot Reload in der Entwicklung). */
export const keyBegrenzung = (globalFuerBegrenzung.immoBegrenzung ??= new Begrenzung());
