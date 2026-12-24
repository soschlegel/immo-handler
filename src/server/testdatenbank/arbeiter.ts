// Setup-Datei des Vitest-Projekts „datenbank“, läuft vor jeder Testdatei und vor deren Importen: lenkt DATABASE_URL und
// DATABASE_URL_TEST auf die Datenbank dieses Arbeiters (angelegt in global.ts). Ohne Test-Datenbank bleibt alles leer.

import { arbeiterName, mitDatenbank, vorlagenName } from "./name";

const url = process.env.DATABASE_URL_TEST;
const vorlage = vorlagenName(url);
if (url && vorlage) {
  const nummer = Number(process.env.VITEST_POOL_ID);
  if (!Number.isInteger(nummer) || nummer < 1) throw new Error("VITEST_POOL_ID fehlt; ohne sie ist keine eigene Datenbank möglich.");
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST = mitDatenbank(url, arbeiterName(vorlage, nummer));
}
