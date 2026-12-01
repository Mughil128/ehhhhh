# Secret Santa Club

A private Secret Santa event website with five sections: Home, My Santa, Wishlist, Messages and The Group. The admin creates participant accounts and shares their temporary login credentials. Participants must choose a new password on first login.

## Stack

- Frontend: vanilla JavaScript, HTML and CSS
- Backend: Express API, deployed as a Vercel serverless function
- Database: Supabase PostgreSQL
- Password hashing: bcrypt
- Authentication: signed, HTTP-only, secure cookie (JWT)
- Hosting/source: Vercel + GitHub

## 1. Create the Supabase database

1. Create a project at <https://supabase.com/>.
2. Open **SQL Editor → New query**.
3. Copy the complete contents of `supabase/schema.sql` and run it.
4. Open **Project Settings → API** and copy the Project URL and `service_role` key. The service-role key is secret and must only be stored as a server environment variable. Never add it to frontend JavaScript or commit it to GitHub.

The schema enables Row Level Security and removes direct table access from `anon` and `authenticated`. All data access is performed by the server API using the service-role key.

## 2. Run locally

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env
```

Edit `.env` and fill in:

```env
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
JWT_SECRET=YOUR_LONG_RANDOM_SECRET
NODE_ENV=development
PORT=3000
```

Generate a strong JWT secret, for example with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Then start the app:

```bash
npm start
```

Open <http://localhost:3000>. On first use, create the administrator account. Admin passwords must be at least 12 characters; participant temporary passwords must be at least 10 characters.

## 3. Push to GitHub

Create an empty GitHub repository. From the project root:

```bash
git init
git add .
git commit -m "Initial Secret Santa Club deployment"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

`.gitignore` excludes `.env`, dependencies and Vercel build files. Check `git status` before pushing and never commit secrets.

## 4. Deploy to Vercel

1. Sign in to <https://vercel.com/> with GitHub.
2. Select **Add New → Project** and import the repository.
3. Keep the project root at the repository root. Vercel detects the Node.js project; `vercel.json` routes `/api/*` to the Express function and serves the files in `public/`.
4. In **Project → Settings → Environment Variables**, add:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET` (a different, strong random value from local development)
   - `NODE_ENV` = `production`
5. Deploy. Visit the generated Vercel URL and create the admin account.

Subsequent pushes to the connected GitHub branch trigger deployments automatically. Environment variables are not committed to the repository.

## Admin workflow

1. Complete one-time admin setup.
2. Add each participant with a display name, unique username and temporary password.
3. Share each participant's credentials privately. The app stores only a bcrypt hash; the admin cannot retrieve the original password later.
4. Each participant logs in and must change their temporary password before accessing the site.
5. Configure the event and run the draw after the participant list is final.
6. If a participant is added or removed after a draw, the old assignments are cleared and the admin must run a new draw.

## Security notes

- Assignment rows are never returned to the admin or participant browser. The API returns only the signed-in participant's recipient.
- The service-role key is used only on the server. RLS is enabled on all application tables and browser roles have no table privileges.
- Passwords are hashed with bcrypt. Sessions use an HTTP-only cookie with `Secure` enabled in production and a seven-day expiry.
- Anonymous message responses omit sender identity. The admin interface has no message-reading endpoint.
- Admin setup is one-time, enforced by the unique singleton row in `app_admin`.
- The Secret Santa draw is written using a PostgreSQL function so replacing assignments and setting the draw flag happen in one transaction.

For a small private friend-group event, this is a suitable deployment baseline. Keep the Supabase service-role key private, use strong admin credentials, and do not share the admin login.
