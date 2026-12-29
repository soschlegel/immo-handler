// Leichte Prüfung einer E-Mail-Adresse in Stammdaten und Mietvertrag (Formular und Dienste). Empfänger ausgehender E-Mails prüft strenger
// `istMailAdresse` (src/lib/mail/regeln.ts).

export const MELDUNG_EMAIL = "Bitte eine gültige E-Mail-Adresse angeben.";

export const istEmailForm = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
