import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import { DruckVorbereitung } from "@/components/rahmen/druck-vorbereitung";
import { KlickNachholen } from "@/components/rahmen/klick-nachholen";
import { SwRegistrierung } from "@/components/rahmen/sw-registrierung";
import { ThemaSkript } from "@/components/rahmen/thema-skript";
import { Rueckmeldungen } from "@/components/ui/rueckmeldung";
import "./globals.css";

// Inter (SIL OFL, siehe schriften/LICENSE-Inter.txt) liegt im Repo; kein Abruf zur Laufzeit.
const inter = localFont({
  src: "./schriften/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Immobilienverwaltung", template: "%s · Immobilienverwaltung" },
  description: "Verwaltung eigener Wohnobjekte, Einheiten, Mietverhältnisse und Abrechnungen.",
  // Installierbare App (Paket „App-Installation“): Manifest aus src/app/manifest.ts, Icon für iPhone/iPad aus apple-icon.png.
  appleWebApp: { capable: true, title: "Immobilien", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafbfc" },
    { media: "(prefers-color-scheme: dark)", color: "#16181d" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Nonce der Content-Security-Policy dieser Anfrage (src/proxy.ts). Das Lesen der Kopfzeilen macht alle Seiten
  // dynamisch — nötig, weil jede Antwort eine eigene Nonce braucht (Next.js setzt sie dann auch an seine Skripte).
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="de" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Farbschema vor dem ersten Zeichnen (src/components/rahmen/thema-skript.tsx) */}
        <ThemaSkript nonce={nonce} />
        {/* Klicks vor der Hydrierung merken (src/lib/klick-nachholen.ts) */}
        <KlickNachholen nonce={nonce} />
      </head>
      <body className="min-h-full font-sans text-[15px] leading-relaxed">
        {children}
        <SwRegistrierung />
        <DruckVorbereitung />
        <Rueckmeldungen />
      </body>
    </html>
  );
}
