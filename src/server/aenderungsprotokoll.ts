import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Inhalt von CHANGELOG.md aus dem Arbeitsverzeichnis, oder null, wenn die Datei fehlt. */
export async function ladeAenderungsprotokoll(): Promise<string | null> {
  try {
    return await readFile(join(process.cwd(), "CHANGELOG.md"), "utf8");
  } catch {
    return null;
  }
}
