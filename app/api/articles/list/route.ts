import { listArticles } from "@/lib/newsroom/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ articles: await listArticles() });
  } catch (err) {
    return Response.json(
      { articles: [], error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
