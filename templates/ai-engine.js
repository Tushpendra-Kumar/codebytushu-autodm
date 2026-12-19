/**
 * CodeByTushu AI Topic & Content Engine
 * Loads 250+ Master Topics and generates structured post + code content.
 */

window.CodeByTushuAI = (function () {
  const API_BASE = window.location.port === '3000' ? '' : 'http://localhost:3000';
  let serverOnline = false;
  let masterTopics = null;
  let calendarPresets = [];
  let flatTopicsList = [];

  // Check if local Node AI/FFmpeg server is running
  async function checkServerHealth() {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${API_BASE}/api/health`, { signal: controller.signal });
      clearTimeout(t);
      if (res.ok) {
        serverOnline = true;
        return true;
      }
    } catch (_) {}
    serverOnline = false;
    return false;
  }

  function isServerOnline() {
    return serverOnline;
  }

  function getApiBase() {
    return API_BASE;
  }

  /**
   * Load both content-calendar.json and topics/master_topics.json
   */
  async function loadAllTopics() {
    flatTopicsList = [];

    try {
      const calRes = await fetch('../content-calendar.json');
      if (calRes.ok) {
        calendarPresets = await calRes.json();
      }
    } catch (_) {}

    try {
      const masterRes = await fetch('../topics/master_topics.json');
      if (masterRes.ok) {
        masterTopics = await masterRes.json();
        masterTopics.sections.forEach((sec) => {
          const modName = sec.module;
          if (Array.isArray(sec.topics)) {
            sec.topics.forEach((t, idx) => {
              flatTopicsList.push({
                id: `m_${modName}_${idx}`,
                module: modName,
                category: inferCategory(modName),
                topic: t
              });
            });
          }
          if (Array.isArray(sec.subsections)) {
            sec.subsections.forEach((sub) => {
              sub.questions.forEach((q, idx) => {
                flatTopicsList.push({
                  id: `js_${sub.name}_${idx}`,
                  module: `${modName} — ${sub.name}`,
                  category: 'JAVASCRIPT',
                  topic: q
                });
              });
            });
          }
        });
      }
    } catch (_) {}

    return { calendarPresets, flatTopicsList, masterTopics };
  }

  function inferCategory(moduleName) {
    const m = (moduleName || '').toLowerCase();
    if (m.includes('html')) return 'HTML5';
    if (m.includes('css')) return 'CSS3';
    if (m.includes('react')) return 'REACT';
    if (m.includes('node')) return 'NODE.JS';
    return 'JAVASCRIPT';
  }

  /**
   * Curated high-quality code + takeaway templates for instant offline AI generation
   */
  const KNOWLEDGE_TEMPLATES = [
    {
      match: /var.*let.*const|variable/i,
      tag: 'JAVASCRIPT',
      fileName: 'variables.js',
      title: 'var vs let vs const in JavaScript',
      subtitle: 'Understand Scope, Hoisting & Reassignment clearly',
      code: `// 1. var -> Function scoped, hoisted as undefined\nvar a = 10;\nvar a = 20; // Allowed (risky!)\n\n// 2. let -> Block scoped, can reassign\nlet b = 10;\nb = 25; // ✅ Works\n\n// 3. const -> Block scoped, cannot reassign\nconst c = 30;\n// c = 40; ❌ TypeError!`,
      keyPoints: [
        'var is function-scoped and allows accidental re-declaration',
        'let and const are block-scoped inside { } blocks',
        'Prefer const by default; use let only when value changes'
      ],
      voiceEn: 'Never confuse var, let, and const in JavaScript. var is function-scoped and can be redeclared, which causes bugs. let is block-scoped and lets you reassign values, while const stays constant. Always default to const, and use let only when needed!',
      voiceHi: 'JavaScript mein var, let aur const ka difference bohot simple hai. var function-scoped hota hai aur bugs create karta hai. let block-scoped hai aur value change karne deta hai, jabki const fixed rehta hai. Hamesha const use karo aur zaroorat padne par let!'
    },
    {
      match: /hoisting|temporal dead zone|tdz/i,
      tag: 'JAVASCRIPT',
      fileName: 'hoisting.js',
      title: 'JavaScript Hoisting & Temporal Dead Zone',
      subtitle: 'Why variables behave differently before declaration',
      code: `console.log(x); // undefined (var is hoisted)\nvar x = 10;\n\n// Temporal Dead Zone (TDZ) for let & const\n// console.log(y); ❌ ReferenceError!\nlet y = 20;\n\nsayHi(); // ✅ "Hello!" (Function declarations hoist)\nfunction sayHi() {\n  console.log("Hello!");\n}`,
      keyPoints: [
        'Declarations move to the top of scope during creation phase',
        'var initializes as undefined; let/const stay in TDZ',
        'Function declarations are fully hoisted and callable early'
      ],
      voiceEn: 'Hoisting moves declarations to the top before code runs. var gets initialized as undefined, but let and const stay in the Temporal Dead Zone and throw a ReferenceError if accessed early.',
      voiceHi: 'JavaScript mein hoisting ka matlab hai code chalne se pehle declarations memory mein upar shift ho jaati hain. var undefined deta hai, par let aur const Temporal Dead Zone mein rehte hain aur error dete hain.'
    },
    {
      match: /closure|lexical/i,
      tag: 'JAVASCRIPT',
      fileName: 'closure.js',
      title: 'What is Closure & How Does It Work?',
      subtitle: 'A function bundled together with its lexical environment',
      code: `function createCounter() {\n  let count = 0; // Private state\n  return function () {\n    count++;\n    return count;\n  };\n}\n\nconst counter = createCounter();\nconsole.log(counter()); // 1\nconsole.log(counter()); // 2`,
      keyPoints: [
        'Inner function remembers outer variables after parent returns',
        'Enables true data privacy and encapsulated state',
        'Powers currying, memoization, and React hooks'
      ],
      voiceEn: 'A closure happens when an inner function remembers variables from its outer function even after the outer function finishes executing. Here count stays private and updates every time you call counter.',
      voiceHi: 'Closure tab banta hai jab ek inner function apne outer function ke variables ko yaad rakhta hai, chahe outer function execute ho kar khatam bhi ho gaya ho. Isse private state aur counter easily bante hain.'
    },
    {
      match: /==.*===|equality|coercion/i,
      tag: 'JAVASCRIPT',
      fileName: 'equality.js',
      title: 'Difference Between == and === in JavaScript',
      subtitle: 'Loose Equality vs Strict Equality Explained',
      code: `// == (Loose Equality -> converts types)\nconsole.log(5 == '5');         // true\nconsole.log(0 == false);       // true\nconsole.log(null == undefined);// true\n\n// === (Strict Equality -> checks value & type)\nconsole.log(5 === '5');        // false ✅\nconsole.log(0 === false);      // false ✅`,
      keyPoints: [
        'Double equals (==) performs implicit type coercion',
        'Triple equals (===) checks both value AND data type',
        'Always use === to avoid unexpected bugs'
      ],
      voiceEn: 'Double equals converts types automatically, so 5 equals string 5 is true. Triple equals checks both value and type strictly. Always use triple equals in real projects.',
      voiceHi: 'Double equals automatic type conversion karta hai, isliye 5 aur string 5 true aata hai. Triple equals value aur type dono check karta hai. Hamesha triple equals use karein.'
    },
    {
      match: /null.*undefined/i,
      tag: 'JAVASCRIPT',
      fileName: 'null-undefined.js',
      title: 'Difference Between null and undefined',
      subtitle: 'Two empty values with completely different meanings',
      code: `let user;\nconsole.log(user);        // undefined (not assigned yet)\nconsole.log(typeof user); // "undefined"\n\nlet data = null;          // Intentionally empty\nconsole.log(data);        // null\nconsole.log(typeof data); // "object" (famous JS quirk!)`,
      keyPoints: [
        'undefined means a variable was declared but has no value',
        'null is an intentional empty value assigned by developer',
        'typeof null returns "object" due to legacy JS bug'
      ],
      voiceEn: 'Undefined means JavaScript has not assigned a value yet. Null means you intentionally set the value to empty. Remember that typeof null returns object.',
      voiceHi: 'Undefined ka matlab hai variable declare hua par value nahi mili. Null ka matlab hai developer ne jaan-boojh kar value empty rakhi hai.'
    },
    {
      match: /debounce|throttle/i,
      tag: 'JAVASCRIPT',
      fileName: 'debounce.js',
      title: 'Debouncing vs Throttling in JavaScript',
      subtitle: 'Optimize Search Bars, Scroll & Resize Performance',
      code: `function debounce(fn, delay = 300) {\n  let timer;\n  return (...args) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), delay);\n  };\n}\n\nconst onSearch = debounce((q) => fetchAPI(q), 400);`,
      keyPoints: [
        'Debounce waits until user stops triggering for X ms',
        'Throttle executes at most once every X ms interval',
        'Use Debounce for search inputs; Throttle for scroll events'
      ],
      voiceEn: 'Debouncing waits until the user stops typing before calling your API, saving server requests. Throttling limits a function to run once every fixed interval, great for scroll events.',
      voiceHi: 'Debouncing tab chalta hai jab user typing rok de, jo search bars ke liye best hai. Throttling ek fixed time interval par function chalata hai, jo scroll events ke liye perfect hai.'
    },
    {
      match: /event loop|microtask|call stack|async|promise/i,
      tag: 'JAVASCRIPT',
      fileName: 'event-loop.js',
      title: 'JavaScript Event Loop & Microtasks',
      subtitle: 'Call Stack vs Promise Microtask vs setTimeout',
      code: `console.log('1: Sync');\n\nsetTimeout(() => console.log('2: Macrotask'), 0);\n\nPromise.resolve().then(() => {\n  console.log('3: Microtask');\n});\n\nconsole.log('4: Sync');\n// Output: 1 -> 4 -> 3 -> 2`,
      keyPoints: [
        'Synchronous Call Stack runs top-to-bottom first',
        'Microtask Queue (Promises) always beats setTimeout',
        'Macrotask Queue runs only after microtasks clear'
      ],
      voiceEn: 'In JavaScript, synchronous code runs first. Then the Event Loop empties the entire Promise microtask queue before touching setTimeout macrotasks. That is why output is 1, 4, 3, then 2.',
      voiceHi: 'JavaScript mein pehle synchronous code chalta hai. Uske baad Event Loop Promise microtask queue ko complete karta hai, aur sabse last mein setTimeout chalta hai.'
    },
    {
      match: /map|filter|reduce|forEach|array/i,
      tag: 'JAVASCRIPT',
      fileName: 'arrays.js',
      title: 'Master JS Arrays: map, filter & reduce',
      subtitle: 'Write cleaner functional code without for-loops',
      code: `const nums = [1, 2, 3, 4, 5];\n\n// 1. filter -> keep matching items\nconst evens = nums.filter(n => n % 2 === 0); // [2, 4]\n\n// 2. map -> transform every item\nconst doubled = evens.map(n => n * 2);     // [4, 8]\n\n// 3. reduce -> combine into single value\nconst sum = doubled.reduce((acc, n) => acc + n, 0); // 12`,
      keyPoints: [
        'filter() returns a new array of items passing condition',
        'map() transforms every element into a new array',
        'reduce() folds all items down into one single result'
      ],
      voiceEn: 'Stop writing manual for-loops for arrays. Use filter to keep matching items, map to transform each item, and reduce to combine everything into a single value.',
      voiceHi: 'Array ke liye for-loops chhodo aur yeh 3 methods use karo: filter matching items rakhta hai, map har item ko transform karta hai, aur reduce sabko ek value mein jod deta hai.'
    },
    {
      match: /react|useEffect|useState|useMemo|useCallback|hook|virtual dom/i,
      tag: 'REACT',
      fileName: 'App.jsx',
      title: 'React useEffect Cleanup Best Practice',
      subtitle: 'Stop memory leaks and duplicate API calls',
      code: `useEffect(() => {\n  const timer = setInterval(() => {\n    setSeconds(s => s + 1);\n  }, 1000);\n\n  // Cleanup runs on unmount!\n  return () => clearInterval(timer);\n}, []);`,
      keyPoints: [
        'Always return a cleanup function for timers & listeners',
        'Prevents memory leaks when components unmount',
        'Use functional updater s => s + 1 to avoid stale state'
      ],
      voiceEn: 'Always return a cleanup function inside React useEffect whenever you set timers or event listeners. This prevents memory leaks when your component unmounts.',
      voiceHi: 'React useEffect ke andar jab bhi timer ya event listener lagao, toh cleanup function return karna mat bhulo. Isse memory leaks nahi hote.'
    },
    {
      match: /css|flexbox|grid|center|responsive|animation|glassmorphism/i,
      tag: 'CSS3',
      fileName: 'styles.css',
      title: 'Modern CSS: Center Anything in 2 Lines',
      subtitle: 'Forget absolute positioning and margin hacks',
      code: `/* Method 1: CSS Grid (Fastest) */\n.container {\n  display: grid;\n  place-items: center;\n}\n\n/* Method 2: Flexbox */\n.flex-box {\n  display: flex;\n  justify-content: center;\n  align-items: center;\n}`,
      keyPoints: [
        'place-items: center aligns both horizontal & vertical axes',
        'Works cleanly across all modern browsers',
        'Zero position absolute or transform hacks needed'
      ],
      voiceEn: 'Centering a div in modern CSS takes just two lines. Set display grid and place-items center, and your element stays perfectly centered on every screen.',
      voiceHi: 'Modern CSS mein kisi bhi div ko center karna sirf do line ka kaam hai. Display grid aur place-items center lagao aur kaam ho gaya!'
    },
    {
      match: /node|express|jwt|middleware|api|mongo|stream/i,
      tag: 'NODE.JS',
      fileName: 'server.js',
      title: 'Express.js Middleware Pipeline Explained',
      subtitle: 'How requests flow through your Node.js backend',
      code: `const authGuard = (req, res, next) => {\n  const token = req.headers.authorization;\n  if (!token) {\n    return res.status(401).json({ error: 'Unauthorized' });\n  }\n  next(); // Pass control to next handler\n};\n\napp.get('/api/profile', authGuard, getProfile);`,
      keyPoints: [
        'Middleware runs between incoming request and final route',
        'Call next() to continue or return response early',
        'Ideal for auth checks, logging, and error handling'
      ],
      voiceEn: 'Express middleware sits between the incoming request and your route handler. Validate tokens, log requests, and call next to pass control forward.',
      voiceHi: 'Express middleware incoming request aur route handler ke beech mein chalta hai. Authentication check karke next call karein ya error return karein.'
    },
    {
      match: /email|company|companies|hr|apply|job|hiring|referral/i,
      tag: 'CAREER / JOBS',
      fileName: 'apply-list.txt',
      title: 'Top Tech Companies HR Email IDs & Apply List',
      subtitle: 'Direct HR contacts & referral outreach template for developers',
      code: `// Cold Email Structure That Gets Replies\nSubject: Frontend / Full-Stack Dev Application - [Your Name]\n\nHi [HR Name],\nI built 3 production React & Node.js apps.\nPortfolio: codebytushu.com | GitHub: /codebytushu\nAttached: Resume (1-page ATS friendly)\nWould love to interview for open dev roles!`,
      keyPoints: [
        'Verified HR & tech recruiter email list included',
        'High-converting cold email template ready to copy',
        'Direct career portal links for 50+ hiring startups'
      ],
      ctaKeyword: 'EMAIL',
      ctaText: 'Agar aapko companies ki verified HR email IDs aur complete apply details chahiye, toh comment mein "EMAIL" likhein — directly DM me link send kar dunga!'
    },
    {
      match: /html|semantic|seo|meta|aria|accessibility|form/i,
      tag: 'HTML5',
      fileName: 'index.html',
      title: 'Why Semantic HTML5 Matters for SEO',
      subtitle: 'Stop using <div> for everything on your page',
      code: `<!-- ❌ Avoid div soup -->\n<div class="top">...</div>\n\n<!-- ✅ Use Semantic HTML5 -->\n<header>\n  <nav aria-label="Main Navigation">...</nav>\n</header>\n<main>\n  <article><h1>CodeByTushu</h1></article>\n</main>\n<footer>...</footer>`,
      keyPoints: [
        'Search engines rank semantic pages higher in SEO',
        'Screen readers navigate landmarks effortlessly',
        'Makes HTML cleaner and easier to maintain'
      ],
      voiceEn: 'Stop wrapping everything inside div tags. Semantic tags like header, nav, main, and article boost your Google SEO and help screen readers understand your page.',
      voiceHi: 'Har jagah div lagana band karo. Header, nav, main aur article jaise semantic tags use karne se SEO aur accessibility dono improve hote hain.'
    }
  ];

  const SAFE_BRANDING_CTA = 'Is reel ko Save karein 📌 aur daily coding & career updates ke liye @codebytushu follow karein!';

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

  function normalizeKeyword(keyword) {
    return String(keyword || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 20);
  }

  const CTA_ENTITY_RULES = [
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

  const CTA_STOPWORDS = new Set([
    'WHAT', 'HOW', 'WHY', 'WHEN', 'WHERE', 'WHICH', 'DOES', 'WORK', 'WORKS', 'EXPLAINED',
    'EXPLAIN', 'GUIDE', 'COMPLETE', 'FULL', 'MASTER', 'LEARN', 'TUTORIAL', 'TIPS', 'TRICKS',
    'BEST', 'PRACTICE', 'PRACTICES', 'DIFFERENCE', 'BETWEEN', 'WITH', 'FROM', 'THAT', 'THIS',
    'YOUR', 'THEIR', 'ABOUT', 'INTO', 'USING', 'BUILD', 'CREATE', 'MAKE', 'VIDEO', 'REEL',
    'SHORT', 'INSTA', 'INSTAGRAM', 'CODEBYTUSHU', 'PART', 'SERIES', 'BASICS', 'ADVANCED',
    'SIMPLE', 'EASY', 'MINUTES', 'SECONDS', 'LINES', 'LINE', 'STOP', 'NEVER', 'ALWAYS', 'TOP'
  ]);

  function generateTopicCta(topic, category, title, extraContext = {}) {
    const cleanTitle = String(title || topic || 'is topic').trim();
    const rawShort = cleanTitle
      .replace(/^(what is|difference between|how to|how does|master|why)\s+/i, '')
      .replace(/[?!.]+$/, '')
      .trim();
    const shortTitle = rawShort.length > 36
      ? (rawShort.slice(0, 36).replace(/\s+\S*$/, '').trim() || rawShort.slice(0, 36))
      : rawShort;

    const discussed = Array.isArray(extraContext.discussedTopics)
      ? extraContext.discussedTopics.join(' ')
      : Array.isArray(extraContext.keyPoints)
        ? extraContext.keyPoints.join(' ')
        : String(extraContext.discussedTopics || '');
    const scriptText = String(extraContext.script || extraContext.code || '');
    const transcriptText = String(extraContext.transcript || extraContext.notes || '');

    const primaryText = `${topic || ''} ${title || ''} ${discussed} ${category || ''}`;
    const fullText = `${primaryText} ${transcriptText} ${scriptText}`;

    let bestRule = null;
    let bestScore = 0;
    for (const rule of CTA_ENTITY_RULES) {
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
      const tokens = `${cleanTitle} ${discussed}`
        .replace(/[^a-zA-Z0-9\s+#.-]/g, ' ')
        .split(/\s+/)
        .map((w) => w.toUpperCase().replace(/[^A-Z0-9]/g, ''))
        .filter((u) => u.length >= 2 && u.length <= 12 && !CTA_STOPWORDS.has(u) && !/^\d+$/.test(u));

      ctaKeyword = tokens[0] || normalizeKeyword(category).slice(0, 10) || 'NOTES';
      detectedIntent = 'custom_topic_resources';
      if (/function|method|code|algorithm|pattern|hook/i.test(fullText)) {
        need = `${shortTitle} ke practical examples, functions explanation aur implementation guide`;
      } else if (/company|companies|hr|apply|career|salary|job/i.test(fullText)) {
        need = `${shortTitle} ki complete details, official links aur apply resources`;
        channel = 'Gmail/DM par';
      } else if (/interview|question|quiz|output/i.test(fullText)) {
        need = `${shortTitle} ke interview questions, solutions aur detailed notes`;
      } else {
        need = `${shortTitle} ke complete notes, practical examples aur source resources`;
      }
    }

    const ctaText = `Agar aapko ${shortTitle} ke ${need} chahiye, toh comment mein "${ctaKeyword}" likhein — main aapko ${channel} complete resource link send kar dunga!`;
    const resourceConfigured = isValidResourceConfigured({
      resourceLink: extraContext.resourceLink,
      resourceInfo: extraContext.resourceInfo
    });

    return {
      ctaKeyword,
      ctaText,
      safeCtaText: SAFE_BRANDING_CTA,
      activeCtaText: resourceConfigured ? ctaText : SAFE_BRANDING_CTA,
      promisedResource: extraContext.resourceTitle || `${shortTitle} — ${need}`,
      detectedIntent,
      reasoning: `Analyzed title, script/code, transcript & topic context; selected "${ctaKeyword}".`,
      resourceConfigured,
      status: resourceConfigured ? 'ready' : 'pending_resource',
      notification: resourceConfigured
        ? null
        : `Resource configure karna pending hai! "${ctaKeyword}" ke liye valid Resource Link add karein. Fake link generate nahi kiya gaya hai aur final video mein resource-delivery promise tab tak hold par hai.`,
      source: 'context-analyzer'
    };
  }

  /**
   * AI-Powered Dynamic CTA Generator (Calls backend /api/generate-cta, Gemini REST, or local context analyzer)
   */
  async function generateDynamicCta(context = {}) {
    await checkServerHealth();
    const resourceConfigured = isValidResourceConfigured({
      resourceLink: context.resourceLink,
      resourceInfo: context.resourceInfo
    });

    if (serverOnline) {
      try {
        const res = await fetch(`${API_BASE}/api/generate-cta`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(context)
        });
        const data = await res.json();
        if (res.ok && data.cta) {
          return data.cta;
        }
      } catch (_) {}
    }

    const trimmedKey = String(context.apiKey || '').trim();
    if (trimmedKey) {
      try {
        const discussed = Array.isArray(context.discussedTopics)
          ? context.discussedTopics.join(' | ')
          : Array.isArray(context.keyPoints)
            ? context.keyPoints.join(' | ')
            : String(context.discussedTopics || '');
        const prompt = `Analyze this @codebytushu Instagram Reel and independently pick the best CTA & automation keyword.
Title: "${context.title || context.topic || ''}"
Category: "${context.category || ''}"
Script/Code: "${String(context.script || context.code || '').slice(0, 1200)}"
Transcript/Notes: "${String(context.transcript || context.notes || '').slice(0, 1200)}"
Discussed Topics: "${discussed}"
Resource Configured: ${resourceConfigured ? 'YES' : 'NO'}

Pick ANY short uppercase keyword (2-12 chars A-Z0-9, not limited to examples) and write a crisp Hinglish CTA under 145 chars telling viewers what resource they get when they comment the keyword. NEVER invent any URL.
Return ONLY JSON: {"ctaKeyword":"...", "ctaText":"...", "promisedResource":"...", "detectedIntent":"...", "reasoning":"..."}`;

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(trimmedKey)}`;
        const gRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        });
        const gData = await gRes.json();
        if (!gData.error) {
          const parsed = JSON.parse(gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
          const kw = normalizeKeyword(parsed.ctaKeyword);
          if (kw && parsed.ctaText) {
            return {
              ctaKeyword: kw,
              ctaText: String(parsed.ctaText).trim(),
              safeCtaText: SAFE_BRANDING_CTA,
              activeCtaText: resourceConfigured ? String(parsed.ctaText).trim() : SAFE_BRANDING_CTA,
              promisedResource: parsed.promisedResource || `${context.title || kw} resources`,
              detectedIntent: parsed.detectedIntent || 'ai_detected',
              reasoning: parsed.reasoning || 'Generated by Gemini AI.',
              resourceConfigured,
              status: resourceConfigured ? 'ready' : 'pending_resource',
              notification: resourceConfigured
                ? null
                : `Resource configure karna pending hai! "${kw}" ke liye valid Resource Link add karein.`,
              source: 'gemini'
            };
          }
        }
      } catch (_) {}
    }

    return generateTopicCta(context.topic || context.title, context.category, context.title, context);
  }

  /**
   * Generate post content + code + Dynamic CTA for ANY topic or reel script
   */
  async function generateForTopic({
    topic,
    category = 'JAVASCRIPT',
    apiKey = '',
    script = '',
    transcript = '',
    discussedTopics = [],
    reelUrl = '',
    resourceLink = '',
    resourceTitle = '',
    resourceInfo = ''
  }) {
    const cleanTopic = (topic || '').replace(/^\d+\.\s*/, '').trim();
    if (!cleanTopic) {
      throw new Error('Please enter or select a topic first.');
    }

    await checkServerHealth();

    // 1. Try Gemini AI (via backend if online, or direct Gemini REST if key provided)
    const trimmedKey = (apiKey || '').trim();
    if (trimmedKey) {
      if (serverOnline) {
        const res = await fetch(`${API_BASE}/api/ai-generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: cleanTopic,
            category,
            apiKey: trimmedKey,
            script,
            transcript,
            discussedTopics,
            reelUrl,
            resourceLink,
            resourceTitle,
            resourceInfo
          })
        });
        const data = await res.json();
        if (res.ok && data.content) {
          return { ...data.content, source: 'gemini' };
        }
      } else {
        const extra = [
          reelUrl ? `Reference Reel: ${reelUrl}` : '',
          script ? `Script/Code:\n${script.slice(0, 1000)}` : '',
          transcript ? `Transcript:\n${transcript.slice(0, 1000)}` : ''
        ].filter(Boolean).join('\n');
        const prompt = `Create an Instagram educational post for @codebytushu on topic: "${cleanTopic}" (${category}). ${extra}\nReturn ONLY JSON with keys: tag, fileName, title, subtitle, code (6-11 lines), keyPoints (array of 3 short strings), notes (4-line study notes), pdfSections (array of 4 objects with {heading, body, bullets} providing deeply researched, practical, interview-ready content), ctaKeyword (1 uppercase trigger word specific to topic, not limited to presets), ctaText (natural Hinglish CTA under 140 chars telling viewers what they get when they comment ctaKeyword), promisedResource.`;
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(trimmedKey)}`;
        const gRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        });
        const gData = await gRes.json();
        if (!gData.error) {
          const parsed = JSON.parse(gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
          if (parsed.title) {
            const ctaMeta = await generateDynamicCta({
              topic: cleanTopic,
              title: parsed.title,
              subtitle: parsed.subtitle,
              category: parsed.tag || category,
              script: script || parsed.code,
              transcript: transcript || parsed.notes,
              discussedTopics: parsed.keyPoints || discussedTopics,
              reelUrl,
              resourceLink,
              resourceTitle,
              resourceInfo
            });
            const deepPdfSections = (Array.isArray(parsed.pdfSections) && parsed.pdfSections.length > 0)
              ? parsed.pdfSections
              : buildDeepTopicPdfSections({
                  title: parsed.title,
                  subtitle: parsed.subtitle,
                  tag: parsed.tag || category,
                  code: parsed.code,
                  keyPoints: parsed.keyPoints,
                  notes: parsed.notes
                });
            return {
              ...parsed,
              pdfSections: deepPdfSections,
              ctaKeyword: normalizeKeyword(parsed.ctaKeyword) || ctaMeta.ctaKeyword,
              ctaText: parsed.ctaText || ctaMeta.ctaText,
              promisedResource: parsed.promisedResource || ctaMeta.promisedResource,
              safeCtaText: ctaMeta.safeCtaText,
              resourceConfigured: ctaMeta.resourceConfigured,
              ctaStatus: ctaMeta.status,
              ctaNotification: ctaMeta.notification,
              ctaReasoning: ctaMeta.reasoning,
              source: 'gemini'
            };
          }
        }
      }
    }

    // 2. Smart built-in knowledge match
    const found = KNOWLEDGE_TEMPLATES.find((t) => t.match.test(cleanTopic));
    if (found && !script) {
      const smartCta = await generateDynamicCta({
        topic: cleanTopic,
        title: found.title,
        subtitle: found.subtitle,
        category: found.tag,
        script: found.code,
        transcript: transcript || found.voiceHi || found.voiceEn || found.subtitle,
        discussedTopics: found.keyPoints,
        reelUrl,
        resourceLink,
        resourceTitle,
        resourceInfo
      });
      return {
        tag: found.tag,
        fileName: found.fileName,
        title: found.title,
        subtitle: found.subtitle,
        code: found.code,
        keyPoints: found.keyPoints,
        notes: transcript || found.voiceHi || found.voiceEn || found.subtitle,
        pdfSections: buildDeepTopicPdfSections({
          title: found.title,
          subtitle: found.subtitle,
          tag: found.tag,
          code: found.code,
          keyPoints: found.keyPoints,
          notes: transcript || found.voiceHi || found.voiceEn || found.subtitle
        }),
        ctaKeyword: found.ctaKeyword || smartCta.ctaKeyword,
        ctaText: found.ctaText || smartCta.ctaText,
        promisedResource: smartCta.promisedResource,
        safeCtaText: smartCta.safeCtaText,
        resourceConfigured: smartCta.resourceConfigured,
        ctaStatus: smartCta.status,
        ctaNotification: smartCta.notification,
        ctaReasoning: smartCta.reasoning,
        source: 'builtin'
      };
    }

    // 3. Universal intelligent fallback (supports custom reel script & transcript too!)
    const upperCat = (category || 'JAVASCRIPT').toUpperCase();
    const ext = upperCat.includes('CSS') ? 'styles.css'
      : upperCat.includes('HTML') ? 'index.html'
      : upperCat.includes('REACT') ? 'Component.jsx'
      : upperCat.includes('PYTHON') ? 'main.py'
      : upperCat.includes('SQL') ? 'queries.sql'
      : upperCat.includes('CAREER') ? 'apply-details.txt'
      : 'script.js';

    const codeTemplate = script && script.trim()
      ? script.trim().split('\n').slice(0, 12).join('\n')
      : upperCat.includes('CSS')
        ? `/* ${cleanTopic} */\n.card {\n  display: grid;\n  place-items: center;\n  padding: 24px;\n  border-radius: 16px;\n}`
        : upperCat.includes('HTML')
          ? `<!-- ${cleanTopic} -->\n<section aria-label="feature">\n  <h2>${cleanTopic}</h2>\n  <p>Clean, accessible & SEO-ready markup</p>\n</section>`
          : `// Topic: ${cleanTopic}\nfunction solveConcept(input) {\n  // Clean & optimal implementation\n  const result = input;\n  console.log("Mastered:", result);\n  return result;\n}\n\nsolveConcept("${cleanTopic.slice(0, 24)}");`;

    const keyPoints = (Array.isArray(discussedTopics) && discussedTopics.length > 0)
      ? discussedTopics.slice(0, 3)
      : [
          `Core concept behind ${cleanTopic.slice(0, 42)}`,
          `Practical examples & real-world ${upperCat} usage`,
          `Save & follow @codebytushu for complete breakdown`
        ];
    const notesText = transcript && transcript.trim()
      ? transcript.trim()
      : `${cleanTopic} is an essential ${upperCat} topic frequently asked in technical interviews and used in production projects. Review the practical breakdown above and save these notes for quick revision.`;

    const smartCta = await generateDynamicCta({
      topic: cleanTopic,
      title: cleanTopic,
      category: upperCat,
      script: codeTemplate,
      transcript: notesText,
      discussedTopics: keyPoints,
      reelUrl,
      resourceLink,
      resourceTitle,
      resourceInfo
    });

    return {
      tag: upperCat,
      fileName: ext,
      title: cleanTopic,
      subtitle: `Master this essential ${upperCat} interview & project concept.`,
      code: codeTemplate,
      keyPoints,
      notes: notesText,
      pdfSections: buildDeepTopicPdfSections({
        title: cleanTopic,
        subtitle: `Master this essential ${upperCat} interview & project concept.`,
        tag: upperCat,
        code: codeTemplate,
        keyPoints,
        notes: notesText
      }),
      ctaKeyword: smartCta.ctaKeyword,
      ctaText: smartCta.ctaText,
      promisedResource: smartCta.promisedResource,
      safeCtaText: smartCta.safeCtaText,
      resourceConfigured: smartCta.resourceConfigured,
      ctaStatus: smartCta.status,
      ctaNotification: smartCta.notification,
      ctaReasoning: smartCta.reasoning,
      source: 'context-analyzer'
    };
  }

  const DEEP_PDF_CURATED = [
    {
      match: /closure|lexical/i,
      sections: [
        {
          heading: '1. Deep Mental Model: How Closures Actually Work in V8',
          body: 'A closure is formed whenever a nested function retains a live reference to variables from its outer lexical environment even after the outer function finishes executing and pops off the call stack. Rather than copying values, JavaScript stores captured variables inside a heap-allocated Closure Environment record.',
          bullets: [
            'Lexical scope is decided at write/compile time, not at call time.',
            'Captured bindings stay alive in memory as long as the inner function reference exists.',
            'Each invocation of createCounter() allocates an independent private state frame.'
          ]
        },
        {
          heading: '2. Step-by-Step Execution Trace',
          body: 'When createCounter() runs, let count = 0 is hoisted into the LexicalEnvironment. Returning the inner function attaches an internal [[Environment]] pointer referencing that count variable. Every call to counter() mutates that same shared binding rather than resetting to 0.',
          bullets: [
            'Call 1 -> counter() reads count (0), increments to 1, returns 1.',
            'Call 2 -> counter() reads updated count (1), increments to 2, returns 2.',
            'Calling createCounter() a second time starts a brand-new isolated counter at 0.'
          ]
        },
        {
          heading: '3. Production Use Cases & React/Node Patterns',
          body: 'Closures power module encapsulation, event handlers, debounce/throttle utilities, currying, memoization caches, and React hook state tracking between re-renders.',
          bullets: [
            'Data Privacy: Hide internal tokens/counters without exposing mutable globals.',
            'Debounce & Throttle: Store timerId across rapid input/scroll events.',
            'Once / Memoize Helpers: Cache expensive computation results safely by key.'
          ]
        },
        {
          heading: '4. Common Bugs, Memory Leaks & Interview Q&A',
          body: 'Classic trap: using var inside a for loop shares one function-scoped binding across all setTimeout callbacks; switch to let for block-scoped bindings per iteration. Also guard against holding large DOM nodes inside long-lived closures.',
          bullets: [
            'Q: Why did var i print 3 three times in a loop? A: All closures shared one function-scoped i.',
            'Q: Difference between scope and closure? A: Scope defines lookup rules; closure preserves outer bindings after return.',
            'Practice Task: Build a once(fn) and memoize(fn) helper using closures and test both.'
          ]
        }
      ]
    },
    {
      match: /debounce|throttle/i,
      sections: [
        {
          heading: '1. Core Concept: Debounce vs Throttle',
          body: 'Both rate-limit high-frequency browser events (typing, scroll, resize), but solve opposite UX goals. Debounce waits for a quiet pause after the final event before firing once; Throttle guarantees at most one execution every N milliseconds while events continue.',
          bullets: [
            'Debounce resets its timer on every call -> runs after user stops interacting.',
            'Throttle uses a cooldown flag/timestamp -> runs at steady intervals during scrolling/dragging.',
            'Both rely on a closure to keep timerId / lastRan private across events.'
          ]
        },
        {
          heading: '2. Step-by-Step Implementation Breakdown',
          body: 'Clear any pending timeout via clearTimeout(timer) before scheduling setTimeout(() => fn.apply(this, args), delay). Preserving this and arguments ensures object methods and event payloads pass through untouched.',
          bullets: [
            'Capture timer = null inside the outer debounce wrapper.',
            'Cancel prior timer on rapid keystrokes so outdated API searches never fire.',
            'Use fn.apply(this, args) to keep original execution context intact.'
          ]
        },
        {
          heading: '3. Real-World Scenarios & Performance Impact',
          body: 'Without debouncing an autocomplete input, typing a 10-letter query fires 10 network requests and risks out-of-order race conditions. With a 300ms debounce, only 1 clean request runs after the user pauses.',
          bullets: [
            'Use Debounce for: Search bars, auto-save drafts, window resize recalculations.',
            'Use Throttle for: Infinite scroll checks, mousemove tracking, game/analytics heartbeats.',
            'Combine with AbortController to cancel in-flight fetch calls when a newer query fires.'
          ]
        },
        {
          heading: '4. Pitfalls & Interview Follow-ups',
          body: 'Never create the debounced function directly inside a React render body without useMemo/useCallback, or a fresh timer resets on every render. Clean up pending timers on component unmount.',
          bullets: [
            'Q: How do you support leading-edge execution? A: Invoke immediately if !timer, then block until timeout clears.',
            'Q: Why not use arrow function inside returned wrapper? A: Arrow functions cannot bind dynamic `this`.',
            'Practice Task: Add a `.cancel()` method on your debounce wrapper and wire it to React useEffect cleanup.'
          ]
        }
      ]
    },
    {
      match: /promise|async|await|event loop|microtask/i,
      sections: [
        {
          heading: '1. Deep Dive: Event Loop, Microtasks & Macrotasks',
          body: 'JavaScript executes synchronous code on a single Call Stack, while async APIs (fetch, timers, I/O) run in browser/libuv threads and queue callbacks into either the Microtask Queue (Promises, queueMicrotask) or Macrotask Queue (setTimeout, setInterval, UI events).',
          bullets: [
            'Execution Priority: Sync Call Stack -> ALL queued Microtasks -> 1 Macrotask -> repeat.',
            'Promise.then / async-await continuations ALWAYS run before setTimeout(..., 0).',
            'Blocking sync loops freeze both queues and drop UI frames.'
          ]
        },
        {
          heading: '2. Promise Combinators Comparison Guide',
          body: 'Choosing the right combinator avoids slow sequential awaits and handles partial failures cleanly in production dashboards.',
          bullets: [
            'Promise.all([...]): Fastest parallel execution; rejects immediately if ANY promise fails.',
            'Promise.allSettled([...]): Waits for all and returns {status, value/reason} for partial resilience.',
            'Promise.race([...]): Settles with first resolved OR rejected (great for request timeouts).',
            'Promise.any([...]): Resolves on first success; throws AggregateError only if ALL fail.'
          ]
        },
        {
          heading: '3. Error Handling & Production Patterns',
          body: 'Wrap independent awaits cleanly with try/catch, avoid awaiting inside `.forEach` loops, and kick off independent fetches concurrently before awaiting.',
          bullets: [
            'Bad (Sequential): await getUser(); await getPosts(); -> doubles wait time.',
            'Good (Parallel): const [u, p] = await Promise.all([getUser(), getPosts()]);',
            'Always handle unhandled rejections at API boundaries with user-friendly fallback states.'
          ]
        },
        {
          heading: '4. Top Interview Output Questions & Practice',
          body: 'Interviewers test exact print order across console.log, Promise.resolve().then(), async functions, and setTimeout(..., 0). Remember: the body inside `new Promise((res) => ...)` runs synchronously until `res()` triggers microtasks.',
          bullets: [
            'Output Order Rule: Sync logs -> Promise microtasks -> setTimeout macrotasks.',
            'Q: What does an async function always return? A: A Promise wrapping its return value.',
            'Practice Task: Write a retryWithBackoff(fn, retries, delayMs) helper using async/await.'
          ]
        }
      ]
    },
    {
      match: /react|useeffect|usestate|usememo|usecallback|hook|virtual dom/i,
      sections: [
        {
          heading: '1. Core Architecture & Re-Render Lifecycle',
          body: 'React tracks component UI declaratively using a lightweight Virtual DOM tree. Whenever state or props update via a setter, React schedules a reconciliation pass, diffs new elements against the previous fiber tree, and commits minimal real DOM mutations.',
          bullets: [
            'Never mutate state arrays/objects in place; pass a new reference so Object.is detects change.',
            'Keep hooks at the top level of components/custom hooks (never inside loops or conditions).',
            'Use stable unique IDs (not array indexes) as `key` props in dynamic lists.'
          ]
        },
        {
          heading: '2. Dependency Arrays, Stale Closures & Cleanup',
          body: 'Every reactive value read inside useEffect, useMemo, or useCallback belongs in its dependency array. Omitting dependencies causes stale state bugs; returning a cleanup function prevents leaked timers, listeners, and duplicate API writes.',
          bullets: [
            'Empty `[]` runs once on mount; omitted array runs after every render.',
            'Always abort fetch requests or clear intervals in `return () => cleanup()`.',
            'Functional updater `setCount(c => c + 1)` avoids needing `count` in dependencies.'
          ]
        },
        {
          heading: '3. Performance & Production Best Practices',
          body: 'Optimize only when profiling shows real work. Colocate state close to where it is needed, memoize heavy derived lists with useMemo, and stabilize callback identities passed to React.memo children with useCallback.',
          bullets: [
            'Derive computed values directly during render instead of storing duplicate state via useEffect.',
            'Lazy-load heavy route bundles with React.lazy + Suspense.',
            'Extract reusable stateful logic cleanly into custom hooks (useFetch, useDebounce).'
          ]
        },
        {
          heading: '4. Frequently Asked React Interview Q&As',
          body: 'Be ready to explain StrictMode double-invocation in development (designed to expose missing effect cleanups) and why Batching groups multiple setState calls into a single re-render in React 18+.',
          bullets: [
            'Q: Why not use array index as key? A: Reordering/deleting items corrupts component state.',
            'Q: useMemo vs useCallback? A: useMemo caches a computed value; useCallback caches the function reference.',
            'Practice Task: Build a custom useFetch(url) hook with loading, error, data, and AbortController cleanup.'
          ]
        }
      ]
    },
    {
      match: /flexbox|css grid|grid|responsive|tailwind|css/i,
      sections: [
        {
          heading: '1. Layout Mental Model: Flexbox vs CSS Grid',
          body: 'Flexbox excels at 1-dimensional alignment along a single row or column where content dictates sizing. CSS Grid provides true 2-dimensional layout control across rows and columns simultaneously with track sizing like `fr`, `minmax()`, and `auto-fit`.',
          bullets: [
            'Use Flexbox for: Navbars, button groups, centered cards, vertical stacking with gap.',
            'Use Grid for: Page shells, responsive card galleries, asymmetric Bento grids.',
            'Replace legacy margin hacks with `gap` on flex/grid containers for consistent spacing.'
          ]
        },
        {
          heading: '2. Zero-Media-Query Responsive Formula',
          body: 'The pattern `grid-template-columns: repeat(auto-fit, minmax(260px, 1fr))` automatically wraps cards from 1 column on mobile to 3-4 columns on wide screens without brittle breakpoint rules.',
          bullets: [
            'minmax(min, max) stops cards from squishing narrower than readable width.',
            'clamp(min, preferred, max) creates fluid typography without breakpoint jumps.',
            'Always pair fluid layouts with `box-sizing: border-box` globally.'
          ]
        },
        {
          heading: '3. Common Layout Bugs & Fixes',
          body: 'Flex/Grid children default to `min-width: auto`, which lets long unbreakable text or code blocks blow out container widths. Adding `min-width: 0` on the child allows proper wrapping and ellipsis truncation.',
          bullets: [
            'Overflowing flex item? Add `min-width: 0` on the flex child.',
            'Sticky header not sticking? Check ancestor elements for `overflow: hidden`.',
            'Z-index ignored? Verify whether an ancestor created a new stacking context (transform/opacity).'
          ]
        },
        {
          heading: '4. Accessibility, Performance & Practice',
          body: 'Animate only compositor-friendly properties (`transform` and `opacity`) for smooth 60fps transitions instead of animating `width`, `top`, or `left` which trigger costly layout reflows.',
          bullets: [
            'Respect `@media (prefers-reduced-motion: reduce)` for accessible motion.',
            'Use CSS Custom Properties (`--var`) for instant Light/Dark multi-theme switching.',
            'Practice Task: Build a responsive 12-card pricing/portfolio dashboard grid with zero media queries.'
          ]
        }
      ]
    },
    {
      match: /hr|email|hiring|job|vacancy|apply|intern|referral|resume|linkedin/i,
      sections: [
        {
          heading: '1. Cold Outreach & Direct HR Application Blueprint',
          body: 'Sending generic "PFA resume" emails gets ignored in crowded recruiter inboxes. High-converting outreach proves role fit in the first 3 lines, highlights 1-2 measurable projects/skills, and includes an easy resume link + portfolio/GitHub.',
          bullets: [
            'Subject Line Formula: [Role Title] Application - [Your Name] | [Top 2 Skills / Experience]',
            'Keep email body under 120 words so HRs can scan it on mobile in 10 seconds.',
            'Send between Tuesday-Thursday 9:30 AM - 11:30 AM IST for highest open rates.'
          ]
        },
        {
          heading: '2. Ready-to-Copy Cold Email Template (Fresher & Experienced)',
          body: 'Subject: Frontend / Full-Stack Developer Application - [Your Name] | React, Node.js, JS. Hi [HR/Hiring Manager Name], I noticed [Company] is hiring for [Role]. Over the past [X months/years], I built [Project Name] using [Tech Stack], improving [metric/feature]. Attached is my 1-page ATS resume + GitHub: [Link]. Would love a quick 10-min chat if my profile matches your requirements. Regards, [Your Name] | [Phone].',
          bullets: [
            'Customize Line 1 with the exact company name & open role from their careers page.',
            'Attach PDF named cleanly: FirstName_LastName_Role_Resume.pdf (never Resume(3).pdf).',
            'Always include live deployed links so recruiters can test your work in 1 click.'
          ]
        },
        {
          heading: '3. Follow-Up Cadence & LinkedIn Referral Strategy',
          body: 'Over 60% of replies happen on Follow-Up #1 or #2, not the initial cold mail. Pair every application email with 2 polite LinkedIn referral messages to engineers currently working on that team.',
          bullets: [
            'Day 1: Apply on Careers Portal + Send personalized email to HR/Tech Recruiter.',
            'Day 3: Request LinkedIn referral with Job ID + 2-sentence proof-of-work summary.',
            'Day 6 & Day 12: Send short polite bump reply on the original email thread.'
          ]
        },
        {
          heading: '4. Checklist Before Hitting Send',
          body: 'Verify zero typos, working clickable links in your resume PDF, public GitHub pinned repos with README screenshots, and active availability for interview rounds.',
          bullets: [
            'ATS Resume Score Check: Match exact keywords from the Job Description.',
            'Remove photo/tables from ATS resume; use single-column clean PDF.',
            'Follow @codebytushu on Instagram & YouTube for verified HR email kits & daily job alerts!'
          ]
        }
      ]
    }
  ];

  function buildDeepTopicPdfSections({ title = '', subtitle = '', tag = 'TECH', code = '', keyPoints = [], notes = '' }) {
    const cleanTitle = String(title || 'Developer Guide').replace(/[^\x20-\x7E]/g, '').trim() || 'Developer Guide';
    const cleanTag = String(tag || 'TECH').replace(/[^\x20-\x7E]/g, '').toUpperCase() || 'TECH';
    const cleanSub = String(subtitle || '').replace(/[^\x20-\x7E]/g, '').trim();
    const cleanNotes = String(notes || '').replace(/[^\x20-\x7E\n]/g, '').trim();
    const corpus = `${cleanTitle} ${cleanTag} ${cleanSub} ${cleanNotes}`.trim();

    const matched = DEEP_PDF_CURATED.find((entry) => entry.match.test(corpus));
    if (matched) {
      const cloned = matched.sections.map((s) => ({
        heading: s.heading,
        body: s.body,
        bullets: [...s.bullets]
      }));
      if (Array.isArray(keyPoints) && keyPoints.length > 0 && cloned[0]) {
        const extraBullets = keyPoints
          .map((p) => String(p).replace(/[^\x20-\x7E]/g, '').trim())
          .filter(Boolean);
        cloned[0].bullets = Array.from(new Set([...extraBullets, ...cloned[0].bullets])).slice(0, 4);
      }
      return cloned;
    }

    const pts = (Array.isArray(keyPoints) ? keyPoints : [])
      .map((p) => String(p).replace(/[^\x20-\x7E]/g, '').trim())
      .filter(Boolean);
    const codeLinesCount = code ? String(code).split('\n').filter((l) => l.trim()).length : 0;

    return [
      {
        heading: `1. Core Fundamentals: ${cleanTitle}`,
        body: `${cleanTitle} (${cleanTag}) is a high-impact concept you will repeatedly encounter in real-world engineering builds and technical interviews. ${cleanSub ? cleanSub + ' ' : ''}${cleanNotes ? cleanNotes : 'Understanding why it exists and what trade-offs it solves lets you write cleaner, bug-free solutions.'}`,
        bullets: pts.length > 0 ? pts : [
          `Master the core mechanism behind ${cleanTitle}`,
          `Know exact syntax, inputs/outputs, and edge cases in ${cleanTag}`,
          `Bookmark this CodeByTushu guide for 2-minute pre-interview revision`
        ]
      },
      {
        heading: '2. Step-by-Step Code & Execution Walkthrough',
        body: `Review the ${codeLinesCount > 0 ? codeLinesCount + '-line ' : ''}reference implementation shown on Page 1. Trace each step in order: (1) initialize inputs cleanly, (2) apply the core ${cleanTag} pattern without side-effect mutations, and (3) return a predictable result with explicit error guards.`,
        bullets: [
          `Trace execution line by line with sample valid, empty, and boundary inputs.`,
          `Separate pure business logic from I/O or UI rendering so tests stay fast.`,
          `Verify complexity (time & space) before scaling up to large payloads.`
        ]
      },
      {
        heading: '3. Production Use Cases & Common Pitfalls to Avoid',
        body: `In production ${cleanTag} codebases, developers most often hit bugs around unvalidated edge inputs, hidden state mutations, or missing cleanup handlers. Guarding these upfront turns average code into senior-grade code.`,
        bullets: [
          `Pitfall: Skipping null/undefined or empty-state checks -> Fix with early returns.`,
          `Pitfall: Tight coupling -> Fix by isolating ${cleanTitle} logic into a reusable helper.`,
          `Best Practice: Document the non-obvious WHY behind edge-case guards.`
        ]
      },
      {
        heading: '4. Interview Q&A & Hands-On Practice Task',
        body: `Whenever an interviewer asks about ${cleanTitle}, structure your answer in 3 parts: (1) 1-sentence definition, (2) concrete code example or use case, and (3) one edge case or performance trade-off.`,
        bullets: [
          `Q1: When should you use ${cleanTitle} vs an alternative approach in ${cleanTag}?`,
          `Q2: What breaks first under high concurrency, large inputs, or unexpected types?`,
          `Challenge: Re-implement the snippet from scratch without looking, then add 2 unit tests!`
        ]
      }
    ];
  }

  function loadAvatarDataUrl() {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = 128;
          c.height = 128;
          const ctx = c.getContext('2d');
          ctx.beginPath();
          ctx.arc(64, 64, 64, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(img, 0, 0, 128, 128);
          resolve(c.toDataURL('image/png'));
        } catch (_) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = './avatar.png';
    });
  }

  /**
   * Export Multi-Page Branded A4 PDF by CodeByTushu (@codebytushu)
   * Supports both Code-centric tutorials and End-to-End Researched Reel Guides (Vacancy/Career/Tech).
   */
  async function exportPdf(payload) {
    const slug = (payload.slug || 'notes').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) || 'notes';
    const filename = `codebytushu_${slug}_notes.pdf`;

    if (window.jspdf && window.jspdf.jsPDF) {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const W = 210;
      const H = 297;
      const margin = 16;
      const contentW = W - margin * 2;
      const ytUrl = String(payload.youtubeUrl || 'https://youtube.com/@codebytushu');
      const avatarUrl = await loadAvatarDataUrl();
      const tagText = String(payload.tag || 'TECH REEL').toUpperCase();

      function drawPageChrome(pageNum) {
        // Page background (Soft Ivory)
        doc.setFillColor(250, 249, 246);
        doc.rect(0, 0, W, H, 'F');

        // Top Branded Strip
        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, W, 3.5, 'F');

        // Header bar with CodeByTushu branding
        const hy = 12;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(margin, hy, 78, 12, 6, 6, 'FD');

        if (avatarUrl) {
          doc.addImage(avatarUrl, 'PNG', margin + 2.5, hy + 1.5, 9, 9);
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text('CodeByTushu  |  @codebytushu', margin + 13.5, hy + 7.5);

        // Category / Page Pill
        const rightPill = pageNum === 1 ? tagText : `CodeByTushu • Page ${pageNum}`;
        const tagW = Math.max(32, doc.getTextWidth(rightPill) + 12);
        doc.setFillColor(15, 23, 42);
        doc.roundedRect(W - margin - tagW, hy + 1, tagW, 10, 5, 5, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(9);
        doc.text(rightPill, W - margin - tagW / 2, hy + 7.2, { align: 'center' });

        // Footer with CodeByTushu Promotion & Clickable Links
        const footerY = H - 14;
        doc.setDrawColor(226, 232, 240);
        doc.line(margin, footerY - 11, W - margin, footerY - 11);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(100, 116, 139);
        doc.text('Official Guide by CodeByTushu — Share with friends & save for daily tech/job updates!', margin, footerY - 6);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(15, 23, 42);
        doc.textWithLink('Instagram: @codebytushu', margin, footerY, {
          url: 'https://instagram.com/codebytushu/'
        });

        const ytLabel = 'YouTube: @codebytushu';
        const ytW = doc.getTextWidth(ytLabel) + 10;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(239, 68, 68);
        doc.roundedRect(W - margin - ytW, footerY - 5, ytW, 8, 4, 4, 'FD');
        doc.setTextColor(239, 68, 68);
        doc.textWithLink(ytLabel, W - margin - ytW + 5, footerY, { url: ytUrl });
      }

      let pageNum = 1;
      drawPageChrome(pageNum);
      let y = 32;

      function ensureSpace(neededMm) {
        if (y + neededMm > H - 30) {
          doc.addPage();
          pageNum += 1;
          drawPageChrome(pageNum);
          y = 32;
        }
      }

      // Main Title
      doc.setFont('times', 'bold');
      doc.setFontSize(21);
      doc.setTextColor(15, 23, 42);
      const titleLines = doc.splitTextToSize(String(payload.title || 'CodeByTushu Resource Guide'), contentW);
      doc.text(titleLines, margin, y);
      y += titleLines.length * 8.2 + 2;

      // Subtitle
      if (payload.subtitle) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10.5);
        doc.setTextColor(71, 85, 105);
        const subLines = doc.splitTextToSize(String(payload.subtitle), contentW);
        doc.text(subLines, margin, y);
        y += subLines.length * 5 + 5;
      }

      // Optional Company / Deadline / Reel Metadata Strip
      if (payload.company || payload.deadline) {
        ensureSpace(14);
        doc.setFillColor(239, 246, 255);
        doc.setDrawColor(191, 219, 254);
        doc.roundedRect(margin, y, contentW, 11, 3, 3, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 64, 175);
        const metaParts = [
          payload.company ? `Company / Target: ${payload.company}` : '',
          payload.deadline ? `Deadline: ${payload.deadline}` : '',
          'Verified Format by CodeByTushu'
        ].filter(Boolean).join('   |   ');
        doc.text(metaParts.replace(/[^\x20-\x7E]/g, ''), margin + 5, y + 7);
        y += 16;
      }

      // Optional Code Snippet Card (if meaningful code exists)
      const cleanCode = String(payload.code || '').replace(/[^\x20-\x7E\n\t]/g, '').trim();
      if (cleanCode && !/^\/\/\s*Reel Mode/i.test(cleanCode)) {
        doc.setFont('courier', 'normal');
        doc.setFontSize(9.2);
        const wrappedCode = [];
        cleanCode.split('\n').forEach((line) => {
          doc.splitTextToSize(line || ' ', contentW - 14).forEach((p) => wrappedCode.push(p));
        });
        const codeBoxH = Math.max(32, 15 + wrappedCode.length * 4.6 + 5);
        ensureSpace(codeBoxH + 8);
        doc.setFillColor(15, 20, 28);
        doc.roundedRect(margin, y, contentW, codeBoxH, 4, 4, 'F');
        doc.setFillColor(24, 31, 43);
        doc.roundedRect(margin, y, contentW, 10, 4, 4, 'F');
        doc.rect(margin, y + 6, contentW, 4, 'F');
        doc.setFillColor(255, 95, 86); doc.circle(margin + 6, y + 5, 1.5, 'F');
        doc.setFillColor(255, 189, 46); doc.circle(margin + 11, y + 5, 1.5, 'F');
        doc.setFillColor(39, 201, 63); doc.circle(margin + 16, y + 5, 1.5, 'F');

        doc.setFontSize(8.5);
        doc.setTextColor(148, 163, 184);
        doc.text(`${String(payload.fileName || 'guide.js')} — @codebytushu`, W - margin - 6, y + 6.2, { align: 'right' });

        doc.setFontSize(9.2);
        doc.setTextColor(241, 245, 249);
        let codeY = y + 15.5;
        wrappedCode.forEach((line) => {
          if (codeY < y + codeBoxH - 4) {
            doc.text(line, margin + 7, codeY);
            codeY += 4.6;
          }
        });
        y += codeBoxH + 8;
      }

      // Auto-enrich with deep-researched structured sections whenever none were supplied
      const rawSections = (Array.isArray(payload.pdfSections) && payload.pdfSections.length > 0)
        ? payload.pdfSections
        : buildDeepTopicPdfSections({
            title: payload.title,
            subtitle: payload.subtitle,
            tag: payload.tag,
            code: payload.code,
            keyPoints: payload.keyPoints,
            notes: payload.notes
          });
      const sections = rawSections;
      sections.forEach((sec) => {
        const heading = String(sec.heading || '').replace(/[^\x20-\x7E]/g, '');
        const body = String(sec.body || '').replace(/[^\x20-\x7E\n]/g, '').trim();
        const bullets = Array.isArray(sec.bullets) ? sec.bullets : [];

        ensureSpace(22);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(2, 132, 199);
        doc.text(heading.toUpperCase(), margin, y);
        y += 5.5;

        if (body) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9.8);
          const bLines = doc.splitTextToSize(body, contentW - 12);
          const boxH = bLines.length * 4.7 + 8;
          ensureSpace(boxH + 4);
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.roundedRect(margin, y, contentW, boxH, 3, 3, 'FD');
          doc.setTextColor(51, 65, 85);
          doc.text(bLines, margin + 6, y + 6);
          y += boxH + 4;
        }

        bullets.forEach((b) => {
          const cleanB = String(b).replace(/[^\x20-\x7E]/g, '');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.6);
          const bLines = doc.splitTextToSize(`*  ${cleanB}`, contentW - 10);
          const cH = Math.max(9.5, bLines.length * 4.6 + 4.5);
          ensureSpace(cH + 3);
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.roundedRect(margin, y, contentW, cH, 3, 3, 'FD');
          doc.setTextColor(15, 23, 42);
          doc.text(bLines, margin + 5, y + 5.8);
          y += cH + 3;
        });
        y += 4;
      });

      // Key Takeaways (if no structured sections or extra takeaways provided)
      const points = Array.isArray(payload.keyPoints) ? payload.keyPoints : [];
      if (points.length > 0 && sections.length === 0) {
        ensureSpace(20);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(2, 132, 199);
        doc.text('KEY TAKEAWAYS BY CODEBYTUSHU', margin, y);
        y += 5;

        points.forEach((pt) => {
          const cleanPt = String(pt).replace(/[^\x20-\x7E]/g, '');
          const ptLines = doc.splitTextToSize(`*  ${cleanPt}`, contentW - 10);
          const cardH = Math.max(10, ptLines.length * 4.8 + 5);
          ensureSpace(cardH + 4);
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.roundedRect(margin, y, contentW, cardH, 3, 3, 'FD');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(10);
          doc.setTextColor(15, 23, 42);
          doc.text(ptLines, margin + 5, y + 6.2);
          y += cardH + 3.5;
        });
        y += 4;
      }

      // Detailed Notes
      if (payload.notes) {
        const cleanNotes = String(payload.notes).replace(/[^\x20-\x7E\n]/g, '');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.8);
        const noteLines = doc.splitTextToSize(cleanNotes, contentW - 12);
        const notesH = Math.max(16, noteLines.length * 4.7 + 8);
        ensureSpace(notesH + 12);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(2, 132, 199);
        doc.text('COMPLETE SUMMARY & CODEBYTUSHU NOTES', margin, y);
        y += 5;

        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(margin, y, contentW, notesH, 3, 3, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.8);
        doc.setTextColor(51, 65, 85);
        doc.text(noteLines, margin + 6, y + 6.2);
        y += notesH + 6;
      }

      // CodeByTushu Community Promotion Callout Box at the end
      ensureSpace(24);
      doc.setFillColor(15, 23, 42);
      doc.roundedRect(margin, y, contentW, 20, 4, 4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(56, 189, 248);
      doc.text('BROUGHT TO YOU BY CODEBYTUSHU (@codebytushu)', margin + 6, y + 7.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(241, 245, 249);
      doc.text('Follow @codebytushu on Instagram & YouTube for daily Job Alerts, Coding Reels & Free PDF Kits!', margin + 6, y + 14);

      const pdfBlob = doc.output('blob');
      if (payload.autoDownload !== false) {
        doc.save(filename);
      }

      // Save copy to workspace output/ & ready-to-post/ folder if local server is online
      const online = await checkServerHealth();
      if (online) {
        try {
          await fetch(`${API_BASE}/api/save-asset`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/pdf',
              'X-Filename': filename,
              'X-Ready-Slug': slug
            },
            body: pdfBlob
          });
        } catch (_) {}
      }

      return { filename, blob: pdfBlob, pdfSections: sections };
    }

    // Fallback to backend pure-Node PDF generator
    const online = await checkServerHealth();
    if (!online) {
      throw new Error('PDF library failed to load and local server is offline.');
    }

    const richPayload = {
      ...payload,
      pdfSections: (Array.isArray(payload.pdfSections) && payload.pdfSections.length > 0)
        ? payload.pdfSections
        : buildDeepTopicPdfSections({
            title: payload.title,
            subtitle: payload.subtitle,
            tag: payload.tag,
            code: payload.code,
            keyPoints: payload.keyPoints,
            notes: payload.notes
          })
    };

    const res = await fetch(`${API_BASE}/api/export-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(richPayload)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'PDF export failed');
    }

    const blob = await res.blob();
    if (payload.autoDownload !== false) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    return { filename, blob, pdfSections: richPayload.pdfSections };
  }

  /**
   * Idea -> Topic Research -> Creative Ideas -> Reel Script & Storyboard -> Branded PDF Plan
   */
  async function researchReelIdea(payload = {}) {
    await checkServerHealth();
    if (serverOnline) {
      const res = await fetch(`${API_BASE}/api/reel-research`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reel research failed');
      return data.plan;
    }

    // Offline static fallback
    const idea = String(payload.idea || payload.topic || '').trim();
    const category = String(payload.category || 'CAREER / JOBS').toUpperCase();
    const cta = await generateDynamicCta({
      topic: idea,
      title: idea,
      category,
      script: payload.extraContext || '',
      resourceLink: payload.resourceLink || '',
      resourceInfo: payload.resourceInfo || '',
      apiKey: payload.apiKey || ''
    });
    return {
      badge: category,
      title: idea,
      subtitle: 'Complete guide, insights & resources by @codebytushu',
      researchPoints: [`Topic: ${idea}`, 'Verify official portal/links before attaching Drive PDF'],
      creativeAngles: ['Hook with urgency/problem', 'Share actionable 3-step breakdown', 'End with @codebytushu CTA'],
      spokenScript: `[HOOK] ${idea}\n[VALUE] ${payload.extraContext || 'Complete breakdown inside.'}\n[PROMO] Follow @codebytushu!\n[CTA] ${cta.ctaText}`,
      scenes: [
        { id: 'hook', label: 'HOOK', durationSec: 3.4, headline: idea, subline: 'By @codebytushu', highlightPill: category },
        { id: 'details', label: 'KEY DETAILS', durationSec: 5.5, headline: 'Important Details', items: [idea, payload.deadline ? `Deadline: ${payload.deadline}` : 'Check complete checklist in PDF'] },
        { id: 'tips', label: 'PRO TIPS', durationSec: 4.5, headline: 'CodeByTushu Insights', items: ['Prepare ATS Resume', 'Verify Official Links', 'Follow @codebytushu'] }
      ],
      pdfSections: [{ heading: '1. Overview', body: payload.extraContext || idea, bullets: ['Curated by CodeByTushu (@codebytushu)'] }],
      notes: payload.extraContext || idea,
      cta,
      source: 'static-fallback'
    };
  }

  /**
   * Generate ready-to-paste Instagram Caption + SuperProfile AutoDM Message + Comment Replies
   * Enforces missing-resource safety: never fabricates links or makes false promises when link is missing.
   */
  function buildSuperProfilePack({
    title,
    subtitle,
    tag,
    keyword = 'NOTES',
    ctaText = '',
    ctaEnabled = true,
    driveLink = '',
    resourceInfo = '',
    promisedResource = '',
    youtubeUrl = 'https://youtube.com/@codebytushu'
  }) {
    const cleanKey = normalizeKeyword(keyword) || 'NOTES';
    const cleanTag = (tag || 'JAVASCRIPT').toLowerCase().replace(/[^a-z0-9]/g, '');
    const resourceConfigured = isValidResourceConfigured({ resourceLink: driveLink, resourceInfo });
    const cleanLink = isValidResourceUrl(driveLink) ? driveLink.trim() : '';

    let ctaLine;
    if (!ctaEnabled) {
      ctaLine = '📌 Save this post & follow @codebytushu for daily coding updates!';
    } else if (!resourceConfigured) {
      ctaLine = `⚠️ [PENDING RESOURCE LINK — Add valid Resource Link before publishing "${cleanKey}" CTA]\n📌 Save this post & follow @codebytushu!`;
    } else if (ctaText) {
      ctaLine = `💬 ${ctaText}`;
    } else {
      ctaLine = `💬 Comment "${cleanKey}" below and I'll automatically send ${promisedResource || 'the resource'} straight to your DM! 📩✨`;
    }

    const igCaption = `🚀 ${title}\n${subtitle}\n\n${ctaLine}\n\nSave this post 📌 & follow @codebytushu for daily Web Dev, Jobs & DSA updates!\n.\n.\n#${cleanTag} #webdevelopment #codingtips #codebytushu #frontenddeveloper #programming #learntocode`;

    const resourceBlock = resourceConfigured
      ? `${cleanLink ? `📄 Open Resource Link:\n${cleanLink}` : ''}${resourceInfo ? `\n\n📌 Resource Details:\n${resourceInfo}` : ''}`.trim()
      : `⚠️ [RESOURCE LINK PENDING — Koi fake link generate nahi kiya gaya hai. Admin Panel me valid Resource Link add karein.]`;

    const autoDmMessage = `Hey! 👋 Thanks for commenting "${cleanKey}" on @codebytushu!\n\nHere is your resource for "${title}":\n${resourceBlock}\n\n🎥 Watch full tutorials & guides on YouTube:\n${youtubeUrl}\n\nKeep growing & stay consistent! 🚀`;

    const publicReply = resourceConfigured
      ? `Sent! 📩 Check your DM — "${cleanKey}" ka mapped resource bhej diya hai! 🚀`
      : `⚠️ "${cleanKey}" ka resource link configure karna pending hai.`;

    return { igCaption, autoDmMessage, publicReply, resourceConfigured };
  }

  async function fetchCtaMappings() {
    await checkServerHealth();
    if (serverOnline) {
      const res = await fetch(`${API_BASE}/api/cta-mappings`);
      if (res.ok) return await res.json();
    }
    try {
      const local = JSON.parse(localStorage.getItem('cbt_cta_mappings_cache') || '[]');
      return { ok: true, mappings: local, pendingCount: local.filter((m) => !m.resourceConfigured).length, triggerLogs: [] };
    } catch (_) {
      return { ok: true, mappings: [], pendingCount: 0, triggerLogs: [] };
    }
  }

  async function saveCtaMapping(payload) {
    await checkServerHealth();
    if (serverOnline) {
      const res = await fetch(`${API_BASE}/api/cta-mappings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save mapping');
      return data;
    }
    const local = JSON.parse(localStorage.getItem('cbt_cta_mappings_cache') || '[]');
    const configured = isValidResourceConfigured(payload);
    const rec = { ...payload, resourceConfigured: configured, status: payload.ctaEnabled === false ? 'disabled' : configured ? 'active' : 'pending_resource', updatedAt: new Date().toISOString() };
    const idx = local.findIndex((m) => m.id === rec.id);
    if (idx >= 0) local[idx] = rec; else local.unshift(rec);
    localStorage.setItem('cbt_cta_mappings_cache', JSON.stringify(local));
    return { ok: true, mapping: rec, notification: !configured ? 'Resource link configure karna pending hai.' : null };
  }

  async function testCommentAutomation({ commentText, videoId = '' }) {
    await checkServerHealth();
    if (serverOnline) {
      const res = await fetch(`${API_BASE}/api/automation/test-comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentText, videoId, recordHit: true })
      });
      return await res.json();
    }
    return { ok: false, matched: false, delivered: false, reason: 'server_offline', notification: 'Run npm start to test live backend automation triggers.' };
  }

  async function saveReadyPostBundle(payload) {
    await checkServerHealth();
    if (!serverOnline) return null;
    try {
      const res = await fetch(`${API_BASE}/api/save-ready-post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  return {
    checkServerHealth,
    isServerOnline,
    getApiBase,
    loadAllTopics,
    generateForTopic,
    generateTopicCta,
    generateDynamicCta,
    researchReelIdea,
    isValidResourceUrl,
    isValidResourceConfigured,
    normalizeKeyword,
    SAFE_BRANDING_CTA,
    exportPdf,
    buildDeepTopicPdfSections,
    buildSuperProfilePack,
    fetchCtaMappings,
    saveCtaMapping,
    testCommentAutomation,
    saveReadyPostBundle
  };
})();
