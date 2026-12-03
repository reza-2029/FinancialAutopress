import "./load-env";
import { walletAccount, walletToken } from "../lib/flashpoint/auth";

async function main() {
  const account = walletAccount();
  console.log(`wallet: ${account.address}`);

  const token = await walletToken();
  const payload = JSON.parse(
    Buffer.from(token.split(".")[1], "base64url").toString("utf8"),
  );
  console.log(`\nJWT acquired. Payload:`);
  for (const [k, v] of Object.entries(payload)) {
    const shown =
      k === "exp" || k === "iat" ? `${v}  (${new Date(Number(v) * 1000).toISOString()})` : v;
    console.log(`  ${k.padEnd(10)} ${shown}`);
  }
  const ttl = Math.round((payload.exp * 1000 - Date.now()) / 60000);
  console.log(`\nvalid for ~${ttl} minutes`);
}

main().catch((e) => {
  console.error(`FAILED: ${e.message}`);
  process.exit(1);
});
