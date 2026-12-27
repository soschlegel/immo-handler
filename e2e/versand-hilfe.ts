// Ausgangslage für die Schritte „Dokumente per E-Mail“ (Paket „pdfversand“): Haus mit Eigentümer, Versandweg auf den nachgestellten SMTP-Server,
// Einheit mit zwei Mietern und Hausverwaltung, ohne Umweg über die Oberfläche. Danach ist der Versandweg wieder weg (der Schritt „E-Mail-Versand“ prüft
// auch den Zustand ohne Versandweg).

import { randomUUID } from "node:crypto";
import { leseMime } from "../src/server/mail/test-mime";
import { starteTestSmtp } from "../src/server/mail/test-smtp";
import { lauf } from "./grundlage";
import { inDatenbank } from "./hilfen";
import { leseZertifikat } from "./smtp-zertifikat";

export type Post = Awaited<ReturnType<typeof beginneVersand>>;

export async function beginneVersand(kennung: string) {
  const smtp = await starteTestSmtp({ zertifikat: leseZertifikat(), sicherheit: "TLS" });
  const ids = { eigentuemer: randomUUID(), objekt: randomUUID(), wohnung: randomUUID(), mv: randomUUID(), hausverwaltung: randomUUID() };
  const k = `${kennung}${lauf}`;
  const adressen = { mia: `mia-${k}@example.com`.toLowerCase(), max: `max-${k}@example.com`.toLowerCase(), hv: `hv-${k}@example.com`.toLowerCase() };
  await inDatenbank([
    ['INSERT INTO "Eigentuemer" (id, name, anschrift, "geaendertAm") VALUES ($1, $2, $3, now())', [ids.eigentuemer, `Olga Oben ${k}`, "Musterweg 1\n12345 Musterstadt"]],
    ['INSERT INTO "Versandweg" (id, "eigentuemerId", bezeichnung, art, "smtpHost", "smtpPort", "smtpSicherheit", "smtpAdresse", "smtpEigenesNetz", "geaendertAm") VALUES ($1, $2, $3, \'SMTP\', $4, $5, \'TLS\', $6, true, now())', [randomUUID(), ids.eigentuemer, "SMTP Verwaltung", "localhost", smtp.port, "verwaltung@example.com"]],
    ['INSERT INTO "Hausverwaltung" (id, name, email, "geaendertAm") VALUES ($1, $2, $3, now())', [ids.hausverwaltung, `HV ${k}`, adressen.hv]],
    ['INSERT INTO "Wohnobjekt" (id, name, strasse, plz, ort, "hausverwaltungId", "geaendertAm") VALUES ($1, $2, $3, $4, $5, $6, now())', [ids.objekt, `Posthaus ${k}`, "Musterweg 2", "12345", "Musterstadt", ids.hausverwaltung]],
    ['INSERT INTO "Eigentumsanteil" (id, "eigentuemerId", "wohnobjektId", "anteilProzent") VALUES ($1, $2, $3, 100)', [randomUUID(), ids.eigentuemer, ids.objekt]],
    ['INSERT INTO "Wohnung" (id, "wohnobjektId", bezeichnung, "geaendertAm") VALUES ($1, $2, $3, now())', [ids.wohnung, ids.objekt, `PV ${k}`]],
    ['INSERT INTO "Mietverhaeltnis" (id, "wohnungId", beginn, "kaltmieteCent", "geaendertAm") VALUES ($1, $2, \'2024-01-01\', 50000, now())', [ids.mv, ids.wohnung]],
    ['INSERT INTO "Mieter" (id, "mietverhaeltnisId", name, email, "geaendertAm") VALUES ($1, $2, $3, $4, now()), ($5, $2, $6, $7, now())', [randomUUID(), ids.mv, `Mia Post${k}`, adressen.mia, randomUUID(), `Max Post${k}`, adressen.max]],
  ]);
  return {
    ids,
    adressen,
    einheit: `PV ${k}`,
    /** was der Server angenommen hat */
    mails: () => smtp.zustand.mails.map((m) => ({ an: m.an, ...leseMime(m.roh) })),
    beenden: async () => {
      await inDatenbank([['DELETE FROM "Versandweg" WHERE "eigentuemerId" = $1', [ids.eigentuemer]]]);
      await smtp.schliessen();
    },
  };
}
