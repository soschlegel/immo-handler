// Versandvermerk an einem Dokument (Paket „mailversand“): wann, von wem, an wen, über welchen Weg. Reine Funktionen.

import { MAIL_STATUS_TEXT, MAIL_WEG_TEXT, type MailStatus, type MailWeg } from "./regeln";

/** Einfache Werte, damit der Vermerk an Client-Komponenten gehen kann. */
export interface MailVermerk {
  mailId: string;
  /** Zustand (`mailZustand`), nie „ENTWURF“ */
  zustand: MailStatus;
  /** Zeitpunkt, fertig formatiert */
  am: string;
  /** derselbe Tag für ein Datumsfeld, „JJJJ-MM-TT“ (Ortszeit) */
  tag: string;
  an: string[];
  weg: MailWeg | null;
  von: string | null;
}

/** „per E-Mail gesendet am 26.12.2026, 10:15 an a@example.com (von Anna Admin, SMTP)“ */
export function vermerkText(v: MailVermerk): string {
  const zusatz = [v.von && `von ${v.von}`, v.weg && MAIL_WEG_TEXT[v.weg]].filter(Boolean).join(", ");
  const stand = v.zustand === "GESENDET" ? "per E-Mail gesendet am" : `E-Mail ${MAIL_STATUS_TEXT[v.zustand]}:`;
  return `${stand} ${v.am} an ${v.an.join(", ")}${zusatz ? ` (${zusatz})` : ""}`;
}
