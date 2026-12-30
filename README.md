# LA Luxury Gold: e-commerce website

A luxury e-commerce storefront for **LA Luxury Gold**, a Dubai jewellery house offering 18K–24K gold jewellery and 24K gold bars with worldwide delivery.

Built with **Next.js 16** (App Router, Cache Components), **React 19**, **TypeScript**, **Tailwind CSS 4**, **Framer Motion** and **Lucide**.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
npm run lint
npm run typecheck
```

## Design system

| Token | Value | Use |
| --- | --- | --- |
| `obsidian` | `#11100F` | Hero, "The gold experience", footer, text and primary buttons (`ink`) |
| `burgundy` / `burgundy-deep` | `#4A1025` / `#2C0915` | Campaign interlude, announcement bar, Our Story, button hover |
| `emerald` / `emerald-deep` | `#174C3A` / `#0E3326` | Gold-bars sections, WhatsApp button, testimonials |
| `champagne` / `gold` / `gold-pale` | `#C6A46A` / `#D6BA84` / `#EAD9B6` | Eyebrows, hairlines, primary hero button, accents (used sparingly) |
| `ivory` / `linen` / `sand` / white | `#F7F3EC` / `#F2ECE2` / `#EEE6D9` / `#FFFFFF` | Editorial light sections and product-image backgrounds |

The homepage is image-first: hero slideshow → auto-scrolling **New Arrivals** → photographic collection mosaic → full-width
campaign band (necklaces) → featured pieces → campaign band (earrings) → **The Gift Edit** on sage → full-bleed **24K gold bars**
with weight shortcuts → slim service strip → (testimonials) → **@laluxurygold** gallery → newsletter. Copy is kept to short headlines
and clear actions (Shop now, Explore collection, View product, Discover gold bars). Campaign photos drift gently on scroll through
CSS scroll-driven animation, which is off for reduced-motion visitors.

* **Type**: Cormorant Garamond for display headlines (uppercase); **Corinthia Bold**, a bold calligraphic script, for the accent word in each headline ("*beyond*", "*presence*", "*cherished*") via the `script` utility class; Manrope for navigation, UI and body text. Small uppercase "eyebrows" use 0.28em tracking.
* **Logo**: a typographic wordmark ("LA LUXURY GOLD" with a "Dubai" line) and an **LG monogram set inside an arch**, a nod to Dubai architecture. It works on light and dark backgrounds: `src/components/brand/Logo.tsx`, plus `src/app/icon.png` and `apple-icon.png`.
* **Components**: square-edged buttons, hairline dividers, arch-masked imagery used once, and restrained motion (fade-up reveals, slow image scale, mask-reveal hero type). Motion respects `prefers-reduced-motion`.

## Project structure

```
src/app/(store)/         Storefront routes: home, shop, collections/[slug], gold-bars, product/[slug],
                         cart, checkout, wishlist, account, about, contact, faq, shipping,
                         privacy, terms, api/{orders,newsletter,contact}, sitemap, robots
src/components/          brand · layout · home · shop · product · cart · forms · ui
src/lib/config/store.ts  Business settings: contact numbers, socials, currencies, shipping, payment options
src/lib/data/            Starting catalogue (products.ts), categories & collections, site settings, media registry
src/lib/data/catalogue.ts   Data-access layer (search, filter, sort). Swap the data source here.
src/lib/state/           Cart, wishlist and currency providers (persisted to localStorage)
src/lib/server/          Order validation & persistence, webhook forwarding
src/lib/db, src/lib/repo Database client (Postgres / SQLite), schema & data access
src/lib/auth/            Admin session signing & guards
src/app/admin/           Admin panel (dashboard, visitors, orders, buyers, products…)
src/proxy.ts             Protects /admin and /api/admin
src/lib/payments/        Payment-gateway interface (no provider connected)
tools/studio/            Blender Cycles scenes that render the image library (see docs/IMAGE-ASSETS.md)
docs/IMAGE-ASSETS.md     Every image: what it shows, where it is used, what to replace before launch
tests/e2e.cjs            Playwright end-to-end checks (run against `npm start`)
```

## Content you manage

* **Products and prices** live in the database and are edited in `/admin → Products`. `src/lib/data/products.ts` is only the starting catalogue copied in on first run. Prices are in **US dollars**.
* **Currency.** Prices are set in USD. Shoppers can switch to **Nigerian naira** (header, menu and footer). Visitors in Nigeria see naira first. The naira rate is set in `/admin → Store settings`, and naira prices are rounded to the nearest ₦100. Orders are stored in USD, and the order page also shows the naira amount the shopper saw.
* **Testimonials** are added in `/admin → Testimonials`. The homepage section only appears once at least one is published. Only publish feedback a client actually gave, credited the way they agreed.
* **Policies.** The site has no returns or exchanges page and makes no returns or exchange promises (`/returns` redirects to the homepage). Customers are asked to contact the team about a specific piece before ordering. No refund timelines, delivery times, insurance, tracking or packaging are promised anywhere. Delivery charges and timelines are confirmed with each order. If the business adopts a formal policy later, add a page for it and link it from `footerNav` in `src/lib/navigation.ts`. Change the "Last updated" date in `src/components/shop/LegalPage.tsx` whenever you edit a policy.

### Imagery

Every image in `public/images/laluxurygold/` is an **original physically based 3D render** made with Blender Cycles (`tools/studio/`).
The library covers campaign images, six category images, macro details, packaging and three shots of every product. The homepage hero is a five-image crossfading slideshow (every 6 s), with a separately composed portrait image for phones behind centred type. A photo uploaded in Admin → Store settings becomes the first slide.
There is no stock photography and no AI generation. These are renders, not photographs of the specific items, so
starting products show a short "studio renderings" note on their page until real photos are uploaded (untick
**Images are studio renders** in Admin → Products).

The brief's signature **model** campaign could not be produced here. There was no image-generation tool, and
licensed photo libraries were blocked by the network. The hero therefore uses a velvet display bust. Upload a real
campaign photo in **Admin → Store settings** whenever one is available. Full details, the asset list and the
replace-before-launch checklist are in **[docs/IMAGE-ASSETS.md](docs/IMAGE-ASSETS.md)**.

### AI product names

When a new product's first photo is uploaded, the admin suggests a short, premium name for it (for example
"Rosée Pendant"), using an AI vision model looking at the photo: **Google Gemini** (`gemini-3.8-flash`) when
`GEMINI_API_KEY` is set, otherwise Anthropic Claude (`claude-opus-5-5`) when `ANTHROPIC_API_KEY` is set. **The AI only suggests; the
admin decides.** The suggestion appears in a "Product name suggestion" card with the photo: **Use this name**,
**Edit name** or **Regenerate**. Nothing goes into the product's name until the admin approves it, a name the admin
types is never replaced unless they choose a suggestion instead, and a product can't be saved with an unapproved name.

* Regenerate keeps the same photo and type of piece and never repeats a name from the same session; names already
  used by other products are avoided too.
* Names are checked on the server: 2–4 words, no filler words, and no purity, weight, metal or gemstone claims
  (things a photo can't establish).
* The photo analysed is the unwatermarked original; the watermarking of uploads is unchanged.
* Requests go from the server only (`src/lib/server/ai-naming.ts`, with `ai-naming-gemini.ts` and
  `ai-naming-claude.ts`); keys are never sent to the browser. Both providers get the same brief and output format,
  and every answer goes through the same checks. Set `GEMINI_API_KEY` in Vercel to turn it on. Without a key, with
  a rejected key, or if the service is down, the card says so and products are named by hand as before.
* For an existing product, use **Suggest a name from the main photo** under Product name.
* If a Gemini model is busy (Google's "high demand" 503, no answer within 15 s, or a 429 quota), it isn't retried:
  the next model is asked at once, and the busy one is skipped for the next 15 minutes. While it rests, the model
  that answered last is asked first. Further models come from Google's list of models available to the key. This
  is remembered in the database, so it holds across server instances.

### Images

Photos are resized by the site itself: `next/image` uses a custom loader (`src/lib/image-loader.ts`) that points to
`/img?src=…&w=…` (`src/app/img/route.ts`, sharp, WebP). Each size is made once and then served from the CDN cache, so
there is no monthly transformation allowance to run out. (Vercel's Image Optimization is metered; when its free
allowance was used up, photos stopped loading with a 402 error.) Only the site's own images, at the widths next/image
requests, are accepted.

### Watermark

Every product image on the website carries the brand name, **LA LUXURY GOLD**, set in the wordmark's own lettering
(Cormorant Garamond capitals with the logo's wide spacing, as in `Wordmark` in `src/components/brand/Logo.tsx`), softly
visible and centred: about 86% of the width the site shows, in light letters (68% opacity) over a soft dark shadow, so
it reads the same way on light, dark and busy photos. The site shows product photos in portrait frames (4:5, and 5:6 for the main photo on wide
screens) filled edge to edge, so the name is sized to the part of the photo those frames show and is never trimmed off.
It is drawn into the pixels on the server
(`src/lib/watermark/core.ts`); nothing in the admin needs setting.

* **Uploads.** The admin uploads as before. The server stores the original file exactly as uploaded
  (`media_originals`) and the watermarked WebP the site serves (`media`). If the watermark can't be applied, the
  upload is refused, never stored without it. Saving a product re-checks that every uploaded image is watermarked.
  The homepage hero (Store settings) is not watermarked.
* **Existing uploads** (made before watermarking) are watermarked automatically the first time they are shown or their
  product is saved; their stored image is first kept as the original. Watermarks are always made from the original,
  so an image is never watermarked twice.
* **Built-in product photos.** Originals are in `assets/originals/products/` (not public); `npm run media` writes the
  watermarked copies to `public/images/laluxurygold/products/<name>.w1.webp`.
* **Changing the logo or the look.** Re-run `npm run watermark:logo` (captures the wordmark from the running site) if the
  logo changed, bump `WATERMARK_REVISION` in `src/lib/watermark/revision.ts`, then run `npm run media`. Image addresses
  include the revision, so no cached copy of the old version is shown; uploads are re-watermarked from their originals.
* Originals are kept at full size in the database. On Supabase's free plan (500 MB) that is roughly 50–100 phone photos;
  a paid plan, or exporting photos at about 2,000–3,000 px before uploading, leaves plenty of room.

To replace an image, drop a new file at the same key under `public/images/laluxurygold/` (products 4:5), then run:

```bash
npm run media                       # rebuild sizes + blur placeholders
npm run media -- --import ./photos  # or convert a folder of JPG/PNG to WebP first
```

### Navigation & listings

Shop (mega menu) · New Arrivals (`/new-arrivals`, pieces flagged "new") · Collections (mega menu) · Fine Jewellery
(`/fine-jewellery`, every category except bars) · Gold Bars · Our Story. Categories are managed in **Admin → Categories**
(the store starts with rings, necklaces, bracelets, earrings, jewellery sets and gold bars). Listings filter by category, purity, **size** (ring size, chain length
and bracelet size from the catalogue), price and availability. They sort five ways and load 12 pieces at a time,
loading more as you scroll. Product pages have a zoomable full-screen gallery (click or tap to magnify 2.4×), a
sticky purchase panel on desktop and a buy bar on phones.

## Configuration

Copy `.env.example` to `.env.local` and fill it in.

| Env var | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Password for `/admin` (admin is disabled until set) |
| `ADMIN_SESSION_SECRET` | Optional secret for signing admin sessions |
| `DATABASE_URL` | PostgreSQL connection string (required on serverless hosts); omit for local SQLite |
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for metadata, sitemap and structured data |
| `NEXT_PUBLIC_NGN_PER_USD` | Optional: naira rate used until one is saved in Store settings (default 1550) |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Optional public email |
| `PAYSTACK_SECRET_KEY` | Paystack secret key (`sk_live_…`), server only. Enables "Pay now" at checkout |
| `GEMINI_API_KEY` | Optional: turns on AI product-name suggestions in Admin → Products using Google Gemini (server only). `GEMINI_MODEL` overrides the model (default `gemini-3.8-flash`). The same key creates the AI **on-model photos** (picture generation is a paid Gemini feature: the key needs billing turned on in Google AI Studio); `GEMINI_IMAGE_MODEL` overrides that model (default `gemini-3.1-flash-image`) |
| `ANTHROPIC_API_KEY` | Optional alternative: product-name suggestions using Anthropic Claude, used when no Gemini key is set (server only) |
| `PRIVATE_ACCESS_SECRET` | Optional secret for fingerprinting Private Collection codes. If unset, a random one is generated and stored in the database. Changing it invalidates every issued code |
| `ORDER_WEBHOOK_URL` | Optional: also forward each order as JSON (CRM, email automation, Make/Zapier, Sheets…) |
| `NEWSLETTER_WEBHOOK_URL` | Receives newsletter sign-ups |
| `CONTACT_WEBHOOK_URL` | Receives contact-form messages |

Orders, messages and sign-ups are always saved to the database and shown in the admin. Webhooks are optional extras.

* **Currency**: USD (base) and NGN, defined in `store.ts`. The naira rate comes from `/admin → Store settings`.
* **Shipping**: methods are defined in `store.ts`. Rates are `null`, shown as "Confirmed with your order", until you set a flat rate.
* **WhatsApp**: the main number `08149734675` is used in international format (`+234 814 973 4675`, assumed Nigerian). UAE `+971 50 625 9597` and secondary `+234 814 966 6013` are listed on the contact page and in the footer. Change these in `store.contact`.

## Admin panel (`/admin`)

A private dashboard for running the store. Sign in at **`/admin`** with the password set in `ADMIN_PASSWORD`. The admin is disabled until that variable is set.

| Section | What it shows / does |
| --- | --- |
| **Dashboard** | Visitors on the site right now (updates every ~8 s), visitors and page views today and this week, revenue received, value of all orders, buyers and average paid order. Also: 14-day charts, a live activity stream, latest orders, and top pages, referrers, countries and devices. |
| **Visitors** | Today / 7 / 30-day traffic and a full visit log: time, page, anonymous visitor ID, new or returning, country, device, browser and source. |
| **Orders** | Every order with status tabs, search and CSV export. On the order page you see the items, totals, buyer contact (email, call, WhatsApp), delivery address and notes, and you can update the status with a note. |
| **Buyers** | Everyone who has ordered, with order count, total ordered, total paid and last order. CSV export. |
| **Products** | A searchable list (name, web address or category), 50 per page. Create, edit, hide/show and delete products. To hide, show or delete several at once, tick them (or tick the box in the header for the whole page, then **Select all … listed** to reach every page of a search) and click **Hide from store** (on the Hidden tab, **Show on store**) or **Delete**. Deleting asks you to confirm, and past orders keep their details. You can edit the name, web address, category, purity (18K, 21K, 22K, 24K, or **None** for pieces such as watches, which then show no purity anywhere on the store), weight, price (or "price on request"), availability (In stock, Only a few left, **Only 1 left … Only 5 left** — shown on the store as e.g. "Only 2 left", and no order can take more than that — Made to order, **Sold out** — shown on the store with a "Sold out" badge and button, and the piece cannot be ordered — or Unavailable), description, specifications, options with per-option price differences, collections and labels. You can also upload images or pick existing ones and reorder them. Uploads accept any picture format (JPG, PNG, iPhone HEIC/HEIF, WebP, AVIF, GIF, TIFF, BMP, SVG) at any size: the original file is kept untouched, the site shows a resized WebP with the LA Luxury Gold watermark, and large files are sent in pieces so they stay under the hosting platform's request limit. Changes go live on the store immediately. |
| **On-model photos** (Products) | Gemini AI pictures each piece worn by a model (a hand for rings, the neck for necklaces, the ear for earrings, the wrist for bracelets and watches; sets are worn together), from its main photo, keeping the face out of frame. Shoppers see the picture when they hover over a piece in the shop, and as the last photo in its product page gallery; it carries the LA Luxury Gold watermark like every product photo. A new product gets one automatically after it is first saved; the product form's **On-model photo (AI)** section shows it with **Create again** and **Remove**. **Products → On-model photos** creates them for every piece that has none, one after another with live progress (keep the page open; finished pieces stay done if you stop), and shows each piece beside its picture for a check. Gold bars and coins are left out. Each picture is billed to the Gemini account (a few US cents). |
| **Bulk upload** (Products → Bulk upload) | Add many products at once. Choose the batch's settings (category — or let the AI choose it from each photo — purity or None, availability, price, public shop or Private Collection, and whether to publish straight away or keep them hidden), then choose any number of photos. Each photo becomes a product; tick photos of the same piece and **Combine** them. Every photo is watermarked, and the AI suggests a different name for each piece (never repeating one in the batch or on the store). Check and edit each name, category, price and tagline, then **Create products**; a hidden batch can then be published in one go with **Publish these now**. |
| **Categories** | Add, rename, reorder and remove the categories shoppers browse by. They drive the shop filters, the Shop menu, the footer, the homepage tiles, each category's own page (`/collections/<name>`) and the category list in the product form. A new category's web address is made from its name; renaming keeps the address, so links keep working; the order is the menu order. A category that still has pieces can only be removed after choosing the category they move to (public, private and hidden pieces alike), and the store always keeps at least one category. Each category can have its own **cover photo** (any picture format, uploaded on the Categories page): it is the banner on the category's page and its tile on the homepage and the Collections page. Like the homepage hero, covers are kept at full quality without the product watermark; **Use the default cover** goes back to the built-in photo (starting categories) or the category's first piece. Categories are stored in the site settings (`meta` table, `setting:categories`). |
| **Collections** | Add, rename, reorder and remove the curated collections (The Signature Edit, Everyday Gold, The Gift Edit, Investment Gold to start). They drive the Collections menu, the shop's Collection filter, the Curated edits on the Collections page, each collection's own page (`/collections/<name>`) and the Collections tick boxes in the product form, where pieces are put in a collection. Renaming keeps the web address; the order is the menu order (the first two get photo tiles in the menu). Removing a collection only takes its pieces out of it; they stay on the store. Each collection can have its own **cover photo** (kept at full quality without the watermark); otherwise it shows its original photo (starting collections) or its first piece. A collection cannot share a name with a category, as both use `/collections/<name>`. Stored in the site settings (`meta` table, `setting:collections`). |
| **Private Access** | Invite customers to The Private Collection. Generate a unique code for a name, email or reference, optionally single-use and/or with an expiry date. Copy it or send it by WhatsApp or email. Then activate/deactivate, revoke, change the expiry or regenerate it, and see uses, active sessions, first use and last access. |
| **Homepage — the collections** (Store settings) | Change the collections heading (with its script word), the **View all** link and the words on each tile, then **Save and publish**. Each tile is a category: change its name, photo or order, or add and remove tiles, in **Categories**. |
| **Homepage — the gift edit** (Store settings) | Change the words (small heading, title, gold script word, button, label) and both photos of the homepage gifting section, then **Save and publish**. An empty title, button or label goes back to the original text; **Original photo** restores a photo. |
| **Testimonials** | Add, edit, hide or delete client testimonials. The homepage section is hidden until one is published. |
| **Store settings** | The naira-per-dollar exchange rate, and the homepage hero. By default the hero shows the campaign image; upload a photo (desktop, and optionally a portrait version for phones) to show it instead, or switch back at any time. |
| **Messages** / **Subscribers** | Contact-form messages (mark read, reply by email or WhatsApp) and newsletter sign-ups (CSV export). |

**New-order alerts.** When a customer places an order, every open admin page shows a pop-up and plays a soft chime. Click **Enable order alerts** in the sidebar to also get desktop notifications.

**Money.** No payment gateway is connected, so orders arrive as "Awaiting confirmation". "Revenue received" counts only orders you mark **Paid**, **Shipped** or **Delivered**. "Value of all orders" counts everything except cancelled orders.

**Visitor tracking** is first-party and anonymous: a random ID in the visitor's browser, with no IP addresses, cookies or third-party scripts. Bots and your own visits while signed in are ignored. Country appears when your host sends a location header (Vercel and Cloudflare do).

### Connecting Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor → New query**, paste **`supabase/schema.sql`** and click **Run**. It creates every table and enables Row Level Security, so Supabase's public API keys cannot read your orders or customers. It is safe to run again.
3. In **Project Settings → Database → Connection string**, copy the **Transaction pooler** URI (port `6543`) and replace `[YOUR-PASSWORD]`.
4. Set it as **`DATABASE_URL`** in your hosting environment (Vercel: *Settings → Environment Variables*), together with `ADMIN_PASSWORD`, then redeploy.
5. On first start the site copies the starting catalogue into `products`. Manage everything from `/admin` after that. The optional `product_overview` and `order_overview` views make the data easy to browse in Supabase's Table Editor.

The **project URL** (`https://<ref>.supabase.co`) is *not* the connection string. `DATABASE_URL` must look like:

```
postgresql://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```

The admin shows a **Database connected** line at the top of every page, or a clear error if the connection fails, for example a wrong password or the project URL pasted by mistake. **Vercel region.** `vercel.json` runs the site's server functions in Dublin (`dub1`), next to a Supabase project in `eu-west-1`, so each database query is a short hop instead of a transatlantic round trip. If your Supabase project is in another region, change it to the nearest Vercel region.

The app connects server-side with SSL, using a driver configured for the pooler (no prepared statements). Uploaded images are stored in the `media` table. Payments are not connected yet.

### Data storage

| Setting | Storage |
| --- | --- |
| `DATABASE_URL` set | **PostgreSQL** (Neon, Supabase, Railway, RDS…). **Required on Vercel and other serverless hosts.** |
| not set | A local **SQLite** file at `.data/llg.sqlite`, built into Node 22.13+. Fine for development or a single server; back the file up. |

The tables are created automatically, and the starting catalogue is copied into the database on first run. From then on, products are managed in the admin, and `src/lib/data/products.ts` is only the initial seed. Uploaded images are stored in the database and served from `/media/<id>`.

**Security.** Admin pages and APIs are protected twice: by `src/proxy.ts`, and again inside every page and action. Sessions are signed, HTTP-only cookies lasting 12 hours. Login attempts are rate-limited. Use a long, unique `ADMIN_PASSWORD`. Optionally set `ADMIN_SESSION_SECRET`; changing it signs every session out.

## The Private Collection

An invitation-only collection at **`/private`**. Customers enter the access code you sent them; after that they can browse the collection, open each piece, choose options, add to bag, check out and ask on WhatsApp.

* **Choosing pieces.** Tick **Private Collection only** on a product in Admin → Products. The product then never appears in the shop, collections, search, recommendations, the sitemap, the homepage, structured data or the public product API, and its public address (`/product/…`) returns 404. It is only served at `/private/product/…` to someone with access.
* **Codes.** Codes look like `LLG-7KQM-XR2D-9HTW`: 12 random characters (about 59 bits), generated on the server. Only an HMAC fingerprint and the last 4 characters are stored, so a code is shown once and can't be shown again (regenerate it if lost).
* **Sessions.** A valid code starts a secure, HTTP-only session (up to 30 days, never past the code's expiry). Every request re-checks the code, so deactivating, revoking, regenerating or expiring a code ends access immediately. Single-use codes can be redeemed once.
* **Abuse protection.** Failed attempts are limited to 8 per 15 minutes per network address, and the error never reveals whether a code exists, has expired or was revoked.
* **Server-side only.** Access is checked on the server for the pages, the private product API and order validation (orders with private pieces are refused without access). Signed-in admins can preview the collection.

## Checkout & payments

Checkout collects contact details, a delivery address with country selection, a shipping method and a payment option. Prices are
re-validated and recalculated on the server. **No payment is ever simulated.**

* **Pay now (Paystack).** Shown only when `PAYSTACK_SECRET_KEY` is set. The order is saved as **Awaiting payment** and a Paystack
  transaction is initialised on the server. The shopper is redirected to Paystack's hosted checkout (card, bank transfer, USSD…) and
  returns to `/checkout/complete`. The order is marked **Paid** only after the server verifies the transaction with Paystack, and only if
  the amount, currency and reference match what was requested. The signed webhook `/api/payments/paystack/webhook` settles payments
  even if the shopper never returns. Abandoned payments can be retried from the completion page. Shoppers pay **in the currency they are
  shopping in**. Dollar shoppers are charged in US dollars without conversion. Naira shoppers are charged in naira, converted at the Store
  settings rate exactly as displayed. US dollar payments must be enabled on the Paystack account. Until they are, Paystack refuses dollar
  transactions and the shopper is offered "Pay in naira" or "Pay with our team" instead. Pieces priced on request can't be paid online.
* **Confirm & pay with our team.** Submits an order request (`LLG-1A2B3C4D`). The team confirms the order and arranges payment
  directly with the customer.

### Setting up Paystack

1. In the Paystack Dashboard → Settings → API Keys & Webhooks, copy the **secret key** (`sk_live_…`). Never put it in code or share it in chat.
2. In Vercel → Project → Settings → Environment Variables, add `PAYSTACK_SECRET_KEY` (Production), and optionally
   `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` (`pk_live_…`, not required by the hosted checkout). Then redeploy.
3. In the same Paystack page, set the **Webhook URL** to `https://<your-domain>/api/payments/paystack/webhook`.
4. To accept **US dollar** payments, ask Paystack to enable USD on your account (this needs a USD settlement account).
5. Make one small live payment in each currency, and check that the orders show as **Paid** with their Paystack references in `/admin/orders`.

**Order tracking.** `/account` lets customers look up an order with its reference and email. They see its status, a progress timeline and the items. The lookup is rate-limited, and internal status notes are never shown.

## Performance

The site is tuned for slow mobile connections. On a simulated 1.6 Mbps / 300 ms network with a 4× slower CPU, the main content appears in about **1.5–1.7 s** on every storefront page. Admin page changes show a placeholder within about **0.1 s**, and the content arrives in under a second. How:

* Storefront pages are rendered when visited (`src/app/(store)/layout.tsx` calls `connection()`), not stored in
  Vercel's metered ISR cache: prebuilding every product page at each deploy, and marking every page stale on each product
  save, used up the ISR allowance. The data behind the pages (catalogue, settings, categories) is cached in server memory
  with `"use cache"` and refreshed by tag when the admin saves, so a page renders in well under 100 ms without a
  database query. The browser gets a trimmed catalogue (no long descriptions or specifications, at most two photos per
  piece); product pages get the full product. Product cards prefetch on hover/touch rather than on scroll.
  A missing piece streams the not-found page with status 200 and `noindex` (Next.js streaming behaviour).
* The shop and collection grids arrive as ready-made HTML, so products appear before JavaScript loads.
* Hero and scroll animations are pure CSS. The headline animates in on first paint, and the animation library loads in the background (`LazyMotion`).
* Fonts are trimmed to the weights in use (Cormorant 400/500, Corinthia 700, Manrope).
* Images are served as AVIF/WebP at the right size, with blur placeholders. Product hover photos load only on hover. Images are cached between visits.
* The hero is a single responsive image (separately composed for desktop and phones), fetched with high priority.
* Server functions run next to the database (`vercel.json` → `dub1`).

### Admin dashboard

Measured with a production-sized history (360,000 visits over 90 days, 3,000 orders) and a 50 ms round trip to the database:

| | Before | After |
| --- | --- | --- |
| Dashboard, server time | 332 ms (14 queries) | 125 ms (10 queries) |
| Visitors, last 30 days | 412 ms | 228 ms |
| First request on a new serverless instance | 2.2 s | 0.83 s |
| Messages / subscribers pages | 2.1 MB / 2.7 MB of HTML | 0.25 MB / 0.23 MB |

* **One round trip per query.** Query parameters are sent as PostgreSQL's `unknown` type, so the driver no longer makes an extra Describe round trip before every query; type lookups on new connections are off (`src/lib/db/client.ts`).
* **No waterfall.** Pages no longer wait for a separate database check; the status line loads alongside the page, and `error.tsx` shows the database diagnostics if a page's data can't be loaded.
* **Exact, cheaper statistics.** Unique visitors are counted per visitor first (hash aggregation instead of large sorts), backed by a `(day, visitor_id, is_new)` index. Finished days never change, so their totals are kept in `traffic_daily` and only yesterday and today are counted live. The dashboard takes today's figures from the daily series instead of a second set of queries.
* **Lists load what they show.** Order lists read summary columns only (not each order's full record); buyers, messages and subscribers are paginated, and their totals are counted in the database over every row rather than over the rows on screen. Orders have indexes for status tabs and charts.
* **Live updates.** The live feed uses 4 queries instead of 5, never overlaps a slow request, backs off when the server struggles, and keeps unchanged lists as they are so nothing re-renders needlessly. Order alerts reuse one audio context (they used to create a new one per alert).
* Uploaded images can be cached by the CDN (`s-maxage`), so thumbnails don't read the database on every view.

## Hosting on Namecheap

The site can also run on Namecheap shared hosting (Stellar plans) as a cPanel Node.js app, with no Vercel at all.
GitHub builds it on every push to `main` and sends the ready-built site over SSH (`.github/workflows/deploy-namecheap.yml`).
The workflow does nothing until the hosting details are saved in the repository settings. The full setup, the domain
switch and rollback are in **[docs/namecheap-hosting.md](docs/namecheap-hosting.md)**.

* `npm run build:hosting` builds the self-hosted version into `dist/hosting/` (`LLG_SELF_HOSTED=1`: a standalone
  server, so Vercel builds are unaffected).
* Several copies of the site may run at once on shared hosting. `hosting/cache-handler.cjs` keeps them in step, so a
  product saved in the admin shows everywhere at once.
* Resized photos are kept on disk (`IMG_CACHE_DIR`), because there is no CDN in front of the site.
* `/api/health` reports whether the site and its database are up.

## Testing

```bash
npm run build && npm start   # port 3000; or: npx next start -p 3100
BASE=http://localhost:3000 node tests/e2e.cjs                               # storefront
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/admin-e2e.cjs      # admin
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/private-e2e.cjs    # Private Collection
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/upload-e2e.cjs     # image uploads in every format
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/watermark-e2e.cjs  # automatic watermarking (uses the same DATABASE_URL as the server)
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/categories-e2e.cjs # Admin → Categories: add, rename, reorder, remove
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/collections-e2e.cjs # Admin → Collections: add, rename, photo, reorder, remove
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/purity-e2e.cjs     # gold purity "None"
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/stock-e2e.cjs      # "Only 1 left … Only 5 left" and "Sold out"
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/bulk-e2e.cjs       # bulk upload (with tests/mock-ai.cjs running)
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/bulk-actions-e2e.cjs # hiding, showing and deleting several products at once
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/gift-edit-e2e.cjs    # editing the homepage gift edit section
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/home-collections-e2e.cjs # editing the homepage collections section
node tests/mock-ai.cjs &   # stand-in Gemini/Claude API; start the site with GEMINI_API_KEY=test-key GEMINI_BASE_URL=http://localhost:4020
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/naming-e2e.cjs     # AI product names (PROVIDER=claude with ANTHROPIC_* instead)
BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/on-model-e2e.cjs   # AI on-model photos (run last; needs tests/mock-ai.cjs)
```

Both suites require Playwright with Chromium. The admin suite creates and deletes a test product and places test orders, so run it against a development database, not production.

The storefront suite covers:

* **Crawl**: every page in the sitemap and app returns 200, with no broken images, no SVGs standing in for photographs, and no broken internal links or console errors.
* **Shop**: filters (including size), sorting, progressive loading, empty state, the curated listings, navigation, the hero photograph, instant search and accent-insensitive search.
* **Cart and checkout**: variant validation, cart drawer, quantity and subtotal updates, persistence across reloads, wishlist, checkout validation, country-dependent shipping, order submission, and API validation.
* **Forms**: newsletter consent and contact form.
* **Mobile**: menu, filter drawer and quick add, plus horizontal-overflow checks on key pages.

The Private Collection suite marks one piece private for the run (and makes it public again at the end). It checks:

* **No public exposure**: the piece's public URL is 404, and it is absent from the homepage, shop, collections, search, sitemap and the private API without a session. Orders containing it are refused without access.
* **Access**: invalid, forged, deactivated, revoked, regenerated, expired and single-use codes; sessions ending immediately when a code changes; leaving the collection; rate limiting after 8 failed attempts.
* **Invited client journey**: unlock, collection, private product page, add to bag, checkout and order. Also admin usage tracking and admin preview.

## Launch checklist

- [ ] Replace the product renders with photographs of the real pieces and untick "Images are studio renders" (see docs/IMAGE-ASSETS.md)
- [ ] Optional: upload a real model campaign photo as the homepage hero (Admin → Store settings)
- [ ] Review product names, weights, sizes and prices in the admin
- [ ] Set the naira exchange rate in Store settings
- [ ] Confirm the WhatsApp/phone country codes and add a contact email
- [ ] Confirm shipping rates and timelines and the policy texts (legal review)
- [ ] Set `ADMIN_PASSWORD` and a production `DATABASE_URL` (PostgreSQL)
- [ ] Set `PAYSTACK_SECRET_KEY` in Vercel, add the webhook URL in Paystack, and make one small live test payment
- [ ] Add real client testimonials (with permission) in the admin
- [ ] Set `NEXT_PUBLIC_SITE_URL` and add analytics/cookie consent if required
