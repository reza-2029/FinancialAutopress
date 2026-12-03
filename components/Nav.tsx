import Link from "next/link";

export default function Nav() {
  return (
    <nav className="site-nav" aria-label="Primary navigation">
      <div className="nav-inner">
        <Link href="/newspaper" className="wordmark">
          <span className="wordmark-mark">FA</span>
          <span>Financial Autopress</span>
        </Link>
        <div className="nav-meta">
          <span>Independent market intelligence</span>
          <Link href="/newspaper" className="edition-link">Today&apos;s edition <span aria-hidden="true">↗</span></Link>
        </div>
      </div>
    </nav>
  );
}
