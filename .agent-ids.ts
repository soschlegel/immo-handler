import "dotenv/config";
import { db } from "./src/server/db";
const o = await db.wohnobjekt.findFirst({ where: { name: "ETW Gartenstraße" }, select: { id: true, szenarien: { where: { hauptszenario: true }, select: { id: true } } } });
const b = await db.besichtigung.findFirst({ where: { wohnobjektId: o?.id }, select: { id: true } });
const v = await db.auslesevorschlag.findMany({ where: { wohnobjektId: o?.id }, select: { id: true, art: true, status: true } });
console.log(JSON.stringify({ o, b, v }));
process.exit(0);
