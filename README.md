![Money Management banner](public/banner.svg)
<!--
  Money Management (Dompet Kampus)
  Created by Ben Timothy
  GitHub: https://github.com/BenTimothyM
  Portfolio: https://nneb.is-a.dev/
-->
# Money Management

> A personal finance tracker for students. Track cash, bank, and e-wallet balances, log income and expenses, set spending limits, and manage debts, bills, and savings. Your data is private to your account.

Built by **[Ben Timothy](https://github.com/BenTimothyM)** · [GitHub](https://github.com/BenTimothyM) · [Portfolio](https://nneb.is-a.dev/)

**Stack:** React 18 · Vite · Tailwind CSS v4 · Supabase (Auth + PostgreSQL + Row Level Security) · Recharts · Vercel

---

## What is this?

Money Management helps students see where their money goes. Each account starts with three wallets (Kas Tunai, Rekening Bank, E-Wallet), and you can add your own. Transactions, transfers, debts, upcoming bills, and savings goals all update your balances automatically. The data lives in Supabase PostgreSQL, and Row Level Security makes sure each user only sees their own rows.

---

## Quickstart

```bash
npm install
cp .env.example .env.local   # fill in your Supabase values
npm run dev
```

Open http://localhost:5173. Visitors see the login page first, then the dashboard after signing in.

Set these variables in `.env.local` (and in Vercel for production). Both come from Supabase **Project Settings → API**:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anon public key |

Before the first run, open the Supabase **SQL Editor**, paste the full contents of `schema.sql`, and click **Run**. This creates the tables, triggers, and RLS policies. For local testing, turn off **Confirm email** under **Authentication → Providers → Email** so you can log in right after registering.

To test, register an account, confirm that three wallets appear, then record an expense and check that the wallet balance drops by the same amount.

To deploy, see [Deployment](#deployment).

---

## How it works

1. **Auth:** Supabase Auth handles registration and login with email and password. The session is kept in the browser, and protected routes redirect logged-out users to `/login`.
2. **Onboarding:** When a new user is created, a database trigger (`on_auth_user_created`) inserts a profile, three default wallets, and three spending limit rows.
3. **Balances:** Database triggers update wallet balances whenever a transaction or transfer is created, edited, or deleted. The client never calculates balances on its own for these actions.
4. **Data access:** Every table has an RLS policy (`auth.uid() = user_id`), so queries only return the logged-in user's rows.
5. **Analytics:** Income, expenses, and category breakdowns are calculated from the transactions table for the selected time range. Transfers and savings moves are excluded from income and expense totals.

---

## Features

| Feature | Description |
|---|---|
| Multi-wallet overview | Balances for Cash, Bank, and E-Wallet, plus a combined total with an eye toggle to hide amounts. |
| Custom wallets | Create your own wallets with a type and an optional starting balance. |
| Transactions | Record income or expenses with a category and wallet. Balances update automatically. |
| Transfers | Move money between wallets with an optional admin fee. Not counted as income or expense. |
| Spending limits | Daily, weekly, and monthly caps. Progress bars change from green to amber (over 75%) to red (over 100%). |
| Analytics | Donut chart of expenses by category with percentage tooltips, filtered by today, this week, this month, or all time. |
| Debts & receivables | Track utang (you owe) and piutang (owed to you). Mark as paid and optionally update a wallet. |
| Upcoming expenses | Schedule bills such as rent or subscriptions. "Bayar Sekarang" records the payment and removes the bill. |
| Savings goals | Set a target, deposit from any wallet, and withdraw back when needed. Goals with funds cannot be deleted. |
| Responsive layout | Collapsible glass sidebar on desktop, bottom navigation on mobile. |

---

## Security

- **Row Level Security** is enabled on every table, so one user cannot read or change another user's data.
- Only the **anon public key** is used in the frontend. Never put the `service_role` key in `.env.local` or in client code.
- `.env` and `.env.local` are listed in `.gitignore`, so your keys stay out of GitHub.
- Savings deposits and withdrawals update wallet balances from the client. This is safe for personal use, but if several devices can change the same wallet at once, move this logic into a database function.
- The app has not been independently audited. Treat it as a learning and personal-use project.

---

## Deployment

1. Push the repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository. Vite is detected automatically.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Environment Variables**, then deploy.
4. In Supabase, go to **Authentication → URL Configuration** and set:
   - **Site URL** to your Vercel URL
   - **Redirect URLs** to `https://your-app.vercel.app/**`

`vercel.json` rewrites all routes to `index.html`, so refreshing pages does not return a 404. Changing an environment variable requires a redeploy, because Vite embeds values at build time.

---

## About

Money Management was created by **[Ben Timothy](https://github.com/BenTimothyM)**.

- **GitHub:** https://github.com/BenTimothyM
- **Portfolio:** https://nneb.is-a.dev/
