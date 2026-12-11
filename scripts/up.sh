#!/usr/bin/env bash
# Install dependencies, start Postgres, migrate, seed, then run the shop, API, and worker.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

log() {
  printf '\n==> %s\n' "$*"
}

die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

command -v node >/dev/null 2>&1 || die "Node.js is required."
command -v pnpm >/dev/null 2>&1 || die "pnpm 9.15.0 is required. Enable it with: corepack enable && corepack prepare pnpm@9.15.0 --activate"
command -v docker >/dev/null 2>&1 || die "Docker is required."
docker info >/dev/null 2>&1 || die "Docker is installed, but the daemon is not running."
docker compose version >/dev/null 2>&1 || die "Docker Compose is required."
[[ -f .env.example ]] || die "Missing .env.example."

if [[ ! -f .env ]]; then
  log "Creating .env from .env.example"
  cp .env.example .env
fi

log "Installing dependencies"
pnpm install --frozen-lockfile

log "Starting Postgres"
docker compose up -d --build --wait

log "Generating the Prisma client"
pnpm --filter @e-commerce/data generate

log "Applying migrations"
pnpm db:migrate

log "Seeding customers, products, and rates"
pnpm db:seed

log "Starting the shop (http://localhost:3000), API (3001), and worker (3002)"
printf 'Ctrl+C stops the three apps. Postgres keeps running; stop it with: pnpm db:down\n'
exec pnpm exec dotenv -e .env -- turbo run dev
