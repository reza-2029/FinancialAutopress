import { toHex } from "viem";
import type { PrivateKeyAccount } from "viem";

/**
 * x402 "exact" scheme over EIP-3009, implemented directly.
 *
 * Flashpoint speaks x402Version 2 with CAIP-2 network ids ("eip155:8453").
 * The published x402-fetch@1.2.0 still expects the older named-network enum
 * ("base") and rejects the terms before it ever signs, so we sign the
 * authorization ourselves. It is about forty lines with viem and leaves no
 * version mismatch to trip over.
 *
 * Nothing is transferred by signing: this authorizes the facilitator to pull
 * exactly `amount` once, before `validBefore`. The server settles on-chain only
 * after the tool call succeeds, so a failed call is never charged.
 */

export interface PaymentRequirement {
  scheme: string;
  network: string;
  amount?: string;
  maxAmountRequired?: string;
  payTo: string;
  asset: string;
  maxTimeoutSeconds?: number;
  extra?: { name?: string; version?: string };
}

export interface Terms {
  x402Version: number;
  accepts: PaymentRequirement[];
}

/** Picks the requirement we can actually pay. */
export function selectRequirement(terms: Terms): PaymentRequirement {
  const supported = terms.accepts.find(
    (a) => a.scheme === "exact" && a.network === "eip155:8453",
  );
  if (!supported) {
    throw new Error(
      `no payable terms. offered: ${terms.accepts
        .map((a) => `${a.scheme}/${a.network}`)
        .join(", ")}`,
    );
  }
  return supported;
}

function randomNonce(): `0x${string}` {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/** Builds the base64 X-PAYMENT header for one requirement. */
export async function buildPaymentHeader(
  account: PrivateKeyAccount,
  req: PaymentRequirement,
  x402Version: number,
): Promise<string> {
  const value = req.maxAmountRequired ?? req.amount;
  if (!value) throw new Error("payment terms carry no amount");

  const validAfter = 0n;
  const validBefore =
    BigInt(Math.floor(Date.now() / 1000)) +
    BigInt(req.maxTimeoutSeconds ?? 600);
  const nonce = randomNonce();

  const signature = await account.signTypedData({
    domain: {
      name: req.extra?.name ?? "USD Coin",
      version: req.extra?.version ?? "2",
      chainId: 8453, // Base mainnet, from eip155:8453
      verifyingContract: req.asset as `0x${string}`,
    },
    types: {
      TransferWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "TransferWithAuthorization",
    message: {
      from: account.address,
      to: req.payTo as `0x${string}`,
      value: BigInt(value),
      validAfter,
      validBefore,
      nonce,
    },
  });

  const payload = {
    x402Version,
    scheme: req.scheme,
    network: req.network,
    payload: {
      signature,
      authorization: {
        from: account.address,
        to: req.payTo,
        value: String(value),
        validAfter: String(validAfter),
        validBefore: String(validBefore),
        nonce,
      },
    },
  };

  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
}

/** Human-readable cost, for logging and the UI. */
export function usdFromAmount(req: PaymentRequirement): number {
  const raw = req.maxAmountRequired ?? req.amount ?? "0";
  return Number(raw) / 1_000_000; // USDC has 6 decimals
}
