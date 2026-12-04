# Study & Book Tracker (Nuxt + Supabase)

Multi-user web application for tracking books you read, subjects you study, what you are studying right now, and completed study sessions with start/stop timestamps and computed durations. Includes Email OTP sign-up/sign-in verification and an Admin Report view.

## Setup

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **Configure Supabase**

   - Run the SQL migrations in `supabase/migrations/` (`20261203000001_init_study_tracker.sql` and `20261203000002_admin_and_profiles_sync.sql`) in your Supabase project.
   - Configure `.env` (see `.env.example`):

     ```env
     NUXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
     NUXT_PUBLIC_SUPABASE_KEY=your-supabase-publishable-key
     ```

   - **Enable 6-digit Email OTP Codes in Supabase Email Templates**:
     In the Supabase Dashboard under **Authentication → Email Templates**, make sure both **Confirm sign up** and **Magic Link** include `{{ .Token }}` (e.g. `<p>Your verification code: <strong>{{ .Token }}</strong></p>`) so users receive the numeric OTP code in their email.

3. **Run the development server**

   ```bash
   pnpm dev
   ```

## Features

- **Email OTP Sign Up & Sign In**:
  - **Create Account**: Registers with full name, email, and password, then verifies the email via numeric OTP (`verifyOtp` with `type: 'signup'`), with OTP resend cooldown.
  - **Sign In**: Supports passwordless **Email OTP Code** (`signInWithOtp` + `verifyOtp` with `type: 'email'`) as well as **Email & Password** (plus one-click OTP verification for unconfirmed accounts).
- **Admin All-Users Report (`/admin`)**:
  - `dassourav3738@gmail.com` is automatically assigned `app_metadata.role = 'admin'` and `profiles.role = 'admin'` upon email verification via database triggers in `private` schema.
  - Protected by [admin.ts](app/middleware/admin.ts) and RLS (`public.is_admin()`), showing per-user summaries (subjects, currently studying books, session counts, total study time) and a filterable table of all users' study logs.
- **Personal Study Workspace (`/`)**:
  - Manage subjects with color tags, track books and what you study right now, and log completed study sessions with manual start/stop timestamps and `Temporal` duration calculation.
