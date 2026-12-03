export { default, dynamic } from "./newspaper/page";

/**
 * The site root IS the newspaper. It used to be a list of trigger-layer API
 * endpoints, which is developer reference material (now in the README) rather
 * than a front page — a visitor landing here should see the stories.
 *
 * Re-exported from /newspaper rather than duplicated, so the two can never
 * drift into showing different papers.
 */
