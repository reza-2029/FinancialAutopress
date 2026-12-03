/**
 * Next.js loads .env.local automatically; plain tsx scripts do not, and
 * `dotenv/config` reads .env only. Load .env.local first — dotenv never
 * overwrites an already-set variable, so it takes precedence — then .env.
 */
import { config } from "dotenv";

config({ path: ".env.local" });
config();
