import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SwRegistrierung } from "@/components/rahmen/sw-registrierung";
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEMA_SKRIPT }} />
      </head>
      <body className="min-h-full font-sans text-[15px] leading-relaxed">
        {children}
        <SwRegistrierung />
      </body>
    </html>
  );
}
