# Hosting on Namecheap (Stellar Plus)

The site runs on Namecheap shared hosting as a cPanel **Node.js app**. GitHub builds it on every push to `main` and
sends the ready-built site to the hosting over SSH (`.github/workflows/deploy-namecheap.yml`), so the hosting never has
to install packages or build anything. Shared hosting doesn't have the memory to build the site itself.

Data does not move: products, orders, photos and settings stay in Supabase, exactly as on Vercel.

**Keep Vercel running until step 6.** The domain still points to Vercel, so visitors see no change while you set up
and test the Namecheap copy.

## 1. Create a test address (5 minutes)

1. cPanel → **Domains** → **Create A New Domain**, enter `new.laluxurygoldworld.com`. Untick "Share document root".
2. If the domain's nameservers are **Namecheap BasicDNS**, also go to Namecheap → Domain List → Manage → **Advanced DNS** →
   Add New Record: type **A**, host **new**, value: your hosting's IP address (cPanel's right-hand column, *Shared IP Address*).
   If the nameservers are Namecheap's **web hosting DNS**, cPanel adds this record for you.
3. cPanel → **SSL/TLS Status** → **Run AutoSSL**, so the test address works over https.

## 2. Create the Node.js app

cPanel → **Setup Node.js App** → **Create Application**:

| Setting | Value |
|---|---|
| Node.js version | the highest offered (22 or newer; 20.9 is the minimum) |
| Application mode | Production |
| Application root | `laluxurygold` |
| Application URL | `new.laluxurygoldworld.com` (changed to the real domain in step 6) |
| Application startup file | `app.js` |

Then add these **Environment variables**, copying the values from Vercel → Project → Settings → Environment Variables:

| Name | Notes |
|---|---|
| `DATABASE_URL` | Supabase → Connect → Transaction pooler string |
| `ADMIN_PASSWORD` | **choose a new, strong password**; the old one has been shared |
| `ADMIN_SESSION_SECRET` | if Vercel has one; otherwise any long random text |
| `PRIVATE_ACCESS_SECRET` | **only if Vercel has it, copied exactly**, or Private Collection invitation codes stop working |
| `PAYSTACK_SECRET_KEY` | if online payment is on |
| `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | for AI product names |
| `ORDER_WEBHOOK_URL` | if Vercel has it |
| `MALLOC_ARENA_MAX` | `2` (keeps the photo tools' memory use low on shared hosting) |

Vercel hides "Sensitive" values. For those, take the value from where it came from (Supabase, Paystack, Google AI Studio)
rather than from Vercel.

Click **Create**. Don't click "Run NPM Install": the deploy brings everything the site needs.

## 3. Let GitHub reach the hosting (SSH key)

1. cPanel → **SSH Access** → **Manage SSH Keys** → **Generate a New Key**. Name it `github-deploy` and choose a key
   password. (If cPanel has **Manage Shell**, make sure SSH is enabled there.)
2. Back in Manage SSH Keys, find `github-deploy` under *Public Keys* → **Manage** → **Authorize**.
3. Under *Private Keys*, `github-deploy` → **View/Download**, and copy the whole key, including the `-----BEGIN` and `-----END` lines.

## 4. Save the hosting details in GitHub

GitHub → this repository → **Settings** → **Secrets and variables** → **Actions**.

**Secrets** tab, **New repository secret**:

| Name | Value |
|---|---|
| `NAMECHEAP_SSH_KEY` | the private key from step 3 |
| `NAMECHEAP_SSH_PASSPHRASE` | the key password from step 3 |
| `DATABASE_URL` | optional: the same value as in step 2. The sitemap is then built from the live catalogue straight away rather than within the hour. |

**Variables** tab, **New repository variable**:

| Name | Value |
|---|---|
| `NAMECHEAP_HOST` | the server name from cPanel's right-hand column or Namecheap's welcome email, such as `server123.web-hosting.com` |
| `NAMECHEAP_USER` | your cPanel user name (cPanel's right-hand column, *Current User*) |
| `NAMECHEAP_SITE_URL` | `https://new.laluxurygoldworld.com` (only ever an address that reaches the Namecheap copy) |

Optional variables: `NAMECHEAP_SSH_PORT` (default `21098`), `NAMECHEAP_APP_DIR` (default `laluxurygold`),
`NAMECHEAP_DOMAIN` (default `laluxurygoldworld.com`),
`NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_NGN_PER_USD`, `NEXT_PUBLIC_STORE_TIME_ZONE`. These public settings are built
into the pages, so they belong here rather than in cPanel.

## 5. Deploy and test

GitHub → **Actions** → **Deploy to Namecheap** → **Run workflow**. A deploy takes about 5 minutes. It:

1. builds the site;
2. uploads it into `laluxurygold/releases/<version>`;
3. checks that the server can run it (Node.js version, photo library);
4. switches `laluxurygold/current` to the new version and restarts the app;
5. opens `https://www.laluxurygoldworld.com/api/health` (and `NAMECHEAP_SITE_URL`, if set), and puts the previous
   version back if the new one doesn't answer at either.

If any step fails, the site that was already live stays live.

Then test `https://new.laluxurygoldworld.com`: browse the shop, sign in to `/admin`, edit a product, try a bulk upload,
and place a test order.

From now on every push to `main` deploys to both Vercel and Namecheap, until Vercel is removed in step 7.

## 6. Switch the domain

1. cPanel → Setup Node.js App → edit the app → **Application URL**: `laluxurygoldworld.com` → Save → Restart.
2. Point the domain at the hosting, in the same place as step 1.2 (Advanced DNS, or cPanel → Zone Editor):
   * delete the Vercel records: **A** `@` → `216.198.79.1`, and **CNAME** `www` → `…vercel-dns…`;
   * add **A** `@` → your hosting IP, and **CNAME** `www` → `laluxurygoldworld.com`.
3. Within an hour or so, cPanel → SSL/TLS Status → **Run AutoSSL** for `laluxurygoldworld.com` and `www.laluxurygoldworld.com`.
4. cPanel → Domains → turn on **Force HTTPS Redirect** for the domain.
5. In GitHub, delete the `NAMECHEAP_SITE_URL` variable (the deploy always checks `https://www.laluxurygoldworld.com`).

DNS changes reach everyone within a few hours. Vercel keeps serving anyone not yet switched, so nobody sees an outage.

## 7. Remove Vercel

After a few days with no problems, go to Vercel → Project → Settings → **Delete Project**. This also stops Vercel
deploying on every push.

## Everyday notes

* **Changing a setting** (cPanel environment variable): click **Restart** on the app afterwards.
* **Roll back**: GitHub → Actions → open an earlier successful "Deploy to Namecheap" run → **Re-run all jobs**.
  Or over SSH: `cd ~/laluxurygold && ln -sfn releases/<older> current && touch tmp/restart.txt`.
* **Logs**: cPanel → Setup Node.js App shows the app's log file path. `~/laluxurygold/stderr.log` is the usual place.
* **Health check**: `https://www.laluxurygoldworld.com/api/health` answers
  `{"ok":true,"database":"ok","store":"supabase","admin":"set",…}`. If `admin` says `missing`, or the site won't start
  with "DATABASE_URL is not set" in its log, the app isn't getting its environment variables. In Setup Node.js App, edit
  the app, check that each variable is listed, click **Save** at the top, then **Restart**. (For local testing without a
  database, `LLG_ALLOW_LOCAL_DB=1` lets the self-hosted build use a local file.)
* **Resized photos** are kept in `~/laluxurygold/cache/img`. They can be deleted at any time and are made again on demand.
* **"Resource limit reached" or 503 errors** mean the plan's memory or CPU limit was hit. Usually this is brief, during
  a large bulk upload. If it happens often, upgrade the plan or move to a Namecheap VPS. The same release runs there unchanged.

## How it works

* `next.config.ts`: `LLG_SELF_HOSTED=1` builds a standalone server. Vercel builds are unaffected.
* `hosting/app.js`: the startup file cPanel runs. It starts `current/server.js`.
* `hosting/cache-handler.cjs`: the host can run several copies of the site at once, each with its own memory. When the
  admin saves a product, the change is written to a small shared log, and every copy checks that log before reading its
  cached catalogue. All copies show the change at once.
* `src/app/img/route.ts`: with no CDN in front, resized photos are kept on disk (`IMG_CACHE_DIR`), so each size is
  made only once.
* **LiteSpeed cache**: photos, scripts, fonts and videos carry an `X-LiteSpeed-Cache-Control` header, and each deploy
  adds `CacheLookup on` to the domain folder's `.htaccess` (once, keeping a copy as `.htaccess.before-llg-cache`). After
  the first request, the web server answers those files itself without waking the site. Pages are never kept. To clear
  it: cPanel → LiteSpeed Web Cache Manager → Flush All (or a new deploy, since script names change).
* `scripts/build-hosting.mjs`: builds and assembles `dist/hosting/` (`app.js` plus `release/`).
* `hosting/check.cjs`: the pre-switch server check.
