import { privateKeyToAccount } from "viem/accounts";
import type { PrivateKeyAccount } from "viem";

const BASE = process.env.FLASHPOINT_MCP_URL?.replace(/\/mcp$/, "") ??
  "https://api.flashpoint.ai";

export function walletAccount(): PrivateKeyAccount {
  const key = process.env.WALLET_PRIVATE_KEY;
  if (!key) throw new Error("WALLET_PRIVATE_KEY is not set in .env.local");

  const account = privateKeyToAccount(key as `0x${string}`);

  // Fail loudly at startup rather than later with a confusing 402: Flashpoint
  // binds payment to the wallet in the JWT, so the wrong key is unrecoverable
  // mid-call.
  const expected = process.env.EXPECTED_WALLET_ADDRESS;
  if (expected && account.address.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(
      `Wrong wallet: key derives ${account.address}, expected ${expected}`,
    );
  }
  return account;
}

interface CachedToken {
  token: string;
  expiresAt: number;
}
let cached: CachedToken | null = null;

/**
 * Autonomous-agent auth: sign a server-issued nonce with EIP-191 and exchange
 * it for a 1-hour JWT. Flashpoint provisions an agent user and team for the
 * wallet on first contact, so no signup is involved.
 *
 * Cached in memory, refreshed a minute before expiry — the token is short-lived
 * and minting one costs two round trips.
 */
export async function walletToken(): Promise<string> {
  if (cached && Date.now() < cached.expiresAt - 60_000) return cached.token;

  const account = walletAccount();

  const challengeRes = await fetch(`${BASE}/auth/wallet/challenge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address: account.address }),
  });
  if (!challengeRes.ok) {
    throw new Error(`wallet challenge failed: HTTP ${challengeRes.status}`);
  }
  const { nonce, message_to_sign } = (await challengeRes.json()) as {
    nonce: string;
    message_to_sign: string;
  };

  // The message is namespaced (flashpoint-mcp-auth:<nonce>) so a signature for
  // Flashpoint cannot be replayed against another service.
  const signature = await account.signMessage({ message: message_to_sign });

  const tokenRes = await fetch(`${BASE}/auth/wallet/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address: account.address, nonce, signature }),
  });
  if (!tokenRes.ok) {
    throw new Error(
      `wallet token failed: HTTP ${tokenRes.status} ${await tokenRes.text()}`,
    );
  }

  const body = (await tokenRes.json()) as Record<string, unknown>;
  const token =
    (body.access_token as string) ?? (body.token as string) ?? (body.jwt as string);
  if (!token) {
    throw new Error(`no token in response: ${JSON.stringify(body).slice(0, 300)}`);
  }

  // Trust exp from the JWT when present; otherwise assume the documented hour.
  let expiresAt = Date.now() + 3_600_000;
  try {
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString("utf8"),
    ) as { exp?: number };
    if (payload.exp) expiresAt = payload.exp * 1000;
  } catch {
    // keep the default
  }

  cached = { token, expiresAt };
  return token;
}
