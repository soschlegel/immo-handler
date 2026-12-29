import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { type DefaultSession } from "next-auth";
import type { Provider } from "next-auth/providers";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import { istEingangFuerMieter, mieterwegeHier } from "@/lib/mieter-eingang";
import type { Rolle } from "@/server/access/regeln";
import { freischaltungFuer, rolleAbgleichen } from "@/server/anmeldung/abgleich";
import { gitHubProfil, verifizierteAdresse } from "@/server/anmeldung/anbieter-profil";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { merkeAnmeldung } from "@/server/anmeldung/sitzung";
import { db } from "@/server/db";
import { anbieterKonfiguriert } from "@/server/umgebung";

declare module "next-auth" {
  interface Session {
    user: { id: string; rolle: Rolle } & DefaultSession["user"];
  }
}

/**
 * GitHub liefert die Profil-Adresse ohne Verifizierungsangabe. Deshalb immer die Adressliste
 * abrufen und nur die primäre, verifizierte Adresse übernehmen (src/server/anmeldung/anbieter-profil.ts,
 * mit Zeitlimit je Abruf; ein Fehler bricht die Anmeldung mit Meldung auf /anmelden ab).
 */
function gitHubAnbieter(): Provider {
  return GitHub({
    allowDangerousEmailAccountLinking: true,
    userinfo: {
      url: "https://api.github.com/user",
      async request({ tokens }: { tokens: { access_token?: string } }) {
        return gitHubProfil(tokens.access_token);
      },
    },
  });
}

function anbieter(): Provider[] {
  // Eingang für Mieter: GitHub und Google sind Anmeldewege der Verwaltung und dort aus, auch wenn die Variablen gesetzt wären.
  if (istEingangFuerMieter()) return [];
  const liste: Provider[] = [];
  if (anbieterKonfiguriert("GITHUB")) liste.push(gitHubAnbieter());
  if (anbieterKonfiguriert("GOOGLE")) liste.push(Google({ allowDangerousEmailAccountLinking: true }));
  return liste;
}

/** Angaben der Anbieter für die Anmeldeseite (ohne Geheimnisse). */
export function aktiveAnbieter(): { id: "github" | "google"; name: string }[] {
  if (istEingangFuerMieter()) return [];
  const liste: { id: "github" | "google"; name: string }[] = [];
  if (anbieterKonfiguriert("GITHUB")) liste.push({ id: "github", name: "GitHub" });
  if (anbieterKonfiguriert("GOOGLE")) liste.push({ id: "google", name: "Google" });
  return liste;
}

// Als Funktion, damit Anbieter und Umgebung zur Laufzeit gelesen werden (nicht beim Build).
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  adapter: PrismaAdapter(db),
  session: { strategy: "database", maxAge: 30 * 24 * 60 * 60 },
  providers: anbieter(),
  pages: { signIn: "/anmelden", error: "/anmelden" },
  callbacks: {
    async signIn({ user, account, profile }) {
      // Nur OAuth-Anmeldungen laufen hier durch; die Test-Anmeldung legt Sitzungen selbst an.
      if (!account || (account.type !== "oauth" && account.type !== "oidc")) return false;
      // Nur eine beim Anbieter verifizierte Adresse zählt (Google: email_verified im ID-Token, GitHub: primäre,
      // verifizierte Adresse) — und nur, wenn sie die Adresse des Nutzers ist. Läuft vor der Kontoverknüpfung
      // über gleiche E-Mail (Auth.js ruft signIn vor dem Anlegen bzw. Verknüpfen auf).
      const adresse = verifizierteAdresse(profile, user.email);
      const ergebnis = await freischaltungFuer(adresse ?? user.email, adresse !== null);
      // Mit gesetzter Mieter-Adresse sagt die Verwaltung bei Mieter-Konten dasselbe wie bei unbekannten Adressen.
      if (!ergebnis.erlaubt) return `/anmelden?fehler=${ergebnis.grund === "mieter-konto" && !mieterwegeHier() ? "nicht-freigeschaltet" : ergebnis.grund}`;
      user.email = ergebnis.email;
      await rolleAbgleichen(ergebnis);
      return true;
    },
    session({ session, user }) {
      const rolle = (user as { rolle?: Rolle }).rolle ?? "VIEWER";
      session.user = { ...session.user, id: user.id, rolle };
      return session;
    },
  },
  events: {
    // Nach jeder erfolgreichen OAuth-Anmeldung („Letzte Anmeldung“ in den Einstellungen).
    async signIn({ user }) {
      if (user.id) await merkeAnmeldung(db, user.id);
    },
    // Neu angelegte Nutzer bekommen sofort die freigeschaltete Rolle (Standard wäre VIEWER).
    async createUser({ user }) {
      if (!user.email) return;
      const ergebnis = await freischaltungFuer(normalisiereEmail(user.email), true);
      if (ergebnis.erlaubt) await rolleAbgleichen(ergebnis);
    },
  },
}));
