import type { MailStatus } from "@/lib/mail/regeln";

export const MAIL_TON: Record<MailStatus, "neutral" | "akzent" | "erfolg" | "fehler" | "warnung"> = { ENTWURF: "neutral", WIRD_GESENDET: "akzent", GESENDET: "erfolg", FEHLGESCHLAGEN: "fehler", UNKLAR: "warnung" };
/** kurz fürs Abzeichen */
export const MAIL_STAND: Record<MailStatus, string> = { ENTWURF: "Entwurf", WIRD_GESENDET: "wird gesendet", GESENDET: "gesendet", FEHLGESCHLAGEN: "nicht gesendet", UNKLAR: "unklar" };
