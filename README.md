# One Digital Billing

Quotations, invoices, payments and reports for One Digital. Built for small businesses: big buttons, plain words, works on a phone, and works **with or without internet**.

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

## How it is built

React + TypeScript + Vite, IndexedDB (Dexie) for offline storage, a service worker for offline loading,
jsPDF for PDFs on the device, and Supabase (Postgres + Auth) for sync. Each record syncs to one `records`
table; the newest edit wins. Client view links (`/d/<token>`) read a single document through the
`get_public_doc` database function.
