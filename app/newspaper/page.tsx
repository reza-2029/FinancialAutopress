import Markdown from "@/components/Markdown";
import { listArticles, type ArticleRecord } from "@/lib/newsroom/store";

export const dynamic = "force-dynamic";

function Masthead() {
  return (
    <header style={{ marginBottom: "2.5rem" }}>
      <h1 style={{ fontSize: "2.1rem", margin: 0, letterSpacing: "-.01em" }}>
        Bellwether
      </h1>
      <p style={{ color: "var(--muted)", margin: ".25rem 0 0", fontSize: ".9rem" }}>
        Every story below is built on a survey this publication ran. Nothing is
        commentary.
      </p>
    </header>
  );
}

function Piece({ a }: { a: ArticleRecord }) {
  return (
    <article
      style={{
        borderTop: "1px solid var(--line)",
        paddingTop: "2rem",
        marginTop: "2.5rem",
      }}
    >
      <h2 style={{ fontSize: "1.6rem", lineHeight: 1.25, margin: "0 0 .6rem" }}>
        {a.headline}
      </h2>

      {a.standfirst && (
        <p style={{ fontSize: "1.05rem", color: "var(--muted)", margin: "0 0 1rem" }}>
          {a.standfirst}
        </p>
      )}

      <p style={{ fontSize: ".8rem", color: "var(--muted)", margin: "0 0 1.5rem" }}>
        By the Bellwether Desk · {new Date(a.createdAt).toLocaleString()} ·{" "}
        written by {a.model}
      </p>

      {a.cohortFindings.length > 0 && (
        <div
          style={{
            border: "1px solid var(--line)",
            borderRadius: 8,
            padding: "1rem",
            background: "var(--panel)",
            margin: "0 0 1.5rem",
          }}
        >
          <div
            style={{
              fontSize: ".75rem",
              textTransform: "uppercase",
              letterSpacing: ".08em",
              color: "var(--muted)",
              marginBottom: ".6rem",
            }}
          >
            What each group said
          </div>
          {a.cohortFindings.map((f, i) => (
            <div key={i} style={{ marginBottom: ".4rem", fontSize: ".9rem" }}>
              <strong>{f.cohort}</strong> — {f.finding}
              {typeof f.n === "number" && (
                <span style={{ color: "var(--muted)" }}> (n={f.n})</span>
              )}
            </div>
          ))}
        </div>
      )}

      <div>
        <Markdown text={a.bodyMarkdown} />
      </div>

      {a.methodology && (
        <details style={{ marginTop: "1.5rem" }}>
          <summary
            style={{ cursor: "pointer", color: "var(--muted)", fontSize: ".85rem" }}
          >
            Methodology
          </summary>
          <p style={{ fontSize: ".85rem", color: "var(--muted)", marginTop: ".6rem" }}>
            {a.methodology}
          </p>
          {a.question && (
            <p style={{ fontSize: ".8rem", color: "var(--muted)" }}>
              <em>Research brief:</em> {a.question}
            </p>
          )}
        </details>
      )}
    </article>
  );
}

export default async function Newspaper() {
  let articles: ArticleRecord[] = [];
  let error: string | null = null;

  try {
    articles = await listArticles();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <main>
      <Masthead />

      {error && (
        <p
          style={{
            border: "1px solid #c01c28",
            borderRadius: 8,
            padding: "1rem",
            fontSize: ".9rem",
          }}
        >
          <strong>Storage error:</strong> {error}
        </p>
      )}

      {!error && articles.length === 0 && (
        <p style={{ color: "var(--muted)" }}>
          Nothing published yet. Run a survey, fetch its results, then press{" "}
          <strong>Write article</strong> on the{" "}
          <a href="/survey">Ask a question</a> tab.
        </p>
      )}

      {articles.map((a) => (
        <Piece key={a.id} a={a} />
      ))}
    </main>
  );
}
