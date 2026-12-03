import { list } from "@/lib/flashpoint/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ surveys: await list() });
  } catch (err) {
    return Response.json(
      { surveys: [], error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
