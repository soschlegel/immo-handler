// Baut die MIME-Nachricht für beide Versandwege (Paket „mailversand“) mit dem MailComposer von nodemailer: text/plain in UTF-8, kein HTML,
// Anhänge als Daten. Gmail bekommt sie als `raw`, SMTP als fertige Nachricht – was in der Vorschau steht, ist auf beiden Wegen dasselbe.
//
// Dateien und Adressen lädt nodemailer nie selbst (`disableFileAccess`, `disableUrlAccess`); Anhänge kommen als Buffer. Steuerzeichen in
// Kopfzeilen lehnt schon der Dienst ab, hier noch einmal: Eine eingeschleuste Zeile („Bcc: …“) darf auf keinem Weg entstehen.

import { randomUUID } from "node:crypto";
import MailComposer from "nodemailer/lib/mail-composer";
import { hatSteuerzeichen, istMailAdresse, leseKennungen } from "@/lib/mail/regeln";

export interface MailNachricht {
  absender: { name: string | null; adresse: string };
  antwortAn: string | null;
  an: string[];
  betreff: string;
  text: string;
  anhaenge: { name: string; mimeTyp: string; inhalt: Buffer }[];
  messageId: string;
  inReplyTo: string | null;
  referenzen: string | null;
  datum: Date;
}

/** Message-ID mit der Domain des Absenders; zufällig, ohne Hinweis auf Server oder Inhalt. */
export function neueMessageId(absenderAdresse: string): string {
  return `<${randomUUID()}@${absenderAdresse.split("@")[1]}>`;
}

export async function baueMime(n: MailNachricht): Promise<Buffer> {
  const adressen = [n.absender.adresse, ...n.an, ...(n.antwortAn ? [n.antwortAn] : [])];
  if (n.an.length === 0 || !adressen.every(istMailAdresse)) throw new Error("Ungültige Adresse in der Nachricht.");
  if ([n.betreff, n.absender.name ?? "", ...n.anhaenge.map((a) => a.name)].some(hatSteuerzeichen)) throw new Error("Steuerzeichen in einer Kopfzeile.");
  for (const kopf of [n.messageId, n.inReplyTo, n.referenzen]) {
    if (kopf !== null && leseKennungen(kopf).join(" ") !== kopf) throw new Error("Ungültige Kennung in einer Kopfzeile.");
  }
  return new MailComposer({
    from: { name: n.absender.name ?? "", address: n.absender.adresse },
    to: n.an.map((address) => ({ name: "", address })),
    ...(n.antwortAn ? { replyTo: { name: "", address: n.antwortAn } } : {}),
    subject: n.betreff,
    text: n.text,
    date: n.datum,
    messageId: n.messageId,
    ...(n.inReplyTo ? { inReplyTo: n.inReplyTo } : {}),
    ...(n.referenzen ? { references: n.referenzen } : {}),
    attachments: n.anhaenge.map((a) => ({ filename: a.name, contentType: a.mimeTyp, content: a.inhalt, contentDisposition: "attachment" as const })),
    disableFileAccess: true,
    disableUrlAccess: true,
  })
    .compile()
    .build();
}
