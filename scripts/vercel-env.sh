#!/usr/bin/env bash
# Uploads this project's environment to Vercel.
#
# Run AFTER `npx vercel login` and `npx vercel link`. Reads .env.local, so the
# values never pass through a chat window or get hand-retyped.
#
#   bash scripts/vercel-env.sh
#
# Two values are set here rather than read from .env.local, because they only
# apply in production:
#   PIPELINE_REQUIRE_SECRET=1  closes the endpoints that spend money
#   NEWSROOM_RECIPIENTS        the three fixed survey recipients
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env.local ] || { echo "no .env.local here"; exit 1; }
[ -d .vercel ] || { echo "run 'npx vercel link' first"; exit 1; }

put() {
  local name="$1" value="$2"
  for env in production preview; do
    # Remove first so re-running this script is safe.
    npx --yes vercel env rm "$name" "$env" --yes >/dev/null 2>&1 || true
    printf '%s' "$value" | npx --yes vercel env add "$name" "$env" >/dev/null 2>&1 \
      && printf "  %-28s %s\n" "$name" "$env" \
      || printf "  %-28s %s  FAILED\n" "$name" "$env"
  done
}

echo "Uploading from .env.local:"
while IFS='=' read -r key value; do
  case "$key" in
    ''|\#*) continue ;;
    # Vercel manages its own tokens; re-uploading them is wrong and noisy.
    VERCEL_*) continue ;;
  esac
  [ -z "$value" ] && continue
  put "$key" "$value"
done < <(grep -E '^[A-Z_][A-Z0-9_]*=.+' .env.local)

echo
echo "Production-only settings:"
put PIPELINE_REQUIRE_SECRET 1
put NEWSROOM_RECIPIENTS "tarittra29@amherst.edu,siradukunda29@amherst.edu,wmaube29@amherst.edu"

echo
echo "Done. Deploy with:  npx vercel --prod"
