/** „Name“ aus „Name <adresse>“, sonst die Angabe selbst. */
export function absenderAnzeige(von: string): string {
  const m = /^\s*"?([^"<]*?)"?\s*<[^>]*>\s*$/.exec(von);
  return (m && m[1].trim()) || von.replace(/^<|>$/g, "") || "(unbekannt)";
}
