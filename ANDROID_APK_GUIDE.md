# CodeByTushu — Android APK + GitHub OTA Update Guide

Is setup se aapko Chrome/browser kholne ki zaroorat nahi padegi — aapke phone par **standalone `CodeByTushu` Android App (.apk)** chalega, aur updates seedha **GitHub OTA** se milenge.

## 1. Live Backend + Web App (Vercel)
1. Is folder ko GitHub par push karein (`codebytushu/autodm-app` ya apni repo).
2. Vercel par repo import karein aur Environment Variables (`ADMIN_EMAIL=codebytushu@gmail.com`, `ADMIN_PASSWORD=Kavi@2196`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, Meta & Google keys) set karein.
3. Aapko ek live URL milega, jaise: `https://codebytushu.vercel.app/tracker`.

## 2. Bina Android Studio Ke APK Banana (GitHub Actions)
1. GitHub Repo Settings → **Secrets and variables → Actions → Variables** mein ek variable banayein:
   - Name: `APP_URL`
   - Value: `https://codebytushu.vercel.app/tracker`
2. Ab jab bhi aap naya version tag push karenge (ya GitHub Actions tab se manually **Run workflow** dabayenge):
   ```bash
   git tag v0.1
   git push origin v0.1
   ```
   *(Version progression: `v0.1` → `v0.2` → ... → `v0.20` → `v1.0`)*
   GitHub Actions automatically **`CodeByTushu-Admin.apk`** build karke **GitHub Releases** mein upload kar dega!
3. Pehli baar `CodeByTushu-Admin.apk` phone mein install kar lein.

## 3. GitHub OTA Updates Kaise Kaam Karenge?
- **Web/UI Updates**: Jab bhi aap GitHub `main` par code push karenge, Vercel auto-deploy karega aur aapka Android app khulte hi naya UI dikhayega (instant OTA!).
- **APK Updates**: App ke **Profile → App Updates (GitHub OTA)** mein apna GitHub repo (`owner/repo`) save karein aur **`Update`** icon par tap karein. Naya release milte hi **`Download APK / Apply OTA`** button aa jayega!
