/**
 * CodeByTushu AI-Powered Dynamic CTA & Comment Automation Engine
 *
 * Responsibilities:
 *  1. Manage video <-> CTA <-> keyword <-> resource mappings (data/cta-mappings.json)
 *  2. Manage the ready-to-post/ output folder for completed reels, PNGs, PDFs & packs
 *  3. Analyze video title, script/code, transcript/notes & discussed topics to
 *     independently generate topic-specific CTA messages and short keywords
 *  4. Enforce strict missing-resource safety (never fabricate links or promise
 *     undeliverable resources; emit pending-resource notifications instead)
 *  5. Detect comment keywords and resolve exact mapped resource delivery payloads
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const storage = require('./storage');

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const MAPPINGS_PATH = path.join(DATA_DIR, 'cta-mappings.json');
const EVENTS_PATH = path.join(DATA_DIR, 'automation-events.json');
const READY_DIR = path.join(ROOT_DIR, 'ready-to-post');
const OUTPUT_DIR = path.join(ROOT_DIR, 'output');
const CALENDAR_PATH = path.join(ROOT_DIR, 'content-calendar.json');
const TRACKER_MD_PATH = path.join(ROOT_DIR, 'records', '05_SuperProfile_AutoDM_Tracker.md');
const CONFIG_PATH = path.join(ROOT_DIR, 'config.json');

const automationEvents = new EventEmitter();
automationEvents.setMaxListeners(50);

function ensureDirectories() {
  [DATA_DIR, READY_DIR, OUTPUT_DIR].forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
}

function slugify(text) {
  return String(text || 'reel')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52) || 'reel';
}

function normalizeKeyword(keyword) {
  return String(keyword || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
}

function isPlaceholderValue(val) {
  const s = String(val || '').trim();
  if (!s) return true;
  return /\[?paste[_\s-]|your[_\s-]|\.\.\.|example\.com\/fake|placeholder/i.test(s);
}

function isValidResourceUrl(url) {
  const s = String(url || '').trim();
  if (!s || isPlaceholderValue(s)) return false;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (_) {
    return false;
  }
}

function isValidResourceConfigured(item = {}) {
  if (isValidResourceUrl(item.resourceLink)) return true;
  const info = String(item.resourceInfo || '').trim();
  return info.length >= 12 && !isPlaceholderValue(info);
}

function buildSafeBrandingCta(title = '') {
  const cleanTitle = String(title || '').trim();
  if (cleanTitle) {
    return 'Is reel ko Save karein 📌 aur daily coding & career updates ke liye @codebytushu follow karein!';
  }
  return 'Save this reel 📌 & follow @codebytushu for daily coding & tech career tips!';
}

/**
 * Seed initial mappings from existing SuperProfile AutoDM tracker & content calendar
 * without overwriting any user-edited mappings.
 */
function buildInitialMappings() {
  const seeded = [];
  const seenIds = new Set();

  if (fs.existsSync(TRACKER_MD_PATH)) {
    try {
      const md = fs.readFileSync(TRACKER_MD_PATH, 'utf8');
      const lines = md.split(/\r?\n/);
      for (const line of lines) {
        if (!line.trim().startsWith('|')) continue;
        const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
        if (cells.length < 5) continue;
        const rawKw = cells[0].replace(/[`*]/g, '').replace(/\(Legacy\)/i, '').trim();
        if (!rawKw || rawKw.toLowerCase() === 'keyword' || rawKw.startsWith(':---')) continue;

        const keyword = normalizeKeyword(rawKw);
        const topicTitle = cells[1].replace(/`/g, '').trim();
        const pdfFile = cells[2].replace(/`/g, '').trim();
        const rawDrive = cells[3].replace(/`/g, '').trim();
        const resourceLink = isValidResourceUrl(rawDrive) ? rawDrive : '';
        const statusCell = cells[4] || '';
        const isLegacyActive = /Enabled/i.test(statusCell) && keyword === 'CODE';
        const id = slugify(topicTitle) || keyword.toLowerCase();

        if (seenIds.has(id)) continue;
        seenIds.add(id);

        const resourceInfo = isLegacyActive
          ? 'JS Logical Operators code notes & explanation (Active on Post #44 via SuperProfile AutoDM)'
          : '';

        const resourceConfigured = isValidResourceUrl(resourceLink) || Boolean(resourceInfo);
        seeded.push({
          id,
          postSlug: id,
          videoTitle: topicTitle,
          category: inferCategoryFromText(topicTitle),
          reelUrl: '',
          ctaEnabled: true,
          ctaKeyword: keyword,
          ctaText: buildFallbackCtaText(topicTitle, keyword, ''),
          promisedResource: `${topicTitle} — notes, code examples & resource link`,
          resourceTitle: pdfFile && pdfFile !== '—' ? pdfFile : `${topicTitle} Resource`,
          resourceLink,
          resourceInfo,
          resourceFile: pdfFile && pdfFile !== '—' ? pdfFile : '',
          resourceConfigured,
          status: resourceConfigured ? 'active' : 'pending_resource',
          matchMode: 'word',
          source: 'superprofile-tracker',
          triggerCount: isLegacyActive ? 1 : 0,
          updatedAt: new Date().toISOString()
        });
      }
    } catch (_) {}
  }

  if (fs.existsSync(CALENDAR_PATH)) {
    try {
      const calendar = JSON.parse(fs.readFileSync(CALENDAR_PATH, 'utf8'));
      if (Array.isArray(calendar)) {
        calendar.forEach((post) => {
          const id = slugify(post.title);
          if (seenIds.has(id)) return;
          seenIds.add(id);
          const analysis = analyzeContextOffline({
            title: post.title,
            subtitle: post.subtitle,
            category: post.category,
            script: post.code,
            discussedTopics: post.keyPoints || []
          });
          seeded.push({
            id,
            postSlug: id,
            videoTitle: post.title,
            category: (post.category || 'JAVASCRIPT').toUpperCase(),
            reelUrl: '',
            ctaEnabled: true,
            ctaKeyword: analysis.ctaKeyword,
            ctaText: analysis.ctaText,
            promisedResource: analysis.promisedResource,
            resourceTitle: `${post.title} Notes & Code`,
            resourceLink: '',
            resourceInfo: '',
            resourceFile: `codebytushu_${id}_notes.pdf`,
            resourceConfigured: false,
            status: 'pending_resource',
            matchMode: 'word',
            source: 'content-calendar',
            triggerCount: 0,
            updatedAt: new Date().toISOString()
          });
        });
      }
    } catch (_) {}
  }

  return seeded;
}

function loadStore() {
  ensureDirectories();
  if (!fs.existsSync(MAPPINGS_PATH)) {
    const initial = {
      version: 1,
      updatedAt: new Date().toISOString(),
      mappings: buildInitialMappings(),
      triggerLogs: []
    };
    fs.writeFileSync(MAPPINGS_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(MAPPINGS_PATH, 'utf8'));
    if (!Array.isArray(raw.mappings)) raw.mappings = [];
    if (!Array.isArray(raw.triggerLogs)) raw.triggerLogs = [];
    return raw;
  } catch (_) {
    return { version: 1, updatedAt: new Date().toISOString(), mappings: [], triggerLogs: [] };
  }
}

function saveStore(store) {
  ensureDirectories();
  store.updatedAt = new Date().toISOString();
  fs.writeFileSync(MAPPINGS_PATH, JSON.stringify(store, null, 2), 'utf8');
  return store;
}

function inferCategoryFromText(text) {
  const s = String(text || '').toLowerCase();
  if (/hr email|job|apply|resume|career|hiring|referral/.test(s)) return 'CAREER / JOBS';
  if (/python|django|flask|pandas/.test(s)) return 'PYTHON';
  if (/sql|mysql|postgres|database|mongo/.test(s)) return 'DATABASE / SQL';
  if (/react|next\.js|nextjs|jsx|hook/.test(s)) return 'REACT';
  if (/node|express|jwt|backend|api/.test(s)) return 'NODE.JS';
  if (/css|flexbox|grid|tailwind/.test(s)) return 'CSS3';
  if (/html|semantic|seo/.test(s)) return 'HTML5';
  if (/leetcode|dsa|two sum|algorithm|tree|graph/.test(s)) return 'DSA';
  return 'JAVASCRIPT';
}

/**
 * Dynamic, non-limited Context & Keyword Analyzer (offline/fallback when Gemini key absent)
 */
const ENTITY_RULES = [
  { pattern: /\b(hr\s*email|email\s*id|recruiter\s*email|cold\s*email|company\s*email)\b/i, keyword: 'EMAIL', intent: 'hr_emails', need: 'companies ki HR email IDs, official career links aur complete company details', channel: 'Gmail/DM par' },
  { pattern: /\b(resume|cv|ats\s*resume|portfolio)\b/i, keyword: 'RESUME', intent: 'resume_kit', need: 'ATS-friendly resume template, checklist aur formatting guide', channel: 'DM me' },
  { pattern: /\b(hiring|job\s*apply|career\s*link|referral|opening|vacancy|internship)\b/i, keyword: 'JOBS', intent: 'job_links', need: 'official career links, company details aur apply guide', channel: 'DM me' },
  { pattern: /\b(python|django|fastapi|flask|pandas|numpy)\b/i, keyword: 'PYTHON', intent: 'python_guide', need: 'Python ke practical examples, source code aur complete notes', channel: 'DM me' },
  { pattern: /\b(sql|mysql|postgres|postgresql|sqlite|database\s*query|joins)\b/i, keyword: 'SQL', intent: 'sql_guide', need: 'SQL queries, practical examples aur cheat sheet notes', channel: 'DM me' },
  { pattern: /\b(typescript|tsconfig|generics)\b/i, keyword: 'TS', intent: 'typescript_guide', need: 'TypeScript examples, type patterns aur implementation guide', channel: 'DM me' },
  { pattern: /\b(next\.?js|app\s*router|server\s*actions)\b/i, keyword: 'NEXTJS', intent: 'nextjs_guide', need: 'Next.js implementation guide, source code aur project structure', channel: 'DM me' },
  { pattern: /\b(react|useeffect|usestate|usememo|usecallback|redux|hooks)\b/i, keyword: 'REACT', intent: 'react_guide', need: 'React ke practical examples, hooks explanation aur source code', channel: 'DM me' },
  { pattern: /\b(docker|container|dockerfile|compose)\b/i, keyword: 'DOCKER', intent: 'devops_guide', need: 'Docker commands, Dockerfile setup aur implementation guide', channel: 'DM me' },
  { pattern: /\b(kubernetes|k8s|helm|pod)\b/i, keyword: 'K8S', intent: 'devops_guide', need: 'Kubernetes manifests, architecture notes aur setup guide', channel: 'DM me' },
  { pattern: /\b(git|github|branch|rebase|merge|pull\s*request)\b/i, keyword: 'GIT', intent: 'git_cheatsheet', need: 'Git commands cheat sheet, workflows aur practical examples', channel: 'DM me' },
  { pattern: /\b(closure|lexical\s*scope)\b/i, keyword: 'CLOSURE', intent: 'js_concept', need: 'JavaScript Closures ke practical examples, detailed explanation aur implementation resources', channel: 'DM me' },
  { pattern: /\b(hoisting|temporal\s*dead\s*zone|tdz)\b/i, keyword: 'HOISTING', intent: 'js_concept', need: 'Hoisting & TDZ ke practical examples, interview questions aur notes', channel: 'DM me' },
  { pattern: /\b(debounce|throttle|throttling|debouncing)\b/i, keyword: 'DEBOUNCE', intent: 'js_concept', need: 'Debounce & Throttle ka production code, explanation aur practical examples', channel: 'DM me' },
  { pattern: /\b(event\s*loop|microtask|promise|async|await)\b/i, keyword: 'ASYNC', intent: 'js_async', need: 'Async JS & Event Loop ke visual examples, functions explanation aur notes', channel: 'DM me' },
  { pattern: /\b(node\.?js|express|middleware|jwt|mongodb|mongoose)\b/i, keyword: 'NODE', intent: 'backend_guide', need: 'Node.js implementation guide, API code aur setup notes', channel: 'DM me' },
  { pattern: /\b(tailwind|flexbox|css\s*grid|css3?|glassmorphism|animation)\b/i, keyword: 'CSS', intent: 'css_cheatsheet', need: 'ready-to-use CSS snippets, layout examples aur cheat sheet', channel: 'DM me' },
  { pattern: /\b(html5?|semantic|seo|accessibility|aria)\b/i, keyword: 'HTML', intent: 'html_guide', need: 'HTML structure guide, SEO checklist aur source examples', channel: 'DM me' },
  { pattern: /\b(leetcode|dsa|two\s*sum|binary\s*search|linked\s*list|dynamic\s*programming|sliding\s*window)\b/i, keyword: 'DSA', intent: 'dsa_solutions', need: 'optimal DSA solutions, complexity breakdown aur practice sheet', channel: 'DM me' },
  { pattern: /\b(system\s*design|caching|redis|load\s*balancer|sharding|kafka)\b/i, keyword: 'SYSTEM', intent: 'system_design', need: 'System Design architecture notes, diagrams aur interview breakdown', channel: 'DM me' },
  { pattern: /\b(api|rest\s*api|graphql|webhook|postman)\b/i, keyword: 'API', intent: 'api_guide', need: 'API integration guide, request examples aur documentation notes', channel: 'DM me' },
  { pattern: /\b(interview\s*question|top\s*\d+\s*questions|mock\s*interview)\b/i, keyword: 'INTERVIEW', intent: 'interview_qa', need: 'complete interview questions, sample answers aur preparation notes', channel: 'DM me' },
  { pattern: /\b(roadmap|learning\s*path|202\d\s*guide)\b/i, keyword: 'ROADMAP', intent: 'roadmap', need: 'step-by-step roadmap, resources aur study plan', channel: 'DM me' },
  { pattern: /\b(ai|llm|prompt|chatgpt|gemini|rag|agent)\b/i, keyword: 'AI', intent: 'ai_guide', need: 'AI prompts, tools list aur practical implementation guide', channel: 'DM me' },
  { pattern: /\b(javascript|js\b|es6|ecmascript|map|filter|reduce|prototype|currying)\b/i, keyword: 'JS', intent: 'js_guide', need: 'JavaScript ke practical examples, functions explanation aur complete notes', channel: 'DM me' }
];

const STOPWORDS = new Set([
  'WHAT', 'HOW', 'WHY', 'WHEN', 'WHERE', 'WHICH', 'DOES', 'WORK', 'WORKS', 'EXPLAINED',
  'EXPLAIN', 'GUIDE', 'COMPLETE', 'FULL', 'MASTER', 'LEARN', 'TUTORIAL', 'TIPS', 'TRICKS',
  'BEST', 'PRACTICE', 'PRACTICES', 'DIFFERENCE', 'BETWEEN', 'WITH', 'FROM', 'THAT', 'THIS',
  'YOUR', 'THEIR', 'ABOUT', 'INTO', 'USING', 'BUILD', 'CREATE', 'MAKE', 'VIDEO', 'REEL',
  'SHORT', 'INSTA', 'INSTAGRAM', 'CODEBYTUSHU', 'PART', 'SERIES', 'BASICS', 'ADVANCED',
  'SIMPLE', 'EASY', 'MINUTES', 'SECONDS', 'LINES', 'LINE', 'STOP', 'NEVER', 'ALWAYS', 'TOP'
]);

function extractDynamicTopicKeyword(title, discussedTopics = [], category = '') {
  const candidates = [];
  const rawTitle = String(title || '');
  const topicText = `${rawTitle} ${(discussedTopics || []).join(' ')}`;

  // Prefer CamelCase / PascalCase / technical tokens or meaningful nouns
  const words = topicText
    .replace(/[^a-zA-Z0-9\s+#.-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ''))
    .filter(Boolean);

  for (const w of words) {
    const upper = w.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (upper.length >= 2 && upper.length <= 12 && !STOPWORDS.has(upper) && !/^\d+$/.test(upper)) {
      candidates.push(upper);
    }
  }

  if (candidates.length > 0) {
    return candidates[0];
  }

  const catUpper = normalizeKeyword(category);
  if (catUpper && catUpper.length >= 2) {
    return catUpper.slice(0, 10);
  }
  return 'NOTES';
}

function cleanShortTopic(title) {
  const raw = String(title || 'is topic')
    .replace(/^(what is|difference between|how to|how does|master|why)\s+/i, '')
    .replace(/[?!.]+$/, '')
    .trim();
  if (raw.length <= 36) return raw;
  return raw.slice(0, 36).replace(/\s+\S*$/, '').trim() || raw.slice(0, 36);
}

function buildFallbackCtaText(title, keyword, need, channel = 'DM me') {
  const kw = normalizeKeyword(keyword) || 'NOTES';
  const shortTopic = cleanShortTopic(title);
  if (need) {
    return `Agar aapko ${shortTopic} ke ${need} chahiye, toh comment mein "${kw}" likhein — main aapko ${channel} complete resource link send kar dunga!`;
  }
  return `Agar aapko ${shortTopic} ke practical examples, detailed notes aur complete resources chahiye, toh comment mein "${kw}" likhein — main aapko link share kar dunga!`;
}

function analyzeContextOffline(payload = {}) {
  const title = String(payload.title || '').trim();
  const subtitle = String(payload.subtitle || '').trim();
  const category = String(payload.category || '').trim();
  const script = String(payload.script || payload.code || '').trim();
  const transcript = String(payload.transcript || payload.notes || '').trim();
  const discussedTopics = Array.isArray(payload.discussedTopics)
    ? payload.discussedTopics
    : Array.isArray(payload.keyPoints)
      ? payload.keyPoints
      : String(payload.discussedTopics || '').split(/\n|,/).map((s) => s.trim()).filter(Boolean);

  const primaryText = `${title} ${subtitle} ${discussedTopics.join(' ')} ${category}`;
  const fullText = `${primaryText} ${transcript} ${script}`;

  // Score rules across primaryText (higher weight) and fullText
  let bestRule = null;
  let bestScore = 0;
  for (const rule of ENTITY_RULES) {
    let score = 0;
    if (rule.pattern.test(primaryText)) score += 3;
    if (rule.pattern.test(fullText)) score += 1;
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  let ctaKeyword;
  let need;
  let channel = 'DM me';
  let detectedIntent = 'topic_resources';

  if (bestRule && bestScore >= 2) {
    ctaKeyword = bestRule.keyword;
    need = bestRule.need;
    channel = bestRule.channel;
    detectedIntent = bestRule.intent;
  } else {
    ctaKeyword = extractDynamicTopicKeyword(title, discussedTopics, category);
    detectedIntent = 'custom_topic_resources';
    const shortTopic = cleanShortTopic(title);
    if (/function|method|code|algorithm|pattern|hook/i.test(fullText)) {
      need = `${shortTopic} ke practical examples, functions explanation aur implementation guide`;
    } else if (/company|companies|hr|apply|career|salary|job/i.test(fullText)) {
      need = `${shortTopic} ki complete details, official links aur apply resources`;
      channel = 'Gmail/DM par';
    } else if (/interview|question|quiz|output/i.test(fullText)) {
      need = `${shortTopic} ke interview questions, solutions aur detailed notes`;
    } else {
      need = `${shortTopic} ke complete notes, practical examples aur source resources`;
    }
  }

  const ctaText = buildFallbackCtaText(title || category, ctaKeyword, need, channel);
  const promisedResource = payload.resourceTitle
    ? String(payload.resourceTitle).trim()
    : `${cleanShortTopic(title || ctaKeyword)} — ${need}`;

  return {
    ctaKeyword,
    ctaText,
    promisedResource,
    detectedIntent,
    reasoning: `Analyzed title, script/code, transcript & ${discussedTopics.length} discussed topics; selected "${ctaKeyword}" for ${detectedIntent}.`,
    source: 'context-analyzer'
  };
}

function resolveGeminiApiKey(explicitKey) {
  if (explicitKey && String(explicitKey).trim()) return String(explicitKey).trim();
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) return process.env.GEMINI_API_KEY.trim();
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      if (cfg.gemini_api_key) return String(cfg.gemini_api_key).trim();
      if (cfg.gemini && cfg.gemini.api_key) return String(cfg.gemini.api_key).trim();
    }
  } catch (_) {}
  return '';
}

/**
 * AI-Powered Dynamic CTA Generator (Gemini AI + Context Analyzer fallback + Missing-Resource Safety)
 */
async function analyzeAndGenerateCta(payload = {}) {
  const resourceLink = String(payload.resourceLink || '').trim();
  const resourceInfo = String(payload.resourceInfo || '').trim();
  const resourceConfigured = isValidResourceConfigured({ resourceLink, resourceInfo });
  const title = String(payload.title || payload.topic || '').trim();
  const safeCtaText = buildSafeBrandingCta(title);

  const apiKey = resolveGeminiApiKey(payload.apiKey);
  let result = null;

  if (apiKey && typeof fetch === 'function') {
    const discussed = Array.isArray(payload.discussedTopics)
      ? payload.discussedTopics.join(' | ')
      : Array.isArray(payload.keyPoints)
        ? payload.keyPoints.join(' | ')
        : String(payload.discussedTopics || '');

    const prompt = `You are an AI Conversion & Automation Strategist for @codebytushu Instagram Reels.
Analyze this video's complete context and independently design the highest-converting dynamic Call-To-Action (CTA) and comment automation keyword.

VIDEO CONTEXT:
- Title: "${title}"
- Subtitle: "${payload.subtitle || ''}"
- Category: "${payload.category || ''}"
- Reference Reel URL: "${payload.reelUrl || 'N/A'}"
- Script / Code:
${String(payload.script || payload.code || '').slice(0, 1500)}
- Transcript / Notes:
${String(payload.transcript || payload.notes || '').slice(0, 1500)}
- Discussed Topics / Key Takeaways: "${discussed}"
- Mapped Resource Available: ${resourceConfigured ? 'YES' : 'NO'}
- Mapped Resource Title: "${payload.resourceTitle || 'Not specified'}"

STRICT INSTRUCTIONS:
1. Understand what specific additional resources viewers of THIS exact video will want next (e.g. practical code examples, function explanations, implementation guide, PDF notes, interview questions, HR email IDs, official career links, SQL cheat sheet, Python scripts, etc.).
2. Choose ONE short, memorable, uppercase automation keyword (2 to 12 chars, A-Z or 0-9, e.g. JS, EMAIL, PYTHON, REACT, NOTES, RESUME, SQL, DOCKER, etc. — do NOT restrict yourself to these examples; pick whatever fits this video best!).
3. Write a natural, conversational Hinglish CTA ("ctaText", 70 to 145 chars max, mobile-friendly) telling viewers the exact benefit they get when they comment that keyword.
4. NEVER fabricate, guess, or include any URL or fake link!
5. Return ONLY valid JSON with these exact keys:
{
  "ctaKeyword": "SHORT_UPPERCASE_KEYWORD",
  "ctaText": "Natural Hinglish CTA under 145 chars clearly stating benefit + keyword",
  "promisedResource": "Short description of exact resource promised to viewer",
  "detectedIntent": "short_snake_case_intent",
  "reasoning": "1-sentence explanation of why this CTA & keyword fit the video context"
}`;

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const apiRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      });
      const data = await apiRes.json();
      if (!data.error) {
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const parsed = JSON.parse(rawText);
        const kw = normalizeKeyword(parsed.ctaKeyword);
        if (kw && parsed.ctaText) {
          result = {
            ctaKeyword: kw,
            ctaText: String(parsed.ctaText).trim().slice(0, 180),
            promisedResource: String(parsed.promisedResource || '').trim() || `${cleanShortTopic(title)} resources`,
            detectedIntent: String(parsed.detectedIntent || 'ai_detected').trim(),
            reasoning: String(parsed.reasoning || 'Generated by Gemini AI from full video context.').trim(),
            source: 'gemini'
          };
        }
      }
    } catch (_) {
      // Fall back gracefully to offline context analyzer
    }
  }

  if (!result) {
    result = analyzeContextOffline(payload);
  }

  return {
    ...result,
    safeCtaText,
    activeCtaText: resourceConfigured ? result.ctaText : safeCtaText,
    resourceConfigured,
    status: resourceConfigured ? 'ready' : 'pending_resource',
    notification: resourceConfigured
      ? null
      : `Resource link configure karna pending hai! "${result.ctaKeyword}" ke liye valid Resource Link add karein. Fake link generate nahi kiya gaya hai aur final video mein resource-delivery promise tab tak hold par hai jab tak resource map na ho.`
  };
}

/**
 * List & manage Video <-> CTA <-> Keyword <-> Resource mappings
 */
function listMappings() {
  const store = loadStore();
  const mappings = store.mappings.map((m) => {
    const resourceConfigured = isValidResourceConfigured(m);
    const status = m.ctaEnabled === false
      ? 'disabled'
      : resourceConfigured
        ? 'active'
        : 'pending_resource';
    return { ...m, resourceConfigured, status };
  });
  const pendingCount = mappings.filter((m) => m.status === 'pending_resource').length;
  return {
    mappings,
    pendingCount,
    triggerLogs: (store.triggerLogs || []).slice(0, 25),
    readyFolder: READY_DIR
  };
}

function upsertMapping(input = {}) {
  const store = loadStore();
  const title = String(input.videoTitle || input.title || 'Untitled Reel').trim();
  const id = slugify(input.id || input.postSlug || title);
  const ctaKeyword = normalizeKeyword(input.ctaKeyword || 'NOTES') || 'NOTES';
  const rawLink = String(input.resourceLink || '').trim();
  const linkValid = !rawLink || isValidResourceUrl(rawLink);

  if (rawLink && !linkValid) {
    const err = new Error('Invalid Resource Link URL. Please provide a valid http:// or https:// link (no placeholder or fake links).');
    err.statusCode = 400;
    throw err;
  }

  const resourceLink = isValidResourceUrl(rawLink) ? rawLink : '';
  const resourceInfo = String(input.resourceInfo || '').trim();
  const resourceConfigured = isValidResourceConfigured({ resourceLink, resourceInfo });
  const ctaEnabled = input.ctaEnabled !== false;

  const existingIdx = store.mappings.findIndex((m) => m.id === id);
  const prev = existingIdx >= 0 ? store.mappings[existingIdx] : {};

  const record = {
    id,
    postSlug: slugify(input.postSlug || id),
    mediaId: String(input.mediaId || prev.mediaId || '').trim(),
    videoTitle: title,
    category: String(input.category || prev.category || 'JAVASCRIPT').toUpperCase(),
    reelUrl: String(input.reelUrl || prev.reelUrl || '').trim(),
    ctaEnabled,
    ctaKeyword,
    ctaText: String(input.ctaText || prev.ctaText || buildFallbackCtaText(title, ctaKeyword)).trim(),
    promisedResource: String(input.promisedResource || prev.promisedResource || `${cleanShortTopic(title)} resources`).trim(),
    resourceTitle: String(input.resourceTitle || prev.resourceTitle || `${cleanShortTopic(title)} Resource`).trim(),
    resourceLink,
    resourceInfo,
    resourceFile: String(input.resourceFile || prev.resourceFile || `codebytushu_${id}_notes.pdf`).trim(),
    resourceConfigured,
    status: !ctaEnabled ? 'disabled' : resourceConfigured ? 'active' : 'pending_resource',
    matchMode: input.matchMode || prev.matchMode || 'word',
    youtubeUrl: String(input.youtubeUrl || prev.youtubeUrl || 'https://youtube.com/@codebytushu').trim(),
    source: String(input.source || prev.source || 'admin-panel'),
    triggerCount: Number(prev.triggerCount || 0),
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    store.mappings[existingIdx] = record;
  } else {
    store.mappings.unshift(record);
  }
  saveStore(store);

  return {
    mapping: record,
    notification: !resourceConfigured && ctaEnabled
      ? `Mapping saved as PENDING RESOURCE: "${record.ctaKeyword}" trigger tab tak viewer ko resource deliver nahi karega jab tak valid Resource Link configure na ho.`
      : null
  };
}

function deleteMapping(id) {
  const store = loadStore();
  const before = store.mappings.length;
  store.mappings = store.mappings.filter((m) => m.id !== id);
  if (store.mappings.length === before) return false;
  saveStore(store);
  return true;
}

/**
 * Build AutoDM message, Instagram caption & public reply for a mapping
 */
function buildAutomationPack(mapping = {}) {
  const keyword = normalizeKeyword(mapping.ctaKeyword) || 'NOTES';
  const title = mapping.videoTitle || mapping.title || 'Coding Resource';
  const subtitle = mapping.subtitle || '';
  const tag = (mapping.category || mapping.tag || 'JAVASCRIPT').toLowerCase().replace(/[^a-z0-9]/g, '');
  const youtubeUrl = mapping.youtubeUrl || 'https://youtube.com/@codebytushu';
  const resourceConfigured = isValidResourceConfigured(mapping);
  const ctaEnabled = mapping.ctaEnabled !== false;

  let ctaLine;
  if (!ctaEnabled) {
    ctaLine = `📌 Save this post & follow @codebytushu for daily updates!`;
  } else if (!resourceConfigured) {
    ctaLine = `⚠️ [PENDING RESOURCE LINK — Add valid link to activate "${keyword}" AutoDM promise]\n📌 Save this post & follow @codebytushu!`;
  } else if (mapping.ctaText) {
    ctaLine = `💬 ${mapping.ctaText}`;
  } else {
    ctaLine = `💬 Comment "${keyword}" below and I'll automatically send "${mapping.promisedResource || title}" straight to your DM! 📩`;
  }

  const igCaption = `🚀 ${title}${subtitle ? `\n${subtitle}` : ''}\n\n${ctaLine}\n\nSave this post 📌 & follow @codebytushu for daily Web Dev, Jobs & DSA updates!\n.\n.\n#${tag || 'coding'} #webdevelopment #codingtips #codebytushu #programming #learntocode`;

  const resourceSection = resourceConfigured
    ? `${mapping.resourceLink ? `📄 Open Resource Link:\n${mapping.resourceLink}` : ''}${mapping.resourceInfo ? `\n\n📌 Details:\n${mapping.resourceInfo}` : ''}`.trim()
    : `⚠️ [RESOURCE LINK PENDING — Please configure a valid Resource Link in Admin Panel before enabling AutoDM]`;

  const autoDmMessage = `Hey! 👋 Thanks for commenting "${keyword}" on @codebytushu!\n\nHere is your mapped resource for "${title}":\n${resourceSection}\n\n🎥 Watch full tutorials & guides on YouTube:\n${youtubeUrl}\n\nKeep growing & stay consistent! 🚀`;

  const publicReply = resourceConfigured
    ? `Sent! 📩 Check your DM — "${keyword}" ka mapped resource link bhej diya hai! 🚀`
    : `⚠️ Resource link configure karna pending hai ("${keyword}").`;

  return {
    igCaption,
    autoDmMessage,
    publicReply,
    resourceConfigured
  };
}

/**
 * Comment Keyword Detection & Mapped Resource Delivery Resolver
 * Used by both Admin Simulator and Meta/SuperProfile Webhook handler.
 */
function commentContainsKeyword(commentText, keyword, matchMode = 'word') {
  const cleanComment = String(commentText || '').trim();
  const kw = normalizeKeyword(keyword);
  if (!cleanComment || !kw) return false;

  if (matchMode === 'exact') {
    return cleanComment.toUpperCase() === kw;
  }

  // Extract alphanumeric words/tokens from comment
  const tokens = cleanComment
    .toUpperCase()
    .split(/[^A-Z0-9_-]+/)
    .filter(Boolean);

  if (tokens.includes(kw)) return true;

  // Also check clean boundary regex for keywords with underscores/hyphens
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[^A-Z0-9])${escaped}($|[^A-Z0-9])`, 'i');
  return re.test(cleanComment);
}

function detectAndResolveComment({ commentText, videoId = '', mediaId = '', recordHit = true }) {
  const store = loadStore();
  const cleanComment = String(commentText || '').trim();
  if (!cleanComment) {
    return { matched: false, delivered: false, reason: 'empty_comment' };
  }

  // 1. Scope candidate mappings (exact videoId or mediaId first, else global pool)
  let candidates = store.mappings;
  if (videoId) {
    const scoped = store.mappings.filter((m) => m.id === videoId || m.postSlug === videoId);
    if (scoped.length > 0) candidates = scoped;
  } else if (mediaId) {
    const scoped = store.mappings.filter((m) => m.mediaId && m.mediaId === mediaId);
    if (scoped.length > 0) candidates = scoped;
  }

  // Sort candidates so enabled + resource-configured + more specific keywords rank ahead of generic CODE
  const matching = candidates
    .filter((m) => commentContainsKeyword(cleanComment, m.ctaKeyword, m.matchMode))
    .sort((a, b) => {
      const aSpecific = a.ctaKeyword !== 'CODE' ? 1 : 0;
      const bSpecific = b.ctaKeyword !== 'CODE' ? 1 : 0;
      if (aSpecific !== bSpecific) return bSpecific - aSpecific;
      const aActive = a.ctaEnabled !== false && isValidResourceConfigured(a) ? 1 : 0;
      const bActive = b.ctaEnabled !== false && isValidResourceConfigured(b) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return (b.ctaKeyword || '').length - (a.ctaKeyword || '').length;
    });

  if (matching.length === 0) {
    return {
      matched: false,
      delivered: false,
      reason: 'no_keyword_match',
      commentText: cleanComment
    };
  }

  const matched = matching[0];
  if (matched.ctaEnabled === false) {
    return {
      matched: true,
      delivered: false,
      reason: 'cta_disabled',
      keyword: matched.ctaKeyword,
      mapping: matched,
      notification: `CTA "${matched.ctaKeyword}" is currently disabled for "${matched.videoTitle}".`
    };
  }

  const resourceConfigured = isValidResourceConfigured(matched);
  if (!resourceConfigured) {
    return {
      matched: true,
      delivered: false,
      reason: 'pending_resource',
      keyword: matched.ctaKeyword,
      mapping: matched,
      notification: `⚠️ Resource configure karna pending hai for "${matched.videoTitle}" (${matched.ctaKeyword}). Viewer ko fake link deliver nahi kiya gaya.`
    };
  }

  const pack = buildAutomationPack(matched);

  if (recordHit) {
    const idx = store.mappings.findIndex((m) => m.id === matched.id);
    if (idx >= 0) {
      store.mappings[idx].triggerCount = Number(store.mappings[idx].triggerCount || 0) + 1;
      store.mappings[idx].lastTriggeredAt = new Date().toISOString();
    }
    store.triggerLogs.unshift({
      timestamp: new Date().toISOString(),
      videoId: matched.id,
      videoTitle: matched.videoTitle,
      keyword: matched.ctaKeyword,
      commentText: cleanComment,
      resourceLink: matched.resourceLink || '(info)',
      delivered: true
    });
    store.triggerLogs = store.triggerLogs.slice(0, 100);
    saveStore(store);
  }

  return {
    matched: true,
    delivered: true,
    reason: 'delivered',
    keyword: matched.ctaKeyword,
    videoId: matched.id,
    videoTitle: matched.videoTitle,
    promisedResource: matched.promisedResource,
    resourceLink: matched.resourceLink,
    resourceInfo: matched.resourceInfo,
    dmMessage: pack.autoDmMessage,
    publicReply: pack.publicReply,
    mapping: matched
  };
}

/**
 * Save ready-to-post bundle metadata inside ready-to-post/<slug>/
 */
function saveReadyPostBundle({ slug, filename, buffer, metadata }) {
  ensureDirectories();
  const safeSlug = slugify(slug || 'post');
  const postDir = path.join(READY_DIR, safeSlug);
  if (!fs.existsSync(postDir)) {
    fs.mkdirSync(postDir, { recursive: true });
  }

  let savedFilePath = null;
  if (filename && buffer) {
    const safeName = path.basename(String(filename)).replace(/[^a-zA-Z0-9._-]/g, '_');
    savedFilePath = path.join(postDir, safeName);
    fs.writeFileSync(savedFilePath, buffer);
    // Keep legacy output/ copy as well for backward compatibility
    fs.writeFileSync(path.join(OUTPUT_DIR, safeName), buffer);
  }

  let metaPath = null;
  if (metadata && typeof metadata === 'object') {
    metaPath = path.join(postDir, 'post-pack.json');
    let existing = {};
    if (fs.existsSync(metaPath)) {
      try { existing = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch (_) {}
    }
    const merged = {
      ...existing,
      ...metadata,
      slug: safeSlug,
      updatedAt: new Date().toISOString()
    };
    fs.writeFileSync(metaPath, JSON.stringify(merged, null, 2), 'utf8');
  }

  return {
    ok: true,
    readyDir: postDir,
    savedFilePath,
    metaPath
  };
}

/**
 * Lightweight zero-dependency .env loader for local development
 */
function loadEnvFile(envPath = path.join(ROOT_DIR, '.env')) {
  if (!fs.existsSync(envPath)) return false;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Resolve Meta Graph API & Webhook configuration from Environment Variables first,
 * falling back to config.json. Never exposes raw secrets via getSafeConfigSummary().
 */
function getMetaConfig() {
  let fileCfg = {};
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      fileCfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch (_) {}

  const igFile = fileCfg.instagram || {};
  const brandFile = fileCfg.brand || {};

  const instagramAccountId = String(
    process.env.IG_ACCOUNT_ID || igFile.instagram_account_id || ''
  ).trim();
  const accessToken = String(
    process.env.META_ACCESS_TOKEN || igFile.access_token || ''
  ).trim();
  const verifyToken = String(
    process.env.META_VERIFY_TOKEN || igFile.verify_token || 'codebytushu_verify_token'
  ).trim();
  const appSecret = String(
    process.env.META_APP_SECRET || igFile.app_secret || ''
  ).trim();
  const graphApiVersion = String(
    process.env.GRAPH_API_VERSION || igFile.graph_api_version || 'v21.0'
  ).trim();
  const brandHandle = String(
    process.env.BRAND_HANDLE || brandFile.handle || 'codebytushu'
  ).trim().toLowerCase().replace(/^@/, '');
  const githubOtaRepo = String(
    process.env.GITHUB_OTA_REPO || igFile.github_ota_repo || 'Tushpendra-Kumar/codebytushu-autodm'
  ).trim();

  const isTokenValid = Boolean(accessToken) && !/YOUR_META|placeholder/i.test(accessToken);
  const isAccountValid = Boolean(instagramAccountId) && !/YOUR_INSTAGRAM|placeholder/i.test(instagramAccountId);
  const configured = isTokenValid && isAccountValid;

  const requestedMode = String(process.env.AUTOMATION_MODE || igFile.automation_mode || '').toLowerCase();
  const mode = requestedMode === 'dry_run'
    ? 'dry_run'
    : (configured ? 'live' : 'dry_run');

  const autoPublicReply = process.env.AUTO_PUBLIC_REPLY !== undefined
    ? process.env.AUTO_PUBLIC_REPLY !== 'false'
    : (igFile.auto_public_reply !== false);

  return {
    instagram_account_id: instagramAccountId,
    access_token: accessToken,
    verify_token: verifyToken,
    app_secret: appSecret,
    graph_api_version: graphApiVersion,
    brand_handle: brandHandle,
    github_ota_repo: githubOtaRepo,
    configured,
    mode,
    auto_public_reply: autoPublicReply
  };
}

function getSafeConfigSummary() {
  const cfg = getMetaConfig();
  const mask = (val) => {
    if (!val || /YOUR_|placeholder/i.test(val)) return '';
    if (val.length <= 8) return '••••';
    return `${val.slice(0, 4)}••••${val.slice(-4)}`;
  };
  return {
    configured: cfg.configured,
    mode: cfg.mode,
    graphApiVersion: cfg.graph_api_version,
    brandHandle: cfg.brand_handle,
    instagramAccountIdMasked: mask(cfg.instagram_account_id),
    hasAccessToken: Boolean(cfg.access_token) && !/YOUR_META/i.test(cfg.access_token),
    hasAppSecret: Boolean(cfg.app_secret),
    verifyTokenConfigured: Boolean(cfg.verify_token),
    autoPublicReply: cfg.auto_public_reply,
    githubOtaRepo: cfg.github_ota_repo || ''
  };
}

/**
 * Save Meta API & Webhook config into config.json (and sync process.env for immediate hot-reload)
 */
function saveMetaConfig(updates = {}) {
  let fileCfg = {};
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      fileCfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch (_) {}

  const ig = { ...(fileCfg.instagram || {}) };
  const brand = { ...(fileCfg.brand || { handle: 'codebytushu', name: 'CodeByTushu' }) };

  const clean = (v) => String(v || '').trim();
  const isMaskedOrEmpty = (v) => !v || v.includes('••••');

  if (updates.instagramAccountId !== undefined && !isMaskedOrEmpty(clean(updates.instagramAccountId))) {
    ig.instagram_account_id = clean(updates.instagramAccountId);
    process.env.IG_ACCOUNT_ID = ig.instagram_account_id;
  }
  if (updates.accessToken !== undefined && !isMaskedOrEmpty(clean(updates.accessToken))) {
    ig.access_token = clean(updates.accessToken);
    process.env.META_ACCESS_TOKEN = ig.access_token;
  }
  if (updates.verifyToken !== undefined && clean(updates.verifyToken)) {
    ig.verify_token = clean(updates.verifyToken);
    process.env.META_VERIFY_TOKEN = ig.verify_token;
  }
  if (updates.appSecret !== undefined && !isMaskedOrEmpty(clean(updates.appSecret))) {
    ig.app_secret = clean(updates.appSecret);
    process.env.META_APP_SECRET = ig.app_secret;
  }
  if (updates.graphApiVersion !== undefined && clean(updates.graphApiVersion)) {
    ig.graph_api_version = clean(updates.graphApiVersion);
    process.env.GRAPH_API_VERSION = ig.graph_api_version;
  }
  if (updates.automationMode === 'live' || updates.automationMode === 'dry_run') {
    ig.automation_mode = updates.automationMode;
    process.env.AUTOMATION_MODE = updates.automationMode;
  }
  if (updates.autoPublicReply !== undefined) {
    ig.auto_public_reply = Boolean(updates.autoPublicReply);
    process.env.AUTO_PUBLIC_REPLY = ig.auto_public_reply ? 'true' : 'false';
  }
  if (updates.brandHandle !== undefined && clean(updates.brandHandle)) {
    brand.handle = clean(updates.brandHandle).toLowerCase().replace(/^@/, '');
    process.env.BRAND_HANDLE = brand.handle;
  }
  if (updates.githubOtaRepo !== undefined) {
    ig.github_ota_repo = clean(updates.githubOtaRepo).replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
    process.env.GITHUB_OTA_REPO = ig.github_ota_repo;
  }

  const nextCfg = { ...fileCfg, instagram: ig, brand };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(nextCfg, null, 2), 'utf8');
  return getSafeConfigSummary();
}

function clearAutomationEvents() {
  const store = loadEventStore();
  store.events = [];
  store.processedCommentIds = [];
  saveEventStore(store);
  return { ok: true };
}

/**
 * Verify Meta X-Hub-Signature-256 HMAC header when META_APP_SECRET is configured.
 */
function verifyMetaSignature(rawBodyBuffer, signatureHeader) {
  const cfg = getMetaConfig();
  if (!cfg.app_secret) {
    return { verified: true, enforced: false, reason: 'app_secret_not_set' };
  }
  if (!signatureHeader || !String(signatureHeader).startsWith('sha256=')) {
    return { verified: false, enforced: true, reason: 'missing_or_invalid_signature_header' };
  }
  const receivedHex = String(signatureHeader).slice('sha256='.length).trim();
  const expectedHex = crypto
    .createHmac('sha256', cfg.app_secret)
    .update(rawBodyBuffer)
    .digest('hex');

  const receivedBuf = Buffer.from(receivedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (receivedBuf.length !== expectedBuf.length) {
    return { verified: false, enforced: true, reason: 'signature_length_mismatch' };
  }
  const ok = crypto.timingSafeEqual(receivedBuf, expectedBuf);
  return { verified: ok, enforced: true, reason: ok ? 'valid' : 'signature_mismatch' };
}

/**
 * Persistent Live Event Store (data/automation-events.json)
 */
function loadEventStore() {
  ensureDirectories();
  const empty = {
    version: 1,
    updatedAt: new Date().toISOString(),
    processedCommentIds: [],
    events: []
  };
  if (!fs.existsSync(EVENTS_PATH)) {
    return empty;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(EVENTS_PATH, 'utf8'));
    return {
      version: 1,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      processedCommentIds: Array.isArray(parsed.processedCommentIds) ? parsed.processedCommentIds : [],
      events: Array.isArray(parsed.events) ? parsed.events : []
    };
  } catch (_) {
    return empty;
  }
}

function saveEventStore(store) {
  ensureDirectories();
  store.updatedAt = new Date().toISOString();
  store.processedCommentIds = (store.processedCommentIds || []).slice(-1000);
  store.events = (store.events || []).slice(0, 500);
  fs.writeFileSync(EVENTS_PATH, JSON.stringify(store, null, 2), 'utf8');
  return store;
}

function recordAutomationEvent(eventData, { markCommentProcessed = true } = {}) {
  const store = loadEventStore();
  const event = {
    id: eventData.id || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: eventData.timestamp || new Date().toISOString(),
    ...eventData
  };
  store.events.unshift(event);
  if (markCommentProcessed && event.commentId && !store.processedCommentIds.includes(event.commentId)) {
    store.processedCommentIds.push(event.commentId);
  }
  saveEventStore(store);

  // Sync hit count on cta-mappings.json when DM is delivered (live or dry_run)
  if (event.videoId && (event.dmStatus === 'sent' || event.dmStatus === 'dry_run')) {
    try {
      const mappingStore = loadStore();
      const idx = mappingStore.mappings.findIndex((m) => m.id === event.videoId);
      if (idx >= 0) {
        mappingStore.mappings[idx].triggerCount = Number(mappingStore.mappings[idx].triggerCount || 0) + 1;
        mappingStore.mappings[idx].lastTriggeredAt = event.timestamp;
      }
      mappingStore.triggerLogs.unshift({
        timestamp: event.timestamp,
        videoId: event.videoId,
        videoTitle: event.videoTitle,
        keyword: event.keyword,
        commentText: event.commentText,
        fromUsername: event.fromUsername || '',
        dmStatus: event.dmStatus,
        resourceLink: event.resourceLink || '(info)',
        delivered: true
      });
      mappingStore.triggerLogs = mappingStore.triggerLogs.slice(0, 100);
      saveStore(mappingStore);
    } catch (_) {}
  }

  automationEvents.emit('event', event);
  return event;
}

function getLiveStatsAndLogs(limit = 60) {
  const eventStore = loadEventStore();
  const mappingStore = loadStore();
  const events = eventStore.events || [];
  const todayStr = new Date().toISOString().slice(0, 10);

  let sentCount = 0;
  let dryRunCount = 0;
  let failedCount = 0;
  let publicRepliesSent = 0;
  let todayCount = 0;

  for (const ev of events) {
    if (ev.dmStatus === 'sent') sentCount += 1;
    else if (ev.dmStatus === 'dry_run') dryRunCount += 1;
    else if (ev.dmStatus === 'failed') failedCount += 1;
    if (ev.replyStatus === 'sent') publicRepliesSent += 1;
    if (String(ev.timestamp || '').startsWith(todayStr) && (ev.dmStatus === 'sent' || ev.dmStatus === 'dry_run')) {
      todayCount += 1;
    }
  }

  const attempted = sentCount + failedCount;
  const successRate = attempted > 0 ? Math.round((sentCount / attempted) * 100) : 100;
  const activeRules = (mappingStore.mappings || []).filter((m) => m.ctaEnabled !== false && isValidResourceConfigured(m)).length;

  return {
    config: getSafeConfigSummary(),
    stats: {
      totalEvents: events.length,
      dmsSent: sentCount,
      dryRunCount,
      failedCount,
      publicRepliesSent,
      todayCount,
      successRate,
      activeRules,
      totalRules: (mappingStore.mappings || []).length
    },
    events: events.slice(0, Math.max(1, Math.min(200, Number(limit) || 60)))
  };
}

/**
 * Send Private DM + optional Public Comment Reply via Meta Graph API
 */
async function deliverMetaResponses({ commentId, dmMessage, publicReply, sendPublicReply = true, igConfig }) {
  const ver = igConfig.graph_api_version || 'v21.0';
  const dmEndpoint = `https://graph.facebook.com/${ver}/${igConfig.instagram_account_id}/messages`;

  let dmStatus = 'failed';
  let dmMessageId = null;
  let replyStatus = 'skipped';
  let replyId = null;
  let metaError = null;

  try {
    const dmRes = await fetch(dmEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${igConfig.access_token}`
      },
      body: JSON.stringify({
        recipient: { comment_id: commentId },
        message: { text: dmMessage }
      })
    });
    const dmJson = await dmRes.json().catch(() => ({}));
    if (dmRes.ok && !dmJson.error) {
      dmStatus = 'sent';
      dmMessageId = dmJson.message_id || dmJson.id || null;
    } else {
      dmStatus = 'failed';
      metaError = dmJson.error ? `${dmJson.error.code || ''} ${dmJson.error.message || 'Meta DM API error'}`.trim() : `HTTP ${dmRes.status}`;
    }
  } catch (err) {
    dmStatus = 'failed';
    metaError = err.message;
  }

  if (dmStatus === 'sent' && sendPublicReply && publicReply && commentId) {
    try {
      const replyEndpoint = `https://graph.facebook.com/${ver}/${commentId}/replies`;
      const replyRes = await fetch(replyEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${igConfig.access_token}`
        },
        body: JSON.stringify({ message: publicReply })
      });
      const replyJson = await replyRes.json().catch(() => ({}));
      if (replyRes.ok && !replyJson.error) {
        replyStatus = 'sent';
        replyId = replyJson.id || null;
      } else {
        replyStatus = 'failed';
      }
    } catch (_) {
      replyStatus = 'failed';
    }
  }

  return { dmStatus, dmMessageId, replyStatus, replyId, metaError };
}

/**
 * Handle Meta Instagram Comment Webhook payload (24/7 Engine)
 */
async function processMetaWebhookPayload(body = {}, options = {}) {
  const entries = Array.isArray(body.entry) ? body.entry : [];
  const igConfig = getMetaConfig();
  const eventStore = loadEventStore();
  const processedSet = new Set(eventStore.processedCommentIds || []);
  const results = [];
  const source = options.source || 'meta_webhook';

  for (const entry of entries) {
    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    for (const change of changes) {
      if ((change.field !== 'comments' && change.field !== 'live_comments') || !change.value) continue;

      const startedAt = Date.now();
      const val = change.value;
      const commentId = String(val.id || `sim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const commentText = String(val.text || '').trim();
      const mediaId = val.media && val.media.id ? String(val.media.id) : '';
      const fromId = val.from && val.from.id ? String(val.from.id) : '';
      const fromUsername = val.from && val.from.username ? String(val.from.username) : 'ig_user';

      // 1. Self-comment guard (avoid infinite loop on bot's own public replies)
      if (
        (fromId && igConfig.instagram_account_id && fromId === igConfig.instagram_account_id) ||
        (fromUsername && igConfig.brand_handle && fromUsername.toLowerCase() === igConfig.brand_handle)
      ) {
        const evt = recordAutomationEvent({
          source,
          commentId,
          mediaId,
          fromId,
          fromUsername,
          commentText,
          dmStatus: 'ignored',
          replyStatus: 'skipped',
          reason: 'self_comment',
          latencyMs: Date.now() - startedAt
        }, { markCommentProcessed: true });
        results.push(evt);
        continue;
      }

      // 2. Deduplication guard (Meta may retry identical webhook deliveries)
      if (!options.allowDuplicate && processedSet.has(commentId)) {
        results.push({
          commentId,
          mediaId,
          dmStatus: 'duplicate_skipped',
          reason: 'already_processed'
        });
        continue;
      }
      processedSet.add(commentId);

      // 3. Keyword detection & resource resolution (do not double-record inside detectAndResolveComment)
      const resolution = detectAndResolveComment({
        commentText,
        mediaId,
        videoId: val.videoId || '',
        recordHit: false
      });

      if (!resolution.delivered) {
        const evt = recordAutomationEvent({
          source,
          commentId,
          mediaId,
          fromId,
          fromUsername,
          commentText,
          keyword: resolution.keyword || '',
          videoId: resolution.mapping ? resolution.mapping.id : '',
          videoTitle: resolution.mapping ? resolution.mapping.videoTitle : '',
          dmStatus: 'ignored',
          replyStatus: 'skipped',
          reason: resolution.reason || 'no_keyword_match',
          metaError: resolution.notification || null,
          latencyMs: Date.now() - startedAt
        }, { markCommentProcessed: false });
        results.push(evt);
        continue;
      }

      const shouldSendLive = igConfig.mode === 'live' && igConfig.configured && !options.forceDryRun;
      const sendPublicReply = igConfig.auto_public_reply && (resolution.mapping?.autoPublicReply !== false);

      let delivery;
      if (shouldSendLive && typeof fetch === 'function') {
        delivery = await deliverMetaResponses({
          commentId,
          dmMessage: resolution.dmMessage,
          publicReply: resolution.publicReply,
          sendPublicReply,
          igConfig
        });
      } else {
        delivery = {
          dmStatus: 'dry_run',
          dmMessageId: null,
          replyStatus: sendPublicReply ? 'dry_run' : 'skipped',
          replyId: null,
          metaError: igConfig.configured ? 'AUTOMATION_MODE=dry_run' : 'Meta credentials not configured (Dry-Run)'
        };
      }

      const evt = recordAutomationEvent({
        source,
        commentId,
        mediaId,
        fromId,
        fromUsername,
        commentText,
        keyword: resolution.keyword,
        videoId: resolution.videoId,
        videoTitle: resolution.videoTitle,
        resourceLink: resolution.resourceLink || '',
        dmMessage: resolution.dmMessage,
        publicReply: resolution.publicReply,
        dmStatus: delivery.dmStatus,
        dmMessageId: delivery.dmMessageId,
        replyStatus: delivery.replyStatus,
        replyId: delivery.replyId,
        metaError: delivery.metaError,
        reason: 'matched',
        latencyMs: Date.now() - startedAt
      }, { markCommentProcessed: delivery.dmStatus === 'sent' || delivery.dmStatus === 'dry_run' });

      results.push({ ...evt, apiSent: delivery.dmStatus === 'sent' });
    }
  }

  return { ok: true, mode: igConfig.mode, processed: results.length, results };
}

/**
 * Retry a failed or dry-run automation event
 */
async function retryAutomationEvent(eventId) {
  const store = loadEventStore();
  const idx = store.events.findIndex((e) => e.id === eventId);
  if (idx < 0) {
    const err = new Error('Event not found');
    err.statusCode = 404;
    throw err;
  }
  const ev = store.events[idx];
  const igConfig = getMetaConfig();
  if (!igConfig.configured) {
    return { ok: false, error: 'Meta credentials not configured. Set IG_ACCOUNT_ID and META_ACCESS_TOKEN first.' };
  }
  if (!ev.commentId || !ev.dmMessage) {
    return { ok: false, error: 'Event is missing commentId or dmMessage to retry.' };
  }

  const delivery = await deliverMetaResponses({
    commentId: ev.commentId,
    dmMessage: ev.dmMessage,
    publicReply: ev.publicReply,
    sendPublicReply: igConfig.auto_public_reply,
    igConfig
  });

  store.events[idx] = {
    ...ev,
    dmStatus: delivery.dmStatus,
    dmMessageId: delivery.dmMessageId || ev.dmMessageId,
    replyStatus: delivery.replyStatus,
    replyId: delivery.replyId || ev.replyId,
    metaError: delivery.metaError,
    retriedAt: new Date().toISOString()
  };
  saveEventStore(store);
  automationEvents.emit('event', store.events[idx]);
  return { ok: delivery.dmStatus === 'sent', event: store.events[idx] };
}

/**
 * Test live Meta Graph API connection & fetch IG profile info
 */
async function testMetaConnection() {
  const cfg = getMetaConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      configured: false,
      error: 'IG_ACCOUNT_ID or META_ACCESS_TOKEN is not configured yet.'
    };
  }
  const url = `https://graph.facebook.com/${cfg.graph_api_version}/${cfg.instagram_account_id}?fields=id,username,name,followers_count,media_count,profile_picture_url&access_token=${encodeURIComponent(cfg.access_token)}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    return {
      ok: false,
      configured: true,
      error: data.error ? data.error.message : `HTTP ${res.status}`
    };
  }
  return { ok: true, configured: true, profile: data };
}

/**
 * Fetch recent Instagram media (Reels/Posts) for 1-click mediaId rule linking
 */
async function fetchInstagramMedia(limit = 15) {
  const cfg = getMetaConfig();
  if (!cfg.configured) {
    return { ok: false, error: 'Meta credentials not configured.' };
  }
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 15));
  const url = `https://graph.facebook.com/${cfg.graph_api_version}/${cfg.instagram_account_id}/media?fields=id,caption,media_type,media_product_type,permalink,timestamp&limit=${safeLimit}&access_token=${encodeURIComponent(cfg.access_token)}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    return { ok: false, error: data.error ? data.error.message : `HTTP ${res.status}` };
  }
  return { ok: true, media: Array.isArray(data.data) ? data.data : [] };
}

/**
 * Resolve an Instagram Reel/Post URL (e.g. https://www.instagram.com/reel/DgjKyBsIAAB/)
 * to its Meta Graph API numeric mediaId by matching permalink shortcode.
 */
async function resolveReelUrlToMediaId(reelUrl) {
  const cleanUrl = String(reelUrl || '').trim();
  const match = cleanUrl.match(/instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/i);
  if (!match) {
    return { ok: false, error: 'Invalid Instagram Reel/Post URL' };
  }
  const shortcode = match[1];
  const cfg = getMetaConfig();
  if (!cfg.configured) {
    return { ok: false, shortcode, mediaId: '', reason: 'meta_not_configured' };
  }
  const mediaRes = await fetchInstagramMedia(40);
  if (!mediaRes.ok) {
    return { ok: false, shortcode, error: mediaRes.error };
  }
  const found = (mediaRes.media || []).find((m) => m.permalink && m.permalink.includes(`/${shortcode}`));
  if (!found) {
    return { ok: false, shortcode, mediaId: '', reason: 'reel_not_found_in_recent_media' };
  }
  return { ok: true, shortcode, mediaId: found.id, caption: found.caption || '', permalink: found.permalink };
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

/**
 * Check GitHub Releases (or raw version.json) for OTA App/APK updates
 */
async function checkGithubOtaUpdate(repoOverride = '') {
  let localVer = { version: '2.1.0', build: 210, notes: '' };
  try {
    const vPath = path.join(ROOT_DIR, 'version.json');
    if (fs.existsSync(vPath)) {
      localVer = JSON.parse(fs.readFileSync(vPath, 'utf8'));
    }
  } catch (_) {}

  const cfg = getMetaConfig();
  const repo = String(repoOverride || cfg.github_ota_repo || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');

  if (!repo || !repo.includes('/')) {
    return {
      ok: true,
      configured: false,
      currentVersion: localVer.version,
      currentBuild: localVer.build,
      updateAvailable: false,
      message: 'Set your GitHub repo (owner/repo) to enable OTA updates.'
    };
  }

  // 1. Check GitHub Releases API for APK asset & release tag
  try {
    const relRes = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'CodeByTushu-AutoDM-OTA'
      }
    });
    if (relRes.ok) {
      const rel = await relRes.json();
      const latestVersion = String(rel.tag_name || '').replace(/^v/i, '') || localVer.version;
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const apkAsset = assets.find(a => /\.apk$/i.test(a.name || ''));
      const updateAvailable = compareSemver(latestVersion, localVer.version) > 0;
      return {
        ok: true,
        configured: true,
        source: 'github_releases',
        repo,
        currentVersion: localVer.version,
        latestVersion,
        updateAvailable,
        releaseNotes: rel.body || rel.name || '',
        apkDownloadUrl: apkAsset ? apkAsset.browser_download_url : (rel.html_url || ''),
        htmlUrl: rel.html_url || `https://github.com/${repo}/releases`,
        publishedAt: rel.published_at || ''
      };
    }
  } catch (_) {}

  // 2. Fallback to raw version.json on main branch
  try {
    const rawRes = await fetch(`https://raw.githubusercontent.com/${repo}/main/version.json`, {
      headers: { 'User-Agent': 'CodeByTushu-AutoDM-OTA' }
    });
    if (rawRes.ok) {
      const remoteVer = await rawRes.json();
      const latestVersion = String(remoteVer.version || localVer.version).replace(/^v/i, '');
      const updateAvailable = compareSemver(latestVersion, localVer.version) > 0;
      return {
        ok: true,
        configured: true,
        source: 'github_raw',
        repo,
        currentVersion: localVer.version,
        latestVersion,
        updateAvailable,
        releaseNotes: remoteVer.notes || '',
        apkDownloadUrl: `https://github.com/${repo}/releases/latest`,
        htmlUrl: `https://github.com/${repo}`
      };
    }
  } catch (_) {}

  return {
    ok: false,
    configured: true,
    repo,
    currentVersion: localVer.version,
    updateAvailable: false,
    error: `Could not reach GitHub repo "${repo}". Make sure the repo exists or has a release.`
  };
}

/**
 * Cloud Storage Hydration & Flush (for Vercel Serverless + Upstash Redis)
 */
async function hydrateCloudStorage() {
  if (!storage.isRedisConfigured()) return;
  try {
    ensureDirectories();
    const [mappings, events, cfg] = await Promise.all([
      storage.getJson('cta_mappings', null, null),
      storage.getJson('automation_events', null, null),
      storage.getJson('meta_config', null, null)
    ]);
    if (mappings) fs.writeFileSync(MAPPINGS_PATH, JSON.stringify(mappings, null, 2), 'utf8');
    if (events) fs.writeFileSync(EVENTS_PATH, JSON.stringify(events, null, 2), 'utf8');
    if (cfg) fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
  } catch (_) {}
}

async function flushCloudStorage() {
  if (!storage.isRedisConfigured()) return;
  try {
    if (fs.existsSync(MAPPINGS_PATH)) {
      await storage.setJson('cta_mappings', JSON.parse(fs.readFileSync(MAPPINGS_PATH, 'utf8')), null);
    }
    if (fs.existsSync(EVENTS_PATH)) {
      await storage.setJson('automation_events', JSON.parse(fs.readFileSync(EVENTS_PATH, 'utf8')), null);
    }
    if (fs.existsSync(CONFIG_PATH)) {
      await storage.setJson('meta_config', JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')), null);
    }
  } catch (_) {}
}

module.exports = {
  READY_DIR,
  OUTPUT_DIR,
  MAPPINGS_PATH,
  EVENTS_PATH,
  automationEvents,
  ensureDirectories,
  slugify,
  normalizeKeyword,
  isValidResourceUrl,
  isValidResourceConfigured,
  buildSafeBrandingCta,
  analyzeContextOffline,
  analyzeAndGenerateCta,
  listMappings,
  upsertMapping,
  deleteMapping,
  buildAutomationPack,
  commentContainsKeyword,
  detectAndResolveComment,
  saveReadyPostBundle,
  getMetaConfig,
  loadEnvFile,
  saveMetaConfig,
  clearAutomationEvents,
  getSafeConfigSummary,
  verifyMetaSignature,
  getLiveStatsAndLogs,
  recordAutomationEvent,
  retryAutomationEvent,
  testMetaConnection,
  fetchInstagramMedia,
  resolveReelUrlToMediaId,
  checkGithubOtaUpdate,
  hydrateCloudStorage,
  flushCloudStorage,
  processMetaWebhookPayload
};
