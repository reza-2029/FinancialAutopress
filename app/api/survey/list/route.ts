import { denied } from "@/lib/guard";
import { list } from "@/lib/flashpoint/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const no = await denied(req);
  if (no) return no;
  try {
    return Response.json({ surveys: await list() });
  } catch (err) {
    return Response.json(
      { surveys: [], error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
