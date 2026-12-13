#!/usr/bin/env bash
# Creates a new client deployment from this template.
#   scripts/new-client.sh <slug> [--pack sales|real-estate|recruiting|support|standards] [--brand "Name"]
#                         [--accent "#hex"] [--dir /docker] [--example standards] [--up]
# Writes <dir>/meridian-hq-<slug>/ with client.config.json, .env (free port, random secrets) and a copy of the
# template. Add --up to build and start it with Docker. The LLM key is never asked for here: put it in .env.
set -euo pipefail

slug="${1:-}"; shift || true
[[ "$slug" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "usage: $0 <slug> [--pack P] [--brand B] [--accent #hex] [--dir D] [--example E] [--up]"; exit 1; }
pack=sales; brand=""; accent="#F26B3A"; dir=/docker; example=""; up=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --pack) pack="$2"; shift 2;;
    --brand) brand="$2"; shift 2;;
    --accent) accent="$2"; shift 2;;
    --dir) dir="$2"; shift 2;;
    --example) example="$2"; shift 2;;
    --up) up=1; shift;;
    *) echo "unknown option $1"; exit 1;;
  esac
done
[[ -n "$brand" ]] || brand="$slug HQ"
src="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target="$dir/meridian-hq-$slug"
[[ ! -e "$target" ]] || { echo "$target already exists"; exit 1; }

# First free port from 8090 up, skipping ports used by other client folders.
port=8090
used="$(grep -h '^PORT=' "$dir"/meridian-hq-*/.env 2>/dev/null | cut -d= -f2 || true)"
while grep -qx "$port" <<<"$used" || (command -v ss >/dev/null && ss -ltn | grep -q ":$port "); do port=$((port+1)); done

mkdir -p "$target"
tar -C "$src" --exclude=node_modules --exclude=dist --exclude=.git --exclude=data --exclude=.env -cf - . | tar -C "$target" -xf -
mkdir -p "$target/data"

if [[ -n "$example" && -f "$src/examples/$example/client.config.json" ]]; then
  cp "$src/examples/$example/client.config.json" "$target/public/client.config.json"
  cp "$src/examples/$example"/logo-*.png "$src/examples/$example"/courses.json "$target/public/" 2>/dev/null || true
  [ -d "$src/examples/$example/fonts" ] && mkdir -p "$target/public/fonts" && cp "$src/examples/$example"/fonts/* "$target/public/fonts/" 2>/dev/null || true
  [ -d "$src/examples/$example/trainers" ] && mkdir -p "$target/public/trainers" && cp "$src/examples/$example"/trainers/* "$target/public/trainers/" 2>/dev/null || true
  [[ -d "$src/examples/$example/library" ]] && cp -r "$src/examples/$example/library" "$target/public/library"
else
  cat > "$target/public/client.config.json" <<JSON
{
  "pack": "$pack",
  "brand": "$brand",
  "wordmark": "$slug",
  "accent": "$accent",
  "currency": "USD",
  "locale": "en-US",
  "adminName": "Admin",
  "demo": true,
  "agentMode": "approve",
  "storageKey": "$slug-hq:v1"
}
JSON
fi

secret() { head -c 24 /dev/urandom | base64 | tr -d '+/=' | head -c 24; }
cp "$src/.env.example" "$target/.env"
sed -i "s/^CLIENT_SLUG=.*/CLIENT_SLUG=$slug/; s/^PORT=.*/PORT=$port/; s/^ADMIN_TOKEN=.*/ADMIN_TOKEN=$(secret)/" "$target/.env"
chmod 600 "$target/.env"

echo "Created $target (port $port)."
echo "Next: put the LLM key in $target/.env (LLM_API_KEY=), then:  cd $target && docker compose up -d --build"
if [[ $up -eq 1 ]]; then (cd "$target" && docker compose up -d --build); fi
