// Läuft einmal beim Start des Servers (nicht beim Build).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./instrumentation-node");
}
