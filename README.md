# Attendance App (Next.js PWA + Neon)

Personal attendance tracker.

- **Frontend / API:** Next.js (App Router) Progressive Web App  
- **Database:** Neon Postgres (Prisma)  
- **Auth:** Google (Gmail) OAuth only — allowlisted emails  
- **Deploy target:** Netlify (or `next start`)

## How to run

```bash
cd attendance-app
cp .env.example .env
# fill DATABASE_URL, GOOGLE_*, AUTH_SECRET, AUTH_ALLOWLIST_EMAILS
npm install
npx prisma db push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Or use the menu:

```bash
chmod +x manage.sh
./manage.sh
```

## Where to put secrets

Only in `.env` (local) or Netlify environment variables (production):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres URL |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `AUTH_SECRET` | Session signing secret |
| `AUTH_ALLOWLIST_EMAILS` | Comma-separated allowed Gmail addresses |
| `AUTH_URL` | App URL (e.g. `https://your-app.netlify.app`) |

Never commit `.env`.

### Google Cloud Console

1. Create OAuth client (Web application).  
2. Add redirect URI: `https://YOUR_DOMAIN/api/auth/callback/google`  
3. Local: `http://localhost:3000/api/auth/callback/google`

### Neon

1. Create a free Neon project (pick region at create time).  
2. Copy connection string into `DATABASE_URL`.  
3. Run `npx prisma db push`.

## Deploy (Netlify)

1. Push repo to GitHub/GitLab.  
2. New Netlify site from repo.  
3. Build: `npm run build` · Publish: `.next` (or use Netlify Next runtime).  
4. Set the same env vars in Netlify.  
5. Add Google redirect URI for the Netlify URL.

## Features in this scaffold

- Google login + allowlist  
- Stay logged in (~30 days JWT session)  
- Stores local `user.id` + Google account id in Neon  
- Dashboard with period hours, live elapsed, remaining/overtime  
- Editable Sign In / Sign Out  
- Manual historical entry + history sorted by attendance time  

Still to build: calendar/analytics, CSV/XLSX/PDF exports, settings UI, fuller tests.
