# Dompet Kampus

Created by Ben Timothy
GitHub: https://github.com/BenTimothyM
Portfolio: https://nneb.is-a.dev/

Personal finance tracker for students. React (Vite) + Tailwind CSS v4 + Supabase.

## Setup
1. Create a Supabase project and run `schema.sql` in the SQL Editor.
2. Copy `.env.example` to `.env.local` and fill in your URL and anon key.
3. `npm install` then `npm run dev`.
4. Deploy to Vercel. Add the two `VITE_` variables in the project settings. `vercel.json` handles SPA routing.

## Status
Built: auth, auto-onboarding trigger, multi-wallet balances, transfers, transactions with automatic balance updates, spending limits, category analytics.
Also built: debts and receivables (utang/piutang), upcoming expenses with Bayar Sekarang, savings goals (deposit and withdraw).
