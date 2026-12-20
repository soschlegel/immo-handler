import { bearbeiteUpload, uploadMethodeNichtErlaubt } from "@/server/schnittstellen/upload-route";

// Upload-Adresse aus `anfordern_dokument_upload`: PUT /api/mcp/upload/<token> mit dem Dateiinhalt als Rumpf. Ohne
// Sitzung und ohne Bearer – das einmalige Token ist die Berechtigung (src/server/schnittstellen/upload-route.ts).
// /api/ braucht keine Anmeldung im Proxy und bekommt keine Seiten-CSP, aber die festen Sicherheits-Kopfzeilen.
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

export async function PUT(request: Request, { params }: Ctx): Promise<Response> {
  const { token } = await params;
  return bearbeiteUpload(request, token);
}

export async function GET(): Promise<Response> {
  return uploadMethodeNichtErlaubt();
}
export const POST = GET;
export const PATCH = GET;
export const DELETE = GET;
export const OPTIONS = GET;
