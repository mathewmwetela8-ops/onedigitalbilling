# Billing (One Digital platform)

Quotations, invoices, payments and reports, for One Digital and for every business One Digital sets up.
Each business gets the same app in its own logo, colours and details, and never sees that other businesses use it. Built for small businesses: big buttons, plain words, works on a phone, and works **with or without internet**.

## What it does

- Clients with email and WhatsApp number, plus saved services and prices
- Quotations in ZMW, turned into invoices with one tap
- Branded A4 PDFs with the office address, contact details and bank details
- **Send to WhatsApp**: preview, then send the PDF (on phones it attaches the PDF; on computers it downloads it and opens the client's chat)
- Send by email, download PDF, copy a client view link
- Record full or part payments (MTN, Airtel, Zamtel, bank, cash, card)
- Reports: revenue, unpaid invoices, pending quotes, turnover tax (5%)
- Installs like an app (PWA). Data is saved on the device first and syncs to the team when online. Backup and restore from Settings.

No VAT: One Digital is not VAT-registered.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

Without Supabase settings the app runs in **single-device mode**: everything is stored in the browser on that device.

## Go live (team sync)

1. **Supabase** (free): create a project at supabase.com. In *SQL Editor*, paste and run `supabase/schema.sql`.
   In *Authentication > Providers > Email*, turn off "Allow new users to sign up". Add each team member in *Authentication > Users > Invite user*.
   Copy the *Project URL* and *anon public key* from *Project Settings > API*.
2. **Vercel** (free): import this GitHub repository at vercel.com. Under *Environment Variables* add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the values from step 1, then deploy.
3. In Supabase *Authentication > URL Configuration*, set the Site URL to your Vercel address.

Team members sign in once; after that the app keeps working offline and syncs when the connection is back.

## Many businesses, one app

- **Businesses (tenants).** Every record belongs to one business. Supabase Row Level Security only returns rows
  of the business the signed-in person belongs to. There is no list, count, name or link anywhere that shows another
  business exists. Each business also gets its own database on the device, and signing out wipes it.
- **Branding.** Upload a logo and the app picks brand colours from it. The whole app, the PDFs, the client view
  link and the sign-in page change to match. Colours can be adjusted.
- **Step-by-step set-up** (`/setup`): name and logo, colours, location and contacts, bank details, quote and
  invoice numbering and terms, inventory (optional), done. One Digital can do it on the client's behalf.
- **Security.** Password plus two-step sign-in (authenticator app, TOTP) for everyone: the database refuses all
  business data unless the session passed two-step sign-in. Backup email, backup phone, sign out on all devices,
  first-time temporary passwords that must be changed. Owners and staff roles (staff cannot change business settings).
- **Activity log.** Every change to quotes, invoices, payments, clients, items and settings is recorded by the
  database itself, plus sign-in security events. Owners see their own business's log.
- **Demo links.** One Digital sets up a business in *demo* status and sends `/demo/<link>`. The client tries their
  own branded app with sample data; nothing they do is saved online. Links expire and can be switched off.
- **Console** (`/admin`, One Digital platform admins only): create businesses, open one to set it up, preview links,
  hand over (go live, optionally clearing samples), suspend, team and activity per business, own web address.

### Switching it on (once)

1. In Supabase *SQL Editor*, run `supabase/multi-tenant.sql` (after `schema.sql`). Existing data and users become the
   business "One Digital".
2. Still in the SQL editor, make yourself a platform admin: `select public.make_platform_admin('your@email');`
3. In Vercel *Environment Variables*, add `SUPABASE_SERVICE_ROLE_KEY` (Supabase > Project Settings > API >
   `service_role`), then redeploy. This powers "Add a person" and password resets (`api/admin.ts`). It never reaches the browser.
4. Supabase *Authentication > Sign In / Providers*: keep "Allow new users to sign up" **off**. *Authentication >
   Multi-Factor*: make sure TOTP (authenticator app) is enabled (it is by default).
5. Optional: set up custom SMTP in *Authentication > Emails* so "Forgot password" emails reach clients (Supabase's
   built-in email only sends to your own team). Without it, owners and One Digital reset passwords from the Team page.

The first time each person opens the updated app they turn on two-step sign-in and add a backup email.

## How it is built

React + TypeScript + Vite, IndexedDB (Dexie) for offline storage, a service worker for offline loading,
jsPDF for PDFs on the device, and Supabase (Postgres + Auth + MFA) for sync. Each record syncs to one `records`
table keyed by (business, id); the newest edit wins. Client view links (`/d/<token>`) read a single document and
its own business's details through the `get_public_doc` database function. Demo links use `get_demo`.
