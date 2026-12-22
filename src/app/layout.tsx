import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import { SwRegistrierung } from "@/components/rahmen/sw-registrierung";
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
  description: "Verwaltung eigener Wohnungen, Mietverhältnisse und Abrechnungen.",
  // Installierbare App (Paket „App-Installation“): Manifest aus src/app/manifest.ts, Icon für iPhone/iPad aus apple-icon.png.
  appleWebApp: { capable: true, title: "Immobilien", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafbfc" },
    { media: "(prefers-color-scheme: dark)", color: "#16181d" },
  ],
};

// Setzt das Farbschema vor dem ersten Zeichnen, damit nichts aufblitzt.
const THEMA_SKRIPT = `(function(){try{var t=localStorage.getItem("thema");var d=t==="dunkel"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Nonce der Content-Security-Policy dieser Anfrage (src/proxy.ts). Das Lesen der Kopfzeilen macht alle Seiten
  // dynamisch — nötig, weil jede Antwort eine eigene Nonce braucht (Next.js setzt sie dann auch an seine Skripte).
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="de" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEMA_SKRIPT }} />
      </head>
      <body className="min-h-full font-sans text-[15px] leading-relaxed">
        {children}
        <SwRegistrierung />
        <Rueckmeldungen />
      </body>
    </html>
  );
}
