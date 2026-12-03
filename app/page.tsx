import Newspaper from "@/components/Newspaper";

export const dynamic = "force-dynamic";

/**
 * The site root IS the newspaper. It used to be a list of trigger-layer API
 * endpoints, which is developer reference material (now in the README) rather
 * than a front page — a visitor landing here should see the stories.
 */
export default function Home() {
  return <Newspaper />;
}
