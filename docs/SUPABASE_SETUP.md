# Supabase setup (free tier)

NextChapter uses one free Supabase project for its database and anonymous sessions. No credit card is needed. Follow these steps once.

## 1. Create an account and project

1. Go to <https://supabase.com> and select **Start your project**. Sign up with GitHub or email.
2. Choose the **Free** plan for your organization. Don't add a payment method.
3. Select **New project** and fill in:
   - **Name:** `nextchapter`
   - **Database password:** select **Generate a password** and save it in your password manager. The app doesn't use it, but Supabase can't show it to you again.
   - **Region:** the one closest to you (for example *West US (Oregon)*).
4. Select **Create new project** and wait a minute or two while it starts.

## 2. Turn on anonymous sign-ins

1. In the left sidebar, open **Authentication**, then **Sign In / Providers**.
2. Turn on **Allow anonymous sign-ins** and select **Save**.

This lets each browser get a private, anonymous user without an email or password.

## 3. Create the tables

1. In the left sidebar, open **SQL Editor** and select **New query**.
2. Open `supabase/migrations/001_schema.sql` from this project, copy all of it, paste it into the editor and select **Run**. You should see "Success. No rows returned".
3. Repeat with `supabase/migrations/002_security.sql`. If Supabase warns that the query has destructive operations, that's the `drop policy if exists` lines (they make the file safe to re-run); confirm and run it.
4. Repeat with `supabase/seed.sql` to add the quiz questions.

All three files are safe to run again if you need to.

## 4. Copy your project settings

Open **Project Settings** (gear icon) → **API Keys**:

- **Publishable key:** starts with `sb_publishable_`. Safe for the browser.
- **Secret key:** starts with `sb_secret_`. Select the eye icon or **Copy** to get it. If none exists, select **Create new secret key**. **Keep this private.** It bypasses all security rules.

For the **Project URL** (looks like `https://abcdefghijkl.supabase.co`), select **Connect** at the top of the dashboard, or open **Project Settings → Data API**.

> You may also see older "anon" and "service_role" keys. They still work, but NextChapter uses the newer publishable and secret keys.

## 5. Put the settings in `.env.local`

In PowerShell:

```powershell
Copy-Item C:\dev\nextchapter\.env.example C:\dev\nextchapter\.env.local
notepad C:\dev\nextchapter\.env.local
```

Replace the three Supabase placeholder values, leave the Ollama lines as they are, and save:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-real-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

`.env.local` is git-ignored, so these values never reach GitHub. Don't paste them into chat.

## 6. Check it

```powershell
npm run verify:db
```

This signs in two temporary anonymous users, checks that neither can see or change the other's data, and deletes everything it created. Every line should say `PASS`.

## Before your demo

Free Supabase projects **pause after about a week without activity**. The day before presenting, open the Supabase dashboard; if the project says it's paused, select **Restore project** and wait a few minutes.
