export default function Home() {
  return (
    <main>
      <h1>Bellwether</h1>
      <p>
        <a href="/newsroom" style={{ fontSize: "1.1rem" }}>
          → Newsroom (autonomous: trigger → survey → article)
        </a>
      </p>
      <h2 style={{ marginTop: "2rem" }}>Trigger layer</h2>
      <p>Market event detection. Endpoints:</p>
      <ul>
        <li>
          <code>GET /api/triggers/status</code> — last poll, recent candidates,
          fired events
        </li>
        <li>
          <code>POST /api/triggers/simulate</code> — inject an event through the
          real scoring path
        </li>
        <li>
          <code>POST /api/cron/poll</code> — hourly tick (requires{" "}
          <code>CRON_SECRET</code>)
        </li>
        <li>
          <code>POST /api/cron/nightly</code> — sigma recompute, FRED pull,
          prune
        </li>
      </ul>
    </main>
  );
}
