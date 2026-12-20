import { getDb } from "@teatime/db";
import { sql } from "drizzle-orm";

export async function GET() {
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ ok: true, role: "web" });
  } catch {
    return Response.json({ ok: false, role: "web" }, { status: 503 });
  }
}
