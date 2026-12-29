import { redirect } from "next/navigation";

/** Startseite des Eingangs für Mieter: In der vollen App liegt unter „/“ die Verwaltung; hier geht es immer in den Mieterbereich (und von dort, ohne Sitzung, zur Anmeldung). */
export default function StartSeite() {
  redirect("/mein");
}
