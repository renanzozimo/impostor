# Impostor Game

A secure, mobile-first social deduction game built with React, Vite, Tailwind CSS, and Supabase.

## 🚀 Deployment Instructions

### 1. Supabase (Backend)
1. Create a new project on [Supabase](https://supabase.com).
2. Go to `Authentication > Providers` and enable **Anonymous Sign-ins**.
3. Go to the `SQL Editor` in your Supabase dashboard and run the contents of `supabase/migrations/0000_initial_schema.sql`. This sets up all secure tables, RLS policies, Views, and RPCs.
4. Retrieve your `Project URL` and `anon public` API key from `Project Settings > API`.

### 2. Vercel (Frontend)
1. Push this repository to GitHub.
2. Go to [Vercel](https://vercel.com) and create a New Project from your GitHub repository.
3. In the Environment Variables section, add:
   - `VITE_SUPABASE_URL`: (Your Supabase Project URL)
   - `VITE_SUPABASE_ANON_KEY`: (Your Supabase Anon Key)
4. Click **Deploy**. Vercel will automatically build the Vite + React app and publish it.

---

## 🔐 Security Validations

### 1. Verification of Role Isolation
As requested in constraints, it is physically impossible to inspect other players' roles.
To verify, open the Browser Console in a live game and run:
```javascript
const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm');
const supabase = createClient('URL', 'ANON_KEY');
// Make sure you are anonymously signed in
const { data } = await supabase.from('players').select('*');
console.log(data);
```
**Expected Output:** An array of length `1`, representing ONLY your own record, preventing cheating. 

### 2. Verification of Secret Word
The column `word` in `rooms` cannot be read via `supabase.from('rooms').select('*')` because the public `SELECT` policy is intentionally omitted (defaults to deny). The word is securely returned ONLY if your authenticated identity maps to the 'player' role, explicitly evaluated on the backend inside the `get_my_state` RPC function.

### 3. Verification of Anonymous Identity
Client side local-storage UUIDs are highly insecure for database identities. The implementation uses Supabase `auth.uid()` implicitly initialized upon anonymous login at app launch (`App.tsx`). This securely validates `auth.uid() = id` inside all Postgres RLS policies preventing identity spoofing.
