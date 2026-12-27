/** Das Bild auf weißem Grund wie auf Papier, auch im Dunkelmodus (Paket „unterschrift“). */
export function UnterschriftAnzeige({ bild, alt }: { bild: string; alt: string }) {
  return (
    <div className="flex max-w-sm items-center rounded-lg border border-rand bg-white p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- eingebettetes Bild ohne eigene Adresse */}
      <img src={bild} alt={alt} className="max-h-24 max-w-full object-contain" />
    </div>
  );
}
