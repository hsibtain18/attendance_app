#!/usr/bin/env bash
# Attendance App manager — Next.js + Neon
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"
PATH_NODE="${HOME}/.nvm/versions/node/v22.2.0/bin"
export PATH="$PATH_NODE:$PATH"

pause() { read -r -p "Press Enter..." _; }

ensure_env() {
  if [[ ! -f .env ]]; then
    cp .env.example .env
    echo "Created .env from .env.example — fill Neon + Google secrets."
  fi
}

check_git() {
  if [[ ! -d .git ]]; then
    echo "No git repo."
    return 1
  fi
  if ! git remote get-url origin >/dev/null 2>&1; then
    echo "No remote origin."
    read -r -p "Paste repository URL (or empty to skip): " url
    if [[ -n "${url// }" ]]; then
      git remote add origin "$url"
      echo "Added origin → $url"
    fi
  else
    echo "origin: $(git remote get-url origin)"
  fi
}

show_menu() {
  cat <<EOF

=====================================
   ATTENDANCE (Next.js + Neon)
=====================================
1. Install dependencies
2. Push Prisma schema to Neon (db push)
3. Run dev server
4. Run production build
5. Show env / secrets help
6. Check / link Git repository
7. Exit

EOF
}

while true; do
  show_menu
  read -r -p "Select: " c
  case "${c:-}" in
    1) npm install; pause ;;
    2) ensure_env; npx prisma db push; pause ;;
    3) ensure_env; npm run dev ;;
    4) ensure_env; npm run build; pause ;;
    5)
      echo
      echo "Put secrets in .env (or Netlify env):"
      echo "  DATABASE_URL          ← Neon"
      echo "  GOOGLE_CLIENT_ID"
      echo "  GOOGLE_CLIENT_SECRET"
      echo "  AUTH_SECRET"
      echo "  AUTH_ALLOWLIST_EMAILS"
      echo "  AUTH_URL"
      echo
      echo "See README.md"
      pause
      ;;
    6) check_git; pause ;;
    7) exit 0 ;;
    *) echo "Invalid"; pause ;;
  esac
done
