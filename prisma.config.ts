import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Für `prisma generate` wird keine Verbindung gebraucht; Platzhalter, falls nicht gesetzt.
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/ungesetzt" },
});
