# 🚀 CodeByTushu - Instagram Automation & Growth Setup Guide

Yeh system specifically aapke Instagram account **[@codebytushu](https://instagram.com/codebytushu/)** ke liye design kiya gaya hai. Isme content generation, automated posting, aur follower growth sab included hai.

---

## 📁 System Architecture (Kya setup ho chuka hai)

1. **`templates/index.html`** - **Visual Post Generator Studio**
   - 1080x1350 (4:5 Portrait) aspect ratio (Instagram pe square se 40% zyada screen space leta hai aur reach double karta hai).
   - Dark Neon Cyber Theme matching your profile (JS badges, glowing borders, code editor with macOS dots, clean typography).
   - 1-Click **"Download High-Res Post (PNG)"** & **"Copy Caption & Hashtags"**.
2. **`content-calendar.json`** - **Pre-loaded Viral Content Bank**
   - JavaScript Cheatsheets, LeetCode Daily Solutions, React Tips, CSS 1-Liners, aur "Guess the Output" Quizzes.
3. **`generator.js`** - Command line manager for content.
4. **`poster.js`** - Official Meta Instagram Graph API Auto-publisher.
5. **`config.example.json`** - API configuration template.

---

## 🔑 Aapko Mujhe Kya Dena Hoga? (Required from You)

### Option 1: 100% Automatic Direct Publishing (Zero Manual Touch)
Agar aap chahte ho ki script direct aapke Instagram pe post upload kar de, toh Meta ka official Graph API use hota hai:

1. **Instagram Account Type**:
   - Aapka account already **Professional / Product / Service** hai (Verified from screenshot ✅).
2. **Facebook Page Link**:
   - Aapke Instagram account ko ek Facebook Page se link karna hoga (Instagram Settings -> Account -> Linked Accounts / Switch to Professional).
3. **Meta Developer Credentials**:
   - [developers.facebook.com](https://developers.facebook.com) pe jaakar ek free App create karke:
     - `INSTAGRAM_ACCOUNT_ID`
     - `ACCESS_TOKEN` (Long-lived Page Token with `instagram_content_publish` permission).
   - *Note: Agar aapko Meta Developer setup me help chahiye, main step-by-step screenshots aur links ke saath guide kar dunga!*

---

### Option 2: 1-Click Post Studio (No API Keys Needed - Instant Start)
Agar aap abhi bina Meta Developer account banaye turant start karna chahte hain:
1. Bas browser me `templates/index.html` open karein.
2. Koi bhi Day select karein (Day 1 - Day 8 ready hai, aap custom code bhi daal sakte hain).
3. **"Download High-Res Post (PNG)"** dabayein aur **"Copy Caption"** click karein.
4. Instagram app ya desktop web se post kar dein (takes only 30 seconds!).

---

### Content ke liye aapko kya share karna hai:
1. **Your Logo / PNG**: Agar aapke paas CodeByTushu ka transparent logo file hai, toh yahan folder me daal dein, hum use post me embed kar denge.
2. **Your Web Dev Projects**: Agar aapne koi Web Dev ya UI project banaya hai jisko promote karna hai, uska code snippet ya screenshot share karein.
3. **Preferred Topics**: Aapko kis topic par focus karna hai? (JavaScript, LeetCode DSA, React, Web Dev Roadmaps, etc.)

---

## 📈 0 Se 10k Followers Kaise Gain Karein (Growth Strategy)

1. **Reels (Reach Booster - 60% Focus)**:
   - Static images Explore tab par kam aati hain, par **Reels** non-followers tak bohot tezi se jaati hain.
   - Code snippet ka 7-10 second ka screen recording banayein with trending tech sound.
2. **Carousels for "Saves" (30% Focus)**:
   - Educational carousels (e.g. "5 Array Methods", "LeetCode #1 Breakdown") log **Save** karte hain.
   - Instagram algorithm "Saves" ko sabse zyada value deta hai.
3. **"Guess the Output" Quizzes**:
   - Comments trigger hote hain (log argue karte hain ki answer kya hoga). Comments badhne se post viral ho jaati hai!
4. **Hashtag & SEO Magic**:
   - Caption ke first 2 lines me core search keywords rakhein (e.g., *JavaScript tips*, *LeetCode daily*, *Frontend developer*).

---

## 🛠 Quick Commands:

```bash
# Content calendar dekhne ke liye:
node generator.js list

# Kisi particular post ki details dekhne ke liye:
node generator.js show 1

# Instagram connection test karne ke liye:
node poster.js check
```
