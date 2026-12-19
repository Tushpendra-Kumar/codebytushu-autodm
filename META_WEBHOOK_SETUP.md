# CodeByTushu — 24/7 Meta Graph API + Cloud Webhook Setup Guide

Yeh engine bina SuperProfile/ManyChat ke **100% aapke khud ke server** par 24/7 Instagram Comment-to-DM + Public Reply + Live Tracker chalata hai.

## 1. Local Run & Live Tracker
```bash
npm start
```
- **Live Tracker & Control Center**: `http://localhost:3000/tracker`
- **Creator Studio**: `http://localhost:3000/templates/index.html`
- **Webhook Endpoint**: `http://localhost:3000/api/automation/webhook`

## 2. 24/7 Cloud Deployment (Render / Railway / Fly.io)
Repo mein `render.yaml` aur `Dockerfile` ready hain:
1. Code ko private GitHub repo mein push karein (`config.json` aur `.env` `.gitignore` mein hain).
2. Render.com par **New Blueprint** ya **Web Service** banayein aur repo connect karein.
3. Environment Variables set karein (`.env.example` ke according):
   - `IG_ACCOUNT_ID` — Instagram Business/Creator Account ID
   - `META_ACCESS_TOKEN` — Long-Lived Page/IG Access Token (`instagram_basic`, `instagram_manage_comments`, `instagram_manage_messages`)
   - `META_VERIFY_TOKEN` — Koi bhi secret string (e.g., `codebytushu_verify_token`)
   - `META_APP_SECRET` — Meta App Settings > Basic > App Secret (HMAC-SHA256 signature verification ke liye)
   - `AUTOMATION_MODE` — `live` (ya testing ke liye `dry_run`)
   - `AUTO_PUBLIC_REPLY` — `true` (DM ke saath comment par public reply bhi bhejega)

## 3. Meta Developer App Webhook Setup
1. [developers.facebook.com](https://developers.facebook.com/) par apna App kholein (**Business** type).
2. **Instagram** / **Webhooks** product add karein.
3. **Callback URL** mein apna cloud URL daalein:
   `https://<your-domain>/api/automation/webhook`
4. **Verify Token** mein wahi `META_VERIFY_TOKEN` daalein jo server par set hai -> **Verify and Save** dabaiye.
5. **Webhook Fields** mein `comments` (aur chahein toh `live_comments`) ko **Subscribe** karein.

## 4. Safety & Built-in Protections
- **X-Hub-Signature-256 HMAC Verification**: `META_APP_SECRET` set hone par sirf authentic Meta requests accept hoti hain.
- **Self-Comment Guard**: `@codebytushu` ke khud ke replies par trigger nahi hota (zero infinite loop).
- **Idempotency / Deduplication**: Same `commentId` par Meta retry aane par duplicate DM nahi jaata.
- **No Fake Links**: Agar kisi keyword rule mein valid resource link/info nahi hai, toh viewer ko fake link nahi jaata.
