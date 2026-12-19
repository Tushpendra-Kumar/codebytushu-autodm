/**
 * CodeByTushu Unlimited Theme Engine
 * Includes curated starter themes + unlimited custom theme creator,
 * harmonious randomizer, and persistent storage in localStorage.
 */

window.CodeByTushuThemes = (function () {
  const STORAGE_KEY = 'cbt_unlimited_themes_v1';

  const STARTER_THEMES = [
    {
      id: 'mindly-ivory', name: 'Mindly Ivory', sub: 'Luxury Light',
      canvasBg: '#faf9f6', cardBg: '#ffffff', cardBorder: 'rgba(0, 0, 0, 0.08)',
      shadow: '0 20px 45px -12px rgba(0, 0, 0, 0.08), 0 0 1px rgba(0, 0, 0, 0.12)',
      titleColor: '#121417', subtitleColor: '#64748b', textColor: '#334155',
      codeBg: '#0f141c', codeText: '#f1f5f9', accentPill: '#121417', accentPillText: '#ffffff', tagColor: '#0284c7'
    },
    {
      id: 'warm-cashmere', name: 'Warm Cashmere', sub: 'Warm Beige',
      canvasBg: '#f5f2eb', cardBg: '#ffffff', cardBorder: 'rgba(120, 113, 108, 0.15)',
      shadow: '0 20px 45px -12px rgba(120, 113, 108, 0.12)',
      titleColor: '#1c1917', subtitleColor: '#78716c', textColor: '#292524',
      codeBg: '#1c1917', codeText: '#fafaf9', accentPill: '#ea580c', accentPillText: '#ffffff', tagColor: '#ea580c'
    },
    {
      id: 'nordic-slate', name: 'Nordic Slate', sub: 'Glacier Grey',
      canvasBg: '#eef2f6', cardBg: '#ffffff', cardBorder: 'rgba(100, 116, 139, 0.12)',
      shadow: '0 20px 40px -10px rgba(100, 116, 139, 0.15)',
      titleColor: '#0f172a', subtitleColor: '#475569', textColor: '#1e293b',
      codeBg: '#0f172a', codeText: '#f8fafc', accentPill: '#0284c7', accentPillText: '#ffffff', tagColor: '#0284c7'
    },
    {
      id: 'sunset-rose', name: 'Sunset Rose', sub: 'Blush Cream',
      canvasBg: '#fdf2f4', cardBg: '#ffffff', cardBorder: 'rgba(244, 63, 94, 0.12)',
      shadow: '0 20px 45px -12px rgba(244, 63, 94, 0.1)',
      titleColor: '#881337', subtitleColor: '#9f1239', textColor: '#4c0519',
      codeBg: '#1c0f16', codeText: '#ffe4e6', accentPill: '#e11d48', accentPillText: '#ffffff', tagColor: '#e11d48'
    },
    {
      id: 'matcha-sage', name: 'Matcha Sage', sub: 'Fresh Mint',
      canvasBg: '#f2f7f4', cardBg: '#ffffff', cardBorder: 'rgba(16, 185, 129, 0.15)',
      shadow: '0 20px 45px -12px rgba(16, 185, 129, 0.1)',
      titleColor: '#064e3b', subtitleColor: '#047857', textColor: '#065f46',
      codeBg: '#071c15', codeText: '#ecfdf5', accentPill: '#059669', accentPillText: '#ffffff', tagColor: '#059669'
    },
    {
      id: 'lavender-mist', name: 'Lavender Mist', sub: 'Soft Violet',
      canvasBg: '#f5f3ff', cardBg: '#ffffff', cardBorder: 'rgba(124, 58, 237, 0.12)',
      shadow: '0 20px 45px -12px rgba(124, 58, 237, 0.1)',
      titleColor: '#2e1065', subtitleColor: '#6d28d9', textColor: '#4c1d95',
      codeBg: '#170d2e', codeText: '#f5f3ff', accentPill: '#7c3aed', accentPillText: '#ffffff', tagColor: '#7c3aed'
    },
    {
      id: 'obsidian-noir', name: 'Obsidian Noir', sub: 'Dark Luxury',
      canvasBg: '#0b0f17', cardBg: '#131924', cardBorder: 'rgba(255, 255, 255, 0.08)',
      shadow: '0 20px 45px -12px rgba(0, 0, 0, 0.6), 0 0 1px rgba(255, 255, 255, 0.1)',
      titleColor: '#ffffff', subtitleColor: '#94a3b8', textColor: '#e2e8f0',
      codeBg: '#060a12', codeText: '#f8fafc', accentPill: '#38bdf8', accentPillText: '#0f172a', tagColor: '#38bdf8'
    },
    {
      id: 'linear-graphite', name: 'Linear Dark', sub: 'Minimal Dark',
      canvasBg: '#121215', cardBg: '#18181b', cardBorder: 'rgba(255, 255, 255, 0.1)',
      shadow: '0 20px 45px -12px rgba(0,0,0,0.7)',
      titleColor: '#ffffff', subtitleColor: '#a1a1aa', textColor: '#e4e4e7',
      codeBg: '#09090b', codeText: '#f4f4f5', accentPill: '#ffffff', accentPillText: '#09090b', tagColor: '#a1a1aa'
    }
  ];

  function getCustomThemes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomThemes(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function getAllThemes() {
    return [...STARTER_THEMES, ...getCustomThemes()];
  }

  function isLightColor(hex) {
    const clean = (hex || '#ffffff').replace('#', '');
    const r = parseInt(clean.substr(0, 2), 16) || 255;
    const g = parseInt(clean.substr(2, 2), 16) || 255;
    const b = parseInt(clean.substr(4, 2), 16) || 255;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.55;
  }

  function buildThemeObject({ id, name, sub, canvasBg, cardBg, titleColor, accentColor, codeBg }) {
    const lightCanvas = isLightColor(canvasBg);
    const lightAccent = isLightColor(accentColor);
    return {
      id: id || `custom_${Date.now()}`,
      name: name || 'Custom Theme',
      sub: sub || 'Custom Palette',
      custom: true,
      canvasBg,
      cardBg,
      cardBorder: lightCanvas ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.1)',
      shadow: lightCanvas
        ? '0 20px 45px -12px rgba(0, 0, 0, 0.08), 0 0 1px rgba(0, 0, 0, 0.12)'
        : '0 20px 45px -12px rgba(0, 0, 0, 0.55), 0 0 1px rgba(255, 255, 255, 0.12)',
      titleColor,
      subtitleColor: lightCanvas ? '#64748b' : '#94a3b8',
      textColor: lightCanvas ? '#334155' : '#e2e8f0',
      codeBg,
      codeText: isLightColor(codeBg) ? '#0f172a' : '#f1f5f9',
      accentPill: accentColor,
      accentPillText: lightAccent ? '#0f172a' : '#ffffff',
      tagColor: accentColor
    };
  }

  function addCustomTheme(config) {
    const custom = getCustomThemes();
    const theme = buildThemeObject(config);
    custom.push(theme);
    saveCustomThemes(custom);
    return theme;
  }

  function deleteCustomTheme(id) {
    const custom = getCustomThemes().filter((t) => t.id !== id);
    saveCustomThemes(custom);
  }

  function generateRandomHarmony(isDark = false) {
    const hue = Math.floor(Math.random() * 360);
    const hslToHex = (h, s, l) => {
      s /= 100;
      l /= 100;
      const a = s * Math.min(l, 1 - l);
      const f = (n) => {
        const k = (n + h / 30) % 12;
        const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(255 * color).toString(16).padStart(2, '0');
      };
      return `#${f(0)}${f(8)}${f(4)}`;
    };

    if (isDark) {
      return {
        name: `Cosmic ${hue}° Dark`,
        canvasBg: hslToHex(hue, 30, 7),
        cardBg: hslToHex(hue, 26, 12),
        titleColor: '#ffffff',
        accentColor: hslToHex((hue + 35) % 360, 85, 62),
        codeBg: hslToHex(hue, 35, 4)
      };
    }

    return {
      name: `Pastel ${hue}° Studio`,
      canvasBg: hslToHex(hue, 45, 96),
      cardBg: '#ffffff',
      titleColor: hslToHex(hue, 40, 12),
      accentColor: hslToHex((hue + 20) % 360, 75, 45),
      codeBg: hslToHex(hue, 32, 10)
    };
  }

  return {
    getAllThemes,
    buildThemeObject,
    addCustomTheme,
    deleteCustomTheme,
    generateRandomHarmony
  };
})();
