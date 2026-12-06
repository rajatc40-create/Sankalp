# Sankalp OS — Vercel + Mobile PWA + Telegram Alerts Setup Guide

Built around Sandeep Swadia's **5-Horizon Goal System (`Year → Quarter → Month → Week → Day`)** + **10-Year Vision Bridge**.

---

## Step 1: Create Your Telegram Bot (2 Minutes)
1. Open Telegram and message **`@BotFather`** → send `/newbot` → choose a name (e.g., `Sankalp OS`) and username (ending in `bot`) → copy your **`TELEGRAM_BOT_TOKEN`**.
2. Open **`@userinfobot`** (or message your new bot and visit `https://api.telegram.org/bot<TOKEN>/getUpdates`) → copy your numeric **`TELEGRAM_CHAT_ID`**.
3. Send `/start` once to your new bot so it has permission to message you.

---

## Step 2: Deploy to Vercel + Free Cloud Database (Upstash Redis)
1. Push the `horizon-os/` folder to a GitHub repository (or deploy directly via Vercel).
2. In **Vercel Dashboard** → **Add New Project** → select your repository (Root Directory: `horizon-os` if inside a monorepo, or `/` if `horizon-os` is repo root).
3. Add a free **Upstash Redis** database from **Vercel Storage / Marketplace** (it automatically adds `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` — or `KV_REST_API_URL` & `KV_REST_API_TOKEN` — to your project!).
4. In **Vercel Project Settings → Environment Variables**, add:
   * `TELEGRAM_BOT_TOKEN` = `<your BotFather token>`
   * `TELEGRAM_CHAT_ID` = `<your numeric chat id>`
   * `CRON_SECRET` = `<any random password string>` *(optional but recommended)*
5. Click **Redeploy**.

---

## Step 3: Enable Flexible Custom Alert Times (Works Free on Vercel Hobby!)
* `vercel.json` triggers `/api/cron` automatically at **07:00 AM IST** (`30 1 * * *` UTC) and **09:00 PM IST** (`30 15 * * *` UTC).
* Because you also want **Sunday 8:00 PM** + the freedom to **change Morning / Evening / Sunday times anytime from your mobile app**:
  * **Option A (GitHub Actions — Already Included!):** In your GitHub Repo → **Settings → Secrets and variables → Actions**, add `VERCEL_APP_URL` (`https://your-app.vercel.app`) and `CRON_SECRET`. GitHub Actions will automatically ping `/api/cron` every 15 minutes for free!
  * **Option B (cron-job.org — 1 Minute Setup):** Create a free account on `cron-job.org` → add a job every **10 or 15 minutes** calling `https://your-app.vercel.app/api/cron?secret=YOUR_CRON_SECRET`.
* Inside `/api/cron`, each alert (`morning`, `evening`, `sunday`, `nmt`) checks your **latest saved IST time** from the app and sends **exactly once per day**.

---

## Step 4: Install on Mobile Phone (PWA)
1. Open `https://your-app.vercel.app` in **Chrome (Android)** or **Safari (iPhone)**.
2. Tap **Menu (⋮) → "Add to Home screen" / "Install app"** (on iPhone: **Share → Add to Home Screen**).
3. Open **Alerts tab** inside the app → enter your Vercel App URL → tap **📲 Send Test Alert** to confirm Telegram works!
