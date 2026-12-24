import { Abzeichen } from "@/components/ui/abzeichen";

/**
 * Kennzeichen „steuerrelevant“ an Buchungen, überall gleich (Paket „optik“): steuerrelevant gefüllt in der Akzentfarbe,
 * nicht steuerrelevant neutral grau. Kein Rot oder Grün (das heißt Ausgabe und Einnahme); der Text sagt es immer dazu.
 */
export function SteuerrelevantAbzeichen({ relevant, className }: { relevant: boolean; className?: string }) {
  return (
    <Abzeichen ton={relevant ? "gefuellt" : "neutral"} className={className} title={relevant ? "Zählt im Steuer-Report" : "Zählt nicht im Steuer-Report"} data-steuerrelevant={relevant ? "ja" : "nein"}>
      {relevant ? "steuerrelevant" : "nicht steuerrelevant"}
    </Abzeichen>
  );
}
