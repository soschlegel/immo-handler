/** Vorschläge für „Raum oder Bereich“: die üblichen Räume wie im Übergabeprotokoll und Bereiche am Haus; frei überschreibbar. */
export const RAEUME = ["Küche", "Bad", "Flur", "Wohnzimmer", "Schlafzimmer", "Balkon", "Keller", "Treppenhaus", "Dach", "Garage / Stellplatz", "Außenanlage"];

export function RaumVorschlaege({ id }: { id: string }) {
  return (
    <datalist id={id}>
      {RAEUME.map((r) => (
        <option key={r} value={r} />
      ))}
    </datalist>
  );
}
