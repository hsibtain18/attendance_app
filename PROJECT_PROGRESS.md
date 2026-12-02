# PROJECT_PROGRESS.md

- Stack: Next.js PWA + Neon + Google OAuth
- Created: 2026-12-02
- Initial scaffold: in progress / partial

## Implemented (scaffold)

- Next.js App Router + Tailwind
- Prisma schema (User, Account, Session, AttendanceSession, ReportingSettings, AuditLog)
- Google OAuth allowlist + JWT session (~30d) + user.id in session
- Dashboard (period hours, elapsed/remaining/overtime, sign in/out popups)
- History + manual entry
- PWA manifest + next-pwa wiring
- manage.sh + README

## Pending

- Settings UI (period start day, daily target)
- Calendar + analytics
- CSV / Excel / PDF exports
- Audit log UI
- Automated tests
- Netlify production verification
- Replace placeholder PWA icons

## Evidence

- `create-next-app` completed
- `prisma generate` completed
- `npm run build` → Compiled successfully (routes: login, dashboard, history, attendance APIs, auth)
- `db push` / Google login / Netlify deploy: Not run (needs your Neon URL + Google credentials)
