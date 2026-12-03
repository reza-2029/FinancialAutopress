/**
 * A deliberately tiny markdown renderer: paragraphs, h2/h3, bullets, bold and
 * italic. No dependency, because the writer's output is constrained to those
 * by the prompt and a full parser would be more surface than the feature needs.
 */
function inline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Bold first, then italic inside each run.
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  parts.forEach((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      nodes.push(<strong key={i}>{part.slice(2, -2)}</strong>);
      return;
    }
    const italics = part.split(/(\*[^*]+\*)/g);
    italics.forEach((seg, j) => {
      if (seg.startsWith("*") && seg.endsWith("*") && seg.length > 2) {
        nodes.push(<em key={`${i}-${j}`}>{seg.slice(1, -1)}</em>);
      } else if (seg) {
        nodes.push(seg);
      }
    });
  });
  return nodes;
}

export default function Markdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);

  return (
    <>
      {blocks.map((block, i) => {
        const lines = block.split("\n");

        if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
          return (
            <ul key={i} style={{ paddingLeft: "1.2rem" }}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*[-*]\s+/, ""))}</li>
              ))}
            </ul>
          );
        }
        if (block.startsWith("### ")) {
          return <h3 key={i}>{inline(block.slice(4))}</h3>;
        }
        if (block.startsWith("## ")) {
          return <h2 key={i} style={{ fontSize: "1.15rem" }}>{inline(block.slice(3))}</h2>;
        }
        return (
          <p key={i} style={{ marginBottom: "1rem" }}>
            {inline(block.replace(/\n/g, " "))}
          </p>
        );
      })}
    </>
  );
}
