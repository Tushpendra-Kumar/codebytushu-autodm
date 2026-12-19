/**
 * CodeByTushu Idea-to-Reel Research, Creative Ideation & Storyboard Engine
 *
 * Pipeline stages supported:
 *  1. Topic Research (context, key facts, verification checklist)
 *  2. Creative Ideas & Viral Hooks (original value-add angles)
 *  3. Original Reel Script & 9:16 Visual Storyboard Scenes (Video/Reel first)
 *  4. End-to-End Branded CodeByTushu PDF Sections
 *  5. Dynamic CTA + Google Drive / Comment Automation Integration
 */

const fs = require('fs');
const path = require('path');
const ctaAutomation = require('./cta-automation');

const CONFIG_PATH = path.join(__dirname, 'config.json');

function resolveGeminiKey(explicitKey) {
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

function detectReelDomain(text = '', category = '') {
  const s = `${text} ${category}`.toLowerCase();
  if (/vacancy|vacancies|hiring|apply|job|internship|career|opening|fresher|walk-in|recruitment/.test(s)) return 'hiring';
  if (/hr\s*email|recruiter|cold\s*email|referral|resume|cv|ats|portfolio/.test(s)) return 'career_kit';
  if (/leetcode|dsa|algorithm|array|tree|graph|dp|coding\s*question/.test(s)) return 'dsa';
  if (/ai|chatgpt|gemini|llm|agent|tool|productivity|automation/.test(s)) return 'ai_tools';
  return 'tech_guide';
}

function buildOfflineReelPlan(payload = {}) {
  const idea = String(payload.idea || payload.topic || '').trim();
  const company = String(payload.company || '').trim();
  const deadline = String(payload.deadline || '').trim();
  const category = String(payload.category || ctaAutomation.inferCategoryFromText(idea)).toUpperCase();
  const extraContext = String(payload.extraContext || '').trim();
  const domain = detectReelDomain(`${idea} ${company} ${extraContext}`, category);

  const subject = company ? `${company} — ${idea}` : idea;
  const shortSubject = subject.length > 54 ? `${subject.slice(0, 51)}...` : subject;

  let badge = category || 'TECH REEL';
  let hookTitle = shortSubject;
  let hookSubtitle = 'Complete breakdown + insider tips by @codebytushu';
  let creativeAngles = [];
  let researchPoints = [];
  let detailCards = [];
  let tipCards = [];
  let spokenScript = '';
  let pdfSections = [];

  if (domain === 'hiring') {
    badge = '🚨 HIRING ALERT';
    hookTitle = company
      ? `${company} Hiring Alert${deadline ? ` (Last Date: ${deadline})` : ''}`
      : `${shortSubject}`;
    hookSubtitle = deadline
      ? `Apply before ${deadline} — Eligibility, Roles & Direct Apply Process`
      : 'Verified Roles, Eligibility, Apply Process & Preparation Tips';

    researchPoints = [
      `Target Opportunity: ${subject}`,
      deadline ? `Application Window / Deadline: ${deadline} (verify exact cutoff on official careers portal)` : 'Check official careers page for closing date & batch eligibility',
      'Key viewer questions: Role responsibilities, CTC/stipend range, skills required, referral/HR outreach',
      'Always verify official domain links before adding them to the downloadable PDF'
    ];

    creativeAngles = [
      `Urgency Hook: "Agar aap ${company || 'top tech company'} mein apply karna chahte hain, toh ${deadline || 'deadline'} se pehle yeh 3 cheezein ready rakho!"`,
      'Mistake Angle: Show why 80% applicants get auto-rejected by ATS and how to fix resume keywords in 2 minutes.',
      'Actionable Value-Add: Include cold-email / referral DM template inside the PDF alongside apply details.'
    ];

    detailCards = [
      company ? `Company / Drive: ${company}` : `Opportunity: ${shortSubject}`,
      deadline ? `Apply Deadline: ${deadline}` : 'Apply Early: Rolling shortlisting active',
      'Required Prep: Updated 1-page ATS Resume + GitHub / Live Projects',
      extraContext ? extraContext.slice(0, 85) : 'Check PDF for official steps, role checklist & outreach template'
    ];

    tipCards = [
      'Match 5-6 exact job description skills in your Resume summary',
      'Send a crisp 4-line cold email / LinkedIn note after applying',
      'Prepare 2 core project deep-dives & basic DSA/problem solving'
    ];

    spokenScript = `[0-5s HOOK]\n"${company || 'Is company'} mein latest hiring open hai${deadline ? ` aur last date ${deadline} hai` : ''}! Par sirf link par click karne se shortlisting nahi hoti — yeh complete process dhyan se samjho."\n\n[5-22s VALUE & RESEARCH]\n"Apply karne se pehle 3 cheezein check karo: pehla, exact role eligibility aur required tech stack; doosra, apne resume mein matching keywords update karo; teesra, portal par apply karne ke baad recruiter ko crisp follow-up message zaroor bhejo."\n\n[22-32s CODEBYTUSHU BRANDING + CTA]\n"Aisi hi genuine tech & career updates ke liye @codebytushu ko follow karo — aur agar aapko iski complete PDF details, apply steps aur outreach template chahiye toh neeche comment karo!"`;

    pdfSections = [
      {
        heading: '1. Opportunity Overview & Key Highlights',
        bullets: [
          `Topic / Drive: ${subject}`,
          deadline ? `Important Deadline: ${deadline}` : 'Deadline: Verify exact closing timestamp on official portal before submitting',
          'Curated & Verified Framework by CodeByTushu (@codebytushu)'
        ],
        body: extraContext || `Yeh complete CodeByTushu guide aapko ${subject} ke baare mein end-to-end clarity deti hai — eligibility check karne se lekar application submit karne aur recruiter follow-up tak.`
      },
      {
        heading: '2. Complete Application & Preparation Steps',
        bullets: [
          'Step 1: Official career portal / verified notification par job ID aur location verify karein.',
          'Step 2: Apne 1-page ATS-friendly resume ko role ke top 5 skills ke hisaab se tailor karein.',
          'Step 3: 2 strongest live projects ke GitHub/demo links top par highlight karein.',
          'Step 4: Portal submit karne ke baad referral ya HR cold email bhejein.'
        ]
      },
      {
        heading: '3. CodeByTushu Insider Pro Tips (Selection Boosters)',
        bullets: tipCards,
        body: 'Recruiter Outreach Template (Copy & Customize):\nSubject: Application for [Role Name] — [Your Name] | [Key Skills]\nHi [Name], I recently applied for [Role] (Job ID: [ID]). I have hands-on experience in [Skill 1, Skill 2] and built [Project]. Would appreciate a quick look at my resume attached below.'
      }
    ];
  } else if (domain === 'career_kit') {
    badge = '💼 CAREER KIT';
    hookTitle = shortSubject;
    hookSubtitle = 'Verified outreach strategy, templates & apply kit by @codebytushu';
    researchPoints = [
      `Core Focus: ${subject}`,
      'Viewers want actionable templates, formatting rules, and direct outreach workflow',
      'Highlight common mistakes that reduce recruiter response rate'
    ];
    creativeAngles = [
      'Before vs After Hook: Show a weak generic email/resume vs a high-converting 4-line recruiter pitch.',
      'Time-Saver Angle: "5 ghante apply karne se better hai yeh structured 15-minute outreach system."',
      'Bonus Value-Add: Include follow-up cadence (Day 1, Day 4, Day 7) in the PDF.'
    ];
    detailCards = [
      `Focus: ${shortSubject}`,
      'High-converting subject line & 4-line pitch formula included',
      'ATS-safe formatting & measurable project bullet structure',
      extraContext ? extraContext.slice(0, 85) : 'Complete templates & checklist packed inside the PDF'
    ];
    tipCards = [
      'Keep cold emails under 100 words with 1 clear portfolio link',
      'Use action verb + metric format in every resume bullet',
      'Follow up politely after 4 business days if no reply'
    ];
    spokenScript = `[0-5s HOOK]\n"Agar aap daily 50 jagah apply kar rahe ho par ek bhi interview call nahi aa raha, toh problem aapki skills nahi — aapka outreach system hai!"\n\n[5-22s VALUE & RESEARCH]\n"Recruiters 6 seconds mein scan karte hain. Aapko chahiye crisp 4-line email pitch, measurable project bullets, aur sahi follow-up timing."\n\n[22-32s CODEBYTUSHU BRANDING + CTA]\n"Daily career hacks ke liye @codebytushu ko follow karo — complete templates aur checklist PDF chahiye toh comment mein keyword likho!"`;
    pdfSections = [
      {
        heading: '1. Complete Strategy Overview',
        body: extraContext || `CodeByTushu ki taraf se ${subject} par end-to-end actionable guide taaki aapka profile recruiters ke inbox aur ATS dono mein standout kare.`,
        bullets: researchPoints
      },
      {
        heading: '2. Ready-to-Use Templates & Framework',
        bullets: detailCards
      },
      {
        heading: '3. CodeByTushu Pro Tips & Action Checklist',
        bullets: tipCards
      }
    ];
  } else {
    badge = `⚡ ${category}`;
    hookTitle = shortSubject;
    hookSubtitle = 'Deep-dive breakdown, real examples & pro tips by @codebytushu';
    researchPoints = [
      `Core Concept: ${subject}`,
      'Break down "Why it matters", "How it works internally", and "Real-world use case"',
      'Include interview edge cases and common pitfalls in the PDF'
    ];
    creativeAngles = [
      'Myth-Buster Hook: "90% developers is concept ko interview mein galat explain karte hain!"',
      'Real-World Example Angle: Connect the concept directly to production bugs or performance.',
      'Revision Sheet Angle: Give a 1-page cheat sheet summary inside the branded PDF.'
    ];
    detailCards = [
      `Concept: ${shortSubject}`,
      'How it works under the hood with step-by-step mental model',
      'Real production use-case & common mistakes to avoid',
      extraContext ? extraContext.slice(0, 85) : 'Full code examples + interview Q&A inside the PDF'
    ];
    tipCards = [
      'Understand the core mental model instead of memorizing syntax',
      'Practice 2-3 edge cases commonly asked in technical rounds',
      'Save the CodeByTushu PDF for 5-minute interview revision'
    ];
    spokenScript = `[0-5s HOOK]\n"${shortSubject} — yeh topic interviews aur real projects dono mein baar-baar pucha jaata hai, par zyada log iska core logic miss kar dete hain!"\n\n[5-22s VALUE & RESEARCH]\n"Isko 3 simple steps mein samjho: pehle internal working, phir ek practical real-world example, aur last mein sabse common mistake jo aapko avoid karni hai."\n\n[22-32s CODEBYTUSHU BRANDING + CTA]\n"Aise crisp tech reels ke liye @codebytushu ko follow karo — aur agar complete PDF notes + examples chahiye toh comment section mein keyword likho!"`;
    pdfSections = [
      {
        heading: '1. End-to-End Concept Breakdown',
        body: extraContext || `${subject} par CodeByTushu ki complete guide — basics se lekar internal working aur production best practices tak.`,
        bullets: researchPoints
      },
      {
        heading: '2. Key Takeaways & Implementation Highlights',
        bullets: detailCards
      },
      {
        heading: '3. Interview Prep & CodeByTushu Pro Tips',
        bullets: tipCards
      }
    ];
  }

  return {
    domain,
    badge,
    title: hookTitle,
    subtitle: hookSubtitle,
    researchPoints,
    creativeAngles,
    spokenScript,
    scenes: [
      {
        id: 'hook',
        label: 'HOOK',
        durationSec: 3.4,
        headline: hookTitle,
        subline: hookSubtitle,
        highlightPill: badge
      },
      {
        id: 'details',
        label: 'KEY DETAILS & RESEARCH',
        durationSec: 5.5,
        headline: domain === 'hiring' ? 'Important Details & Eligibility' : 'Key Breakdown & Insights',
        items: detailCards
      },
      {
        id: 'tips',
        label: 'CODEBYTUSHU INSIGHTS',
        durationSec: 4.5,
        headline: 'Action Plan & Pro Tips',
        items: tipCards
      }
    ],
    pdfSections,
    notes: `${subject} — End-to-end researched guide by CodeByTushu (@codebytushu). ${researchPoints.join(' ')}`
  };
}

async function researchAndPlanReel(payload = {}) {
  const idea = String(payload.idea || payload.topic || '').trim();
  if (!idea) {
    throw new Error('Please enter a Reel idea or topic first.');
  }

  const company = String(payload.company || '').trim();
  const deadline = String(payload.deadline || '').trim();
  const category = String(payload.category || ctaAutomation.inferCategoryFromText(idea)).toUpperCase();
  const extraContext = String(payload.extraContext || '').trim();
  const reelUrl = String(payload.reelUrl || '').trim();
  const apiKey = resolveGeminiKey(payload.apiKey);

  let plan = null;

  if (apiKey && typeof fetch === 'function') {
    const prompt = `You are the Creative Director, Researcher, and Scriptwriter for @codebytushu (an Indian tech, coding & career Instagram Reels creator).
User Idea / Context: "${idea}"
Category: "${category}"
Target Company / Entity: "${company || 'N/A'}"
Deadline / Date (if any): "${deadline || 'N/A'}"
Reference Reel Link: "${reelUrl || 'N/A'}"
Additional Details: "${extraContext || 'N/A'}"

TASK:
1. Research the topic thoroughly and add original creative thoughts, insider insights, and practical value-adds so the Reel feels authentic, high-retention, and genuinely helpful.
2. NEVER invent fake email IDs, fake company URLs, or fabricated deadlines. If exact official links/dates weren't provided by the user, state clearly to verify on the official portal.
3. Include natural @codebytushu branding & promotion in both the Reel script and the PDF sections.
4. Return ONLY valid JSON with these exact keys:
{
  "badge": "SHORT_2_TO_3_WORD_REEL_BADGE",
  "title": "Scroll-stopping Reel title under 62 chars",
  "subtitle": "Crisp 1-line hook subtitle under 90 chars",
  "researchPoints": ["3 to 4 researched facts / verification points"],
  "creativeAngles": ["3 original creative hook/angle ideas added by AI"],
  "spokenScript": "Full 30-45s Hinglish spoken Reel script with [HOOK], [VALUE], [CODEBYTUSHU PROMO], [CTA] markers",
  "detailCards": ["3 to 4 short mobile-readable key detail points for Scene 2"],
  "tipCards": ["3 short actionable pro tips / creative insights for Scene 3"],
  "pdfSections": [
    {
      "heading": "Section heading",
      "body": "Detailed end-to-end explanation paragraph",
      "bullets": ["3 to 4 detailed actionable bullets"]
    }
  ],
  "notes": "Summary paragraph for quick PDF notes"
}`;

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      });
      const data = await res.json();
      if (!data.error) {
        const parsed = JSON.parse(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
        if (parsed.title && Array.isArray(parsed.detailCards)) {
          plan = {
            domain: detectReelDomain(`${idea} ${company} ${extraContext}`, category),
            badge: String(parsed.badge || category).toUpperCase(),
            title: String(parsed.title).trim(),
            subtitle: String(parsed.subtitle || '').trim(),
            researchPoints: Array.isArray(parsed.researchPoints) ? parsed.researchPoints : [],
            creativeAngles: Array.isArray(parsed.creativeAngles) ? parsed.creativeAngles : [],
            spokenScript: String(parsed.spokenScript || '').trim(),
            scenes: [
              {
                id: 'hook',
                label: 'HOOK',
                durationSec: 3.4,
                headline: String(parsed.title).trim(),
                subline: String(parsed.subtitle || '').trim(),
                highlightPill: String(parsed.badge || category).toUpperCase()
              },
              {
                id: 'details',
                label: 'KEY DETAILS & RESEARCH',
                durationSec: 5.5,
                headline: 'Key Details & Breakdown',
                items: (parsed.detailCards || []).slice(0, 4)
              },
              {
                id: 'tips',
                label: 'CODEBYTUSHU INSIGHTS',
                durationSec: 4.5,
                headline: 'Pro Tips & Next Steps',
                items: (parsed.tipCards || []).slice(0, 3)
              }
            ],
            pdfSections: Array.isArray(parsed.pdfSections) ? parsed.pdfSections : [],
            notes: String(parsed.notes || '').trim(),
            source: 'gemini'
          };
        }
      }
    } catch (_) {}
  }

  if (!plan) {
    plan = { ...buildOfflineReelPlan(payload), source: 'research-engine' };
  }

  // Generate Dynamic CTA with full context + missing-resource safety
  const cta = await ctaAutomation.analyzeAndGenerateCta({
    topic: idea,
    title: plan.title,
    subtitle: plan.subtitle,
    category,
    script: plan.spokenScript,
    transcript: `${plan.researchPoints.join(' ')} ${plan.notes}`,
    discussedTopics: [
      ...(plan.scenes[1]?.items || []),
      ...(plan.scenes[2]?.items || [])
    ],
    reelUrl,
    resourceLink: payload.resourceLink || '',
    resourceInfo: payload.resourceInfo || '',
    resourceTitle: payload.resourceTitle || `${plan.title} — Complete CodeByTushu PDF Guide`,
    apiKey
  });

  return {
    ...plan,
    category,
    company,
    deadline,
    reelUrl,
    cta
  };
}

module.exports = {
  buildOfflineReelPlan,
  researchAndPlanReel
};
