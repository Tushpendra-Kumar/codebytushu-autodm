/**
 * CodeByTushu 1080x1350 Animated Video Rendering Engine
 * Renders the Mindly Luxury post frame-by-frame at 30 FPS on an HTML5 <canvas>,
 * animates Title, Code typing (character-by-character with cursor), Key Takeaways,
 * and End CTA Banner, then exports MP4 (via local FFmpeg) or WebM!
 */

window.CodeByTushuVideo = (function () {
  let avatarImg = null;
  let isRecording = false;

  function loadAvatar() {
    if (avatarImg && avatarImg.complete) return Promise.resolve(avatarImg);
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        avatarImg = img;
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = './avatar.png';
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function wrapCodeLines(ctx, codeText, maxWidth) {
    const rawLines = String(codeText || '').split('\n');
    const wrapped = [];
    for (const rawLine of rawLines) {
      if (ctx.measureText(rawLine).width <= maxWidth) {
        wrapped.push(rawLine);
      } else {
        let rest = rawLine;
        while (rest.length > 0) {
          let cut = rest.length;
          while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > maxWidth) {
            cut--;
          }
          wrapped.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
      }
    }
    return wrapped;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  }

  function hasRealCode(state) {
    const raw = String((state && state.code) || '').trim();
    if (!raw) return false;
    if (raw.startsWith('// Reel Mode Active')) return false;
    return true;
  }

  const CODE_KEYWORDS = new Set([
    'function', 'const', 'let', 'var', 'return', 'class', 'public', 'private',
    'protected', 'static', 'void', 'int', 'double', 'float', 'boolean', 'char',
    'String', 'new', 'import', 'export', 'default', 'from', 'as', 'async',
    'await', 'if', 'else', 'elif', 'for', 'while', 'do', 'switch', 'case',
    'break', 'continue', 'try', 'catch', 'finally', 'throw', 'throws', 'def',
    'print', 'lambda', 'with', 'pass', 'true', 'false', 'null', 'undefined',
    'None', 'True', 'False', 'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE',
    'JOIN', 'GROUP', 'ORDER', 'BY', 'System', 'out', 'println', 'console', 'log'
  ]);

  function tokenizeCodeLine(lineText, theme) {
    const trimmed = lineText.trim();
    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('/*') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('<!--') ||
      trimmed.startsWith('#')
    ) {
      return [{ text: lineText, color: '#7dd3fc' }];
    }

    const tokens = [];
    let i = 0;
    const baseColor = (theme && theme.codeText) || '#e2e8f0';

    while (i < lineText.length) {
      const ch = lineText[i];

      // Inline comment
      if (ch === '/' && lineText[i + 1] === '/') {
        tokens.push({ text: lineText.slice(i), color: '#7dd3fc' });
        break;
      }

      // String literal
      if (ch === '"' || ch === "'" || ch === '`') {
        const quote = ch;
        let j = i + 1;
        while (j < lineText.length && lineText[j] !== quote) {
          if (lineText[j] === '\\') j++;
          j++;
        }
        j = Math.min(lineText.length, j + 1);
        tokens.push({ text: lineText.slice(i, j), color: '#86efac' });
        i = j;
        continue;
      }

      // Identifier or keyword
      if (/[A-Za-z_$]/.test(ch)) {
        let j = i + 1;
        while (j < lineText.length && /[A-Za-z0-9_$]/.test(lineText[j])) j++;
        const word = lineText.slice(i, j);
        tokens.push({
          text: word,
          color: CODE_KEYWORDS.has(word) ? '#c084fc' : baseColor
        });
        i = j;
        continue;
      }

      // Number literal
      if (/[0-9]/.test(ch)) {
        let j = i + 1;
        while (j < lineText.length && /[0-9._]/.test(lineText[j])) j++;
        tokens.push({ text: lineText.slice(i, j), color: '#fbbf24' });
        i = j;
        continue;
      }

      // Punctuation / whitespace run
      let j = i + 1;
      while (j < lineText.length && !/[A-Za-z0-9_$"'`\/]/.test(lineText[j])) j++;
      tokens.push({ text: lineText.slice(i, j), color: baseColor });
      i = j;
    }

    return tokens;
  }

  /**
   * Draw shared Dark Mac-style Code Editor Card with syntax highlighting + line-by-line typing
   */
  function drawCodeEditorCard(ctx, opts) {
    const {
      state,
      x,
      y,
      width,
      maxCardHeight = 640,
      elapsed,
      timings,
      showCursor = true,
      baseFontSize = 22
    } = opts;
    const theme = state.theme;
    const fullCode = String(state.code || '');
    const innerCodeWidth = width - 64;

    let codeFontSize = baseFontSize;
    let codeLineHeight = Math.round(codeFontSize * 1.5);
    let allWrappedLines = [];
    let codeBoxHeight = 240;

    for (let fs = baseFontSize; fs >= 13; fs -= 1) {
      codeFontSize = fs;
      codeLineHeight = Math.round(codeFontSize * 1.48);
      ctx.font = `500 ${codeFontSize}px "JetBrains Mono", monospace`;
      allWrappedLines = wrapCodeLines(ctx, fullCode, innerCodeWidth);
      codeBoxHeight = Math.max(220, 62 + 44 + allWrappedLines.length * codeLineHeight);
      if (codeBoxHeight <= maxCardHeight) break;
    }

    // Clamp display lines only if code is extraordinarily long (>26 wrapped lines)
    if (codeBoxHeight > maxCardHeight) {
      const maxFitLines = Math.max(6, Math.floor((maxCardHeight - 106) / codeLineHeight));
      allWrappedLines = allWrappedLines.slice(0, maxFitLines);
      codeBoxHeight = Math.max(220, 62 + 44 + allWrappedLines.length * codeLineHeight);
    }

    // Card Shadow & Background
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = 45;
    ctx.shadowOffsetY = 20;
    roundRectPath(ctx, x, y, width, codeBoxHeight, 26);
    ctx.fillStyle = theme.codeBg;
    ctx.fill();
    ctx.restore();

    // Top Chrome Bar inside Code Editor
    ctx.save();
    roundRectPath(ctx, x, y, width, codeBoxHeight, 26);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(x, y, width, 58);

    const dotY = y + 29;
    [['#ff5f56', x + 32], ['#ffbd2e', x + 56], ['#27c93f', x + 80]].forEach(([color, cx]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, dotY, 7, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillStyle = '#8b949e';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.fileName || 'script.js', x + width - 28, dotY);
    ctx.textAlign = 'left';
    ctx.restore();

    // Calculate typewriter character reveal
    const typeStart = timings.typeStart != null ? timings.typeStart : 0.8;
    const typeDuration = Math.max(0.5, timings.typeDuration != null ? timings.typeDuration : 6.0);
    const typingRatio = Math.max(0, Math.min(1, (elapsed - typeStart) / typeDuration));
    const totalChars = allWrappedLines.join('\n').length;
    const visibleCharsCount = Math.floor(typingRatio * totalChars);

    ctx.font = `500 ${codeFontSize}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'top';
    let charsRemaining = visibleCharsCount;
    let lastCursorX = x + 32;
    let lastCursorY = y + 78;

    for (let i = 0; i < allWrappedLines.length; i++) {
      const lineStr = allWrappedLines[i];
      const ly = y + 78 + i * codeLineHeight;

      if (charsRemaining <= 0 && i > 0) break;

      const sliceLen = Math.min(lineStr.length, Math.max(0, charsRemaining));
      const tokens = tokenizeCodeLine(lineStr, theme);
      let drawnChars = 0;
      let drawX = x + 32;

      for (const tok of tokens) {
        if (drawnChars >= sliceLen) break;
        const take = Math.min(tok.text.length, sliceLen - drawnChars);
        const piece = tok.text.slice(0, take);
        ctx.fillStyle = tok.color;
        ctx.fillText(piece, drawX, ly);
        drawX += ctx.measureText(piece).width;
        drawnChars += take;
      }

      lastCursorX = drawX + 3;
      lastCursorY = ly;
      charsRemaining -= (lineStr.length + 1);
    }

    if (showCursor && elapsed >= typeStart && elapsed <= typeStart + typeDuration + 1.2) {
      const blink = Math.floor(elapsed * 3) % 2 === 0;
      if (blink) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(lastCursorX, lastCursorY + 2, 3, codeFontSize + 2);
      }
    }

    return { codeBoxHeight };
  }

  function getCanvasDimensions(state) {
    if (state.videoMode === 'reel' || state.aspectRatio === '9:16') {
      return { W: 1080, H: 1920 };
    }
    return { W: 1080, H: 1350 };
  }

  /**
   * Draw Shared Dynamic End CTA Card (used in both 4:5 Code & 9:16 Reel modes)
   */
  function drawEndCtaCard(ctx, state, W, H, padX, bottomSafeY, ctaAnimProg, options = {}) {
    const theme = state.theme;
    const resourceConfigured = Boolean(state.resourceConfigured);
    const previewCtaDraft = Boolean(options.previewCtaDraft);
    const isSafeBrandingMode = !resourceConfigured && !previewCtaDraft;
    const displayText = isSafeBrandingMode
      ? (state.safeCtaText || 'Is reel ko Save karein 📌 aur daily coding & career tips ke liye @codebytushu follow karein!')
      : String(state.ctaText || '').trim();

    ctx.save();
    const scrimTop = bottomSafeY - 340;
    const scrimGrad = ctx.createLinearGradient(0, scrimTop, 0, bottomSafeY);
    scrimGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    scrimGrad.addColorStop(1, 'rgba(15, 23, 42, 0.16)');
    ctx.globalAlpha = ctaAnimProg;
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, scrimTop, W, 340);

    const ctaSlide = (1 - ctaAnimProg) * 26;
    const ctaW = W - padX * 2;
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    const ctaLines = wrapLines(ctx, displayText, ctaW - 64).slice(0, 3);
    const ctaH = ctaLines.length >= 3 ? 210 : ctaLines.length === 2 ? 178 : 154;
    const ctaY = bottomSafeY - ctaH + ctaSlide;

    const accentHex = theme.tagColor || '#38bdf8';
    const cardSurface = theme.codeBg || '#0f172a';
    const cardText = theme.codeText || '#f8fafc';

    ctx.shadowColor = 'rgba(15, 23, 42, 0.38)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 16;
    roundRectPath(ctx, padX, ctaY, ctaW, ctaH, 26);
    ctx.fillStyle = cardSurface;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = isSafeBrandingMode ? theme.cardBorder : (!resourceConfigured ? '#f59e0b' : accentHex);
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, padX, ctaY, ctaW, ctaH, 26);
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, padX, ctaY, ctaW, ctaH, 26);
    ctx.clip();
    ctx.fillStyle = isSafeBrandingMode ? accentHex : (!resourceConfigured ? '#f59e0b' : accentHex);
    ctx.fillRect(padX, ctaY, ctaW, 6);
    ctx.restore();

    if (isSafeBrandingMode) {
      const brandPill = '📌 SAVE & FOLLOW @CODEBYTUSHU';
      ctx.font = '800 19px "Plus Jakarta Sans", sans-serif';
      const pillW = Math.max(310, ctx.measureText(brandPill).width + 44);
      roundRectPath(ctx, padX + 28, ctaY + 24, pillW, 42, 21);
      ctx.fillStyle = theme.accentPill || accentHex;
      ctx.fill();

      ctx.fillStyle = theme.accentPillText || '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(brandPill, padX + 28 + pillW / 2, ctaY + 45);
      ctx.textAlign = 'left';
    } else {
      const kw = String(state.ctaKeyword || 'NOTES').trim().toUpperCase();
      const prefixLabel = '💬 COMMENT';
      ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
      const prefixW = ctx.measureText(prefixLabel).width + 24;

      ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
      const kwW = Math.max(84, ctx.measureText(kw).width + 34);
      const totalBadgeW = prefixW + kwW + 10;

      roundRectPath(ctx, padX + 28, ctaY + 24, totalBadgeW, 44, 22);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(prefixLabel, padX + 42, ctaY + 46);

      const kwPillX = padX + 28 + prefixW + 4;
      roundRectPath(ctx, kwPillX, ctaY + 28, kwW, 36, 18);
      ctx.fillStyle = !resourceConfigured ? '#f59e0b' : accentHex;
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(kw, kwPillX + kwW / 2, ctaY + 47);

      const rightBadge = !resourceConfigured ? '⚠️ DRAFT: LINK PENDING' : '📩 AUTO-DM PDF';
      ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
      const rbW = ctx.measureText(rightBadge).width + 26;
      const rbX = padX + ctaW - 28 - rbW;
      roundRectPath(ctx, rbX, ctaY + 28, rbW, 36, 18);
      ctx.fillStyle = !resourceConfigured ? 'rgba(245, 158, 11, 0.18)' : 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.fillStyle = !resourceConfigured ? '#fbbf24' : '#cbd5e1';
      ctx.fillText(rightBadge, rbX + rbW / 2, ctaY + 46);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = cardText;
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'top';
    ctaLines.forEach((line, idx) => {
      ctx.fillText(line, padX + 30, ctaY + 84 + idx * 34);
    });
    ctx.restore();
  }

  /**
   * Draw one 1080x1920 (9:16) Multi-Scene Original Reel Frame
   */
  function drawReelFrame(ctx, state, elapsed, timings, options = {}) {
    const showCta = options.showCta !== false;
    const W = 1080;
    const H = 1920;
    const theme = state.theme;
    const padX = 76;

    ctx.save();
    ctx.fillStyle = theme.canvasBg;
    ctx.fillRect(0, 0, W, H);

    const g1 = ctx.createRadialGradient(W - 40, 60, 20, W - 40, 60, 620);
    g1.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(40, H - 140, 20, 40, H - 140, 620);
    g2.addColorStop(0, 'rgba(254, 215, 170, 0.22)');
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Top Reel Progress Bar (4 segments)
    const overallRatio = Math.max(0, Math.min(1, elapsed / Math.max(1, timings.totalDuration)));
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    roundRectPath(ctx, padX, 54, W - padX * 2, 7, 4);
    ctx.fill();
    ctx.fillStyle = theme.tagColor || '#0284c7';
    roundRectPath(ctx, padX, 54, Math.max(24, (W - padX * 2) * overallRatio), 7, 4);
    ctx.fill();

    // Header: @codebytushu Pill + Category Badge (inside IG safe area)
    const headerY = 92;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, padX, headerY, 315, 66, 33);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, padX, headerY, 315, 66, 33);
    ctx.stroke();

    if (avatarImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(padX + 42, headerY + 33, 21, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(avatarImg, padX + 21, headerY + 12, 42, 42);
      ctx.restore();
    }
    ctx.fillStyle = theme.titleColor;
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('CodeByTushu', padX + 76, headerY + 26);
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = theme.subtitleColor;
    ctx.fillText('@codebytushu', padX + 76, headerY + 48);

    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    const tagText = String(state.tag || 'REEL').toUpperCase();
    const tagW = Math.max(170, ctx.measureText(tagText).width + 52);
    const tagX = W - padX - tagW;
    roundRectPath(ctx, tagX, headerY + 5, tagW, 56, 28);
    ctx.fillStyle = theme.accentPill;
    ctx.fill();
    ctx.fillStyle = theme.accentPillText;
    ctx.textAlign = 'center';
    ctx.fillText(tagText, tagX + tagW / 2, headerY + 34);
    ctx.textAlign = 'left';

    // Determine mode: if real code exists (JS/Java/Python/CSS/etc.), show live Typewriter Code + Explanation + CTA
    const showCursor = options.showCursor !== false;
    if (hasRealCode(state)) {
      let bodyY = 192;

      // 1. Editorial Title & Hook Subtitle
      const titleProgress = easeOutCubic(elapsed / 0.65);
      ctx.globalAlpha = titleProgress;
      const titleOffset = (1 - titleProgress) * 18;

      ctx.font = '400 62px "Instrument Serif", Georgia, serif';
      ctx.fillStyle = theme.titleColor;
      ctx.textBaseline = 'top';
      const titleLines = wrapLines(ctx, state.title, W - padX * 2).slice(0, 2);
      titleLines.forEach((line, i) => {
        ctx.fillText(line, padX, bodyY + titleOffset + i * 70);
      });
      bodyY += titleLines.length * 70 + 12;

      ctx.font = '500 25px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = theme.subtitleColor;
      const subLines = wrapLines(ctx, state.subtitle, W - padX * 2).slice(0, 2);
      subLines.forEach((line, i) => {
        ctx.fillText(line, padX, bodyY + titleOffset + i * 34);
      });
      bodyY += subLines.length * 34 + 30;

      // 2. Live Line-by-Line Typewriter Code Editor Window
      const codeCardProgress = easeOutCubic((elapsed - 0.35) / 0.55);
      ctx.globalAlpha = codeCardProgress;

      const footerTopY = H - 220;
      const points = (state.points || []).slice(0, 3);
      const reservedPointsH = points.length > 0 ? points.length * 108 + 70 : 40;
      const maxCodeH = Math.max(360, footerTopY - bodyY - reservedPointsH);

      const { codeBoxHeight } = drawCodeEditorCard(ctx, {
        state,
        x: padX,
        y: bodyY,
        width: W - padX * 2,
        maxCardHeight: maxCodeH,
        elapsed,
        timings,
        showCursor,
        baseFontSize: 23
      });

      bodyY += codeBoxHeight + 36;

      // 3. Key Explanation Cards below Code Editor
      const ctaEnabled = state.ctaEnabled !== false;
      const resourceConfigured = Boolean(state.resourceConfigured);
      const previewCtaDraft = Boolean(options.previewCtaDraft);
      const ctaStart = timings.ctaStart;
      const willRenderCta = showCta && ctaEnabled && elapsed >= ctaStart && (
        (resourceConfigured && state.ctaText) ||
        (previewCtaDraft && state.ctaText) ||
        (!resourceConfigured && !previewCtaDraft)
      );
      const ctaAnimProg = willRenderCta ? easeOutCubic((elapsed - ctaStart) / 0.6) : 0;
      const pointAlphaDim = willRenderCta ? (1 - 0.52 * ctaAnimProg) : 1;

      const pStartBase = timings.pointsStart != null ? timings.pointsStart : 5.0;
      const pDur = Math.max(0.6, timings.pointsDuration != null ? timings.pointsDuration : 3.2);
      const pointSpan = pDur / Math.max(1, points.length);

      if (points.length > 0 && elapsed >= pStartBase) {
        ctx.save();
        ctx.globalAlpha = easeOutCubic((elapsed - pStartBase) / 0.4) * pointAlphaDim;
        ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = theme.tagColor || '#0284c7';
        ctx.textBaseline = 'top';
        ctx.fillText('KEY EXPLANATION', padX, bodyY);
        ctx.restore();
        bodyY += 32;
      }

      points.forEach((itemText, idx) => {
        const pStart = pStartBase + idx * pointSpan;
        const itemProg = easeOutCubic((elapsed - pStart) / 0.55);
        if (itemProg <= 0) return;

        ctx.save();
        ctx.globalAlpha = itemProg * pointAlphaDim;
        const slideY = (1 - itemProg) * 20;

        ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
        const lines = wrapLines(ctx, String(itemText), W - padX * 2 - 106).slice(0, 2);
        const cardH = Math.max(82, lines.length * 32 + 34);

        ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 8;
        roundRectPath(ctx, padX, bodyY + slideY, W - padX * 2, cardH, 20);
        ctx.fillStyle = theme.cardBg;
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = itemProg * pointAlphaDim;
        ctx.strokeStyle = theme.cardBorder;
        ctx.lineWidth = 1.4;
        roundRectPath(ctx, padX, bodyY + slideY, W - padX * 2, cardH, 20);
        ctx.stroke();

        roundRectPath(ctx, padX + 20, bodyY + slideY + Math.round((cardH - 40) / 2), 40, 40, 12);
        ctx.fillStyle = theme.accentPill;
        ctx.fill();
        ctx.fillStyle = theme.accentPillText;
        ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), padX + 40, bodyY + slideY + cardH / 2);
        ctx.textAlign = 'left';

        ctx.fillStyle = theme.titleColor;
        ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
        ctx.textBaseline = 'top';
        const textStartY = bodyY + slideY + Math.round((cardH - lines.length * 32) / 2);
        lines.forEach((l, li) => {
          ctx.fillText(l, padX + 78, textStartY + li * 32);
        });
        ctx.restore();

        bodyY += cardH + 16;
      });

      if (willRenderCta) {
        drawEndCtaCard(ctx, state, W, H, padX, H - 235, ctaAnimProg, options);
      }
    } else {
      // Pure Non-Code Storyboard Reel (Vacancy / HR / Strategy)
      const s2Start = timings.scene2Start;
      const s3Start = timings.scene3Start;
      const ctaStart = timings.ctaStart;

      const scenes = Array.isArray(state.reelScenes) && state.reelScenes.length >= 3
        ? state.reelScenes
        : [
            { id: 'hook', label: 'HOOK', headline: state.title, subline: state.subtitle },
            { id: 'details', label: 'KEY DETAILS', headline: 'Important Breakdown & Details', items: state.points },
            { id: 'tips', label: 'CODEBYTUSHU INSIGHTS', headline: 'Pro Tips & Next Steps', items: state.points }
          ];

      const isScene1 = elapsed < s2Start;
      const isScene2 = elapsed >= s2Start && elapsed < s3Start;
      const isScene3 = elapsed >= s3Start;

      let bodyY = 230;

      if (isScene1) {
        const p = easeOutCubic(elapsed / 0.65);
        ctx.globalAlpha = p;
        const slide = (1 - p) * 32;

        const badgeLabel = state.deadline
          ? `📅 DEADLINE: ${String(state.deadline).toUpperCase()}`
          : `🔥 CODEBYTUSHU ORIGINAL REEL`;
        ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
        const bW = Math.min(W - padX * 2, ctx.measureText(badgeLabel).width + 52);
        roundRectPath(ctx, padX, bodyY + 120 + slide, bW, 52, 26);
        ctx.fillStyle = theme.tagColor || '#0284c7';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeLabel, padX + bW / 2, bodyY + 146 + slide);
        ctx.textAlign = 'left';

        ctx.font = '400 84px "Instrument Serif", Georgia, serif';
        ctx.fillStyle = theme.titleColor;
        ctx.textBaseline = 'top';
        const hLines = wrapLines(ctx, scenes[0].headline || state.title, W - padX * 2).slice(0, 4);
        hLines.forEach((line, i) => {
          ctx.fillText(line, padX, bodyY + 210 + slide + i * 96);
        });

        const subY = bodyY + 225 + hLines.length * 96 + slide;
        ctx.font = '500 32px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = theme.subtitleColor;
        const subLines = wrapLines(ctx, scenes[0].subline || state.subtitle, W - padX * 2).slice(0, 3);
        subLines.forEach((line, i) => {
          ctx.fillText(line, padX, subY + i * 44);
        });

        const calloutY = 1280 + slide;
        roundRectPath(ctx, padX, calloutY, W - padX * 2, 165, 28);
        ctx.fillStyle = theme.codeBg || '#0f172a';
        ctx.fill();
        ctx.fillStyle = theme.tagColor || '#38bdf8';
        ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('⚡ WATCH TILL THE END', padX + 34, calloutY + 34);
        ctx.fillStyle = theme.codeText || '#f8fafc';
        ctx.font = '600 27px "Plus Jakarta Sans", sans-serif';
        const hookNote = wrapLines(ctx, 'Complete breakdown + end mein free CodeByTushu PDF resource milega!', W - padX * 2 - 68).slice(0, 2);
        hookNote.forEach((l, i) => ctx.fillText(l, padX + 34, calloutY + 76 + i * 36));
      } else if (isScene2 || isScene3) {
        const activeScene = isScene2 ? scenes[1] : scenes[2];
        const sceneStart = isScene2 ? s2Start : s3Start;
        const sceneProg = easeOutCubic((elapsed - sceneStart) / 0.55);

        const ctaEnabled = state.ctaEnabled !== false;
        const resourceConfigured = Boolean(state.resourceConfigured);
        const previewCtaDraft = Boolean(options.previewCtaDraft);
        const willRenderCta = showCta && ctaEnabled && elapsed >= ctaStart && (
          (resourceConfigured && state.ctaText) ||
          (previewCtaDraft && state.ctaText) ||
          (!resourceConfigured && !previewCtaDraft)
        );
        const ctaAnimProg = willRenderCta ? easeOutCubic((elapsed - ctaStart) / 0.6) : 0;

        ctx.globalAlpha = sceneProg;
        ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
        const sLabel = activeScene.label || (isScene2 ? 'KEY DETAILS' : 'CODEBYTUSHU INSIGHTS');
        const slW = ctx.measureText(sLabel).width + 44;
        roundRectPath(ctx, padX, bodyY, slW, 44, 22);
        ctx.fillStyle = 'rgba(2, 132, 199, 0.14)';
        ctx.fill();
        ctx.fillStyle = theme.tagColor || '#0284c7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sLabel, padX + slW / 2, bodyY + 22);
        ctx.textAlign = 'left';

        ctx.font = '400 66px "Instrument Serif", Georgia, serif';
        ctx.fillStyle = theme.titleColor;
        ctx.textBaseline = 'top';
        const sTitleLines = wrapLines(ctx, activeScene.headline || state.title, W - padX * 2).slice(0, 2);
        sTitleLines.forEach((l, i) => ctx.fillText(l, padX, bodyY + 64 + i * 74));

        let cardY = bodyY + 78 + sTitleLines.length * 74 + 22;
        const items = (activeScene.items || state.points || []).slice(0, 4);
        items.forEach((itemText, idx) => {
          const itemProg = easeOutCubic((elapsed - sceneStart - idx * 0.45) / 0.5);
          if (itemProg <= 0) return;

          ctx.save();
          ctx.globalAlpha = itemProg * (willRenderCta ? 1 - 0.38 * ctaAnimProg : 1);
          const slideY = (1 - itemProg) * 24;

          ctx.font = '600 27px "Plus Jakarta Sans", sans-serif';
          const lines = wrapLines(ctx, String(itemText), W - padX * 2 - 110).slice(0, 3);
          const cardH = Math.max(106, lines.length * 36 + 52);

          ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
          ctx.shadowBlur = 24;
          ctx.shadowOffsetY = 10;
          roundRectPath(ctx, padX, cardY + slideY, W - padX * 2, cardH, 24);
          ctx.fillStyle = theme.cardBg;
          ctx.fill();
          ctx.restore();

          ctx.save();
          ctx.globalAlpha = itemProg * (willRenderCta ? 1 - 0.38 * ctaAnimProg : 1);
          ctx.strokeStyle = theme.cardBorder;
          ctx.lineWidth = 1.5;
          roundRectPath(ctx, padX, cardY + slideY, W - padX * 2, cardH, 24);
          ctx.stroke();

          roundRectPath(ctx, padX + 24, cardY + slideY + 26, 46, 46, 14);
          ctx.fillStyle = theme.accentPill;
          ctx.fill();
          ctx.fillStyle = theme.accentPillText;
          ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), padX + 47, cardY + slideY + 49);
          ctx.textAlign = 'left';

          ctx.fillStyle = theme.titleColor;
          ctx.font = '600 27px "Plus Jakarta Sans", sans-serif';
          ctx.textBaseline = 'top';
          lines.forEach((l, li) => {
            ctx.fillText(l, padX + 90, cardY + slideY + 26 + li * 36);
          });
          ctx.restore();

          cardY += cardH + 22;
        });

        if (isScene3 && !willRenderCta) {
          const promoProg = easeOutCubic((elapsed - s3Start - 1.0) / 0.55);
          if (promoProg > 0) {
            ctx.save();
            ctx.globalAlpha = promoProg;
            const promoY = Math.max(cardY + 12, 1360);
            roundRectPath(ctx, padX, promoY, W - padX * 2, 130, 24);
            ctx.fillStyle = theme.codeBg || '#0f172a';
            ctx.fill();
            ctx.fillStyle = theme.tagColor || '#38bdf8';
            ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
            ctx.textBaseline = 'top';
            ctx.fillText('🚀 FOLLOW @CODEBYTUSHU', padX + 30, promoY + 26);
            ctx.fillStyle = theme.codeText || '#f8fafc';
            ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
            ctx.fillText('Daily Jobs, Tech Reels & Free PDF Guides!', padX + 30, promoY + 66);
            ctx.restore();
          }
        }

        if (willRenderCta) {
          drawEndCtaCard(ctx, state, W, H, padX, H - 245, ctaAnimProg, options);
        }
      }
    }

    // Bottom Branded Footer (Safe above Instagram Reel caption bar)
    ctx.globalAlpha = 1;
    const footerY = H - 175;
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 22);
    ctx.lineTo(W - padX, footerY - 22);
    ctx.stroke();

    ctx.font = '700 23px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.titleColor;
    ctx.fillText('Follow ', padX, footerY + 18);
    const fW = ctx.measureText('Follow ').width;
    ctx.fillStyle = theme.tagColor;
    ctx.fillText('@codebytushu', padX + fW, footerY + 18);

    const ytLabel = '▶  YouTube: @codebytushu';
    ctx.font = '700 19px "Plus Jakarta Sans", sans-serif';
    const ytW = ctx.measureText(ytLabel).width + 44;
    const ytX = W - padX - ytW;
    roundRectPath(ctx, ytX, footerY - 6, ytW, 48, 24);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, ytX, footerY - 6, ytW, 48, 24);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.textAlign = 'center';
    ctx.fillText(ytLabel, ytX + ytW / 2, footerY + 18);

    ctx.restore();
  }

  /**
   * Draw one complete frame (routes automatically to 9:16 Reel mode or 4:5 Code mode)
   */
  function drawFrame(ctx, state, elapsed, timings, options = {}) {
    if (state.videoMode === 'reel' || state.aspectRatio === '9:16') {
      return drawReelFrame(ctx, state, elapsed, timings, options);
    }
    const showCta = options.showCta !== false;
    const showCursor = options.showCursor !== false;
    const W = 1080;
    const H = 1350;
    const theme = state.theme;

    // 1. Background + soft ambient glows
    ctx.save();
    ctx.fillStyle = theme.canvasBg;
    ctx.fillRect(0, 0, W, H);

    const g1 = ctx.createRadialGradient(W - 40, -40, 20, W - 40, -40, 520);
    g1.addColorStop(0, 'rgba(147, 197, 253, 0.25)');
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(40, H + 40, 20, 40, H + 40, 520);
    g2.addColorStop(0, 'rgba(254, 215, 170, 0.25)');
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    const padX = 75;
    let cursorY = 65;

    // 2. Top Header (@codebytushu pill + Category Badge)
    const headerAlpha = easeOutCubic(elapsed / 0.6);
    ctx.globalAlpha = headerAlpha;

    // Left Brand Pill
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, padX, cursorY, 275, 62, 31);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, padX, cursorY, 275, 62, 31);
    ctx.stroke();

    // Avatar inside pill
    if (avatarImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(padX + 42, cursorY + 31, 20, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(avatarImg, padX + 22, cursorY + 11, 40, 40);
      ctx.restore();
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(padX + 42, cursorY + 31, 20, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = theme.titleColor;
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('@codebytushu', padX + 76, cursorY + 32);

    // Right Category Pill
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    const tagText = (state.tag || 'JAVASCRIPT').toUpperCase();
    const tagW = Math.max(150, ctx.measureText(tagText).width + 52);
    const tagX = W - padX - tagW;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.14)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, tagX, cursorY + 4, tagW, 54, 27);
    ctx.fillStyle = theme.accentPill;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = theme.accentPillText;
    ctx.textAlign = 'center';
    ctx.fillText(tagText, tagX + tagW / 2, cursorY + 32);
    ctx.textAlign = 'left';

    cursorY += 105;

    // 3. Editorial Title & Subtitle (animated slide-up)
    const titleProgress = easeOutCubic((elapsed - 0.2) / 0.7);
    ctx.globalAlpha = titleProgress;
    const titleOffset = (1 - titleProgress) * 20;

    ctx.font = '400 60px "Instrument Serif", Georgia, serif';
    ctx.fillStyle = theme.titleColor;
    ctx.textBaseline = 'top';
    const titleLines = wrapLines(ctx, state.title, W - padX * 2).slice(0, 2);
    titleLines.forEach((line, i) => {
      ctx.fillText(line, padX, cursorY + titleOffset + i * 68);
    });
    cursorY += titleLines.length * 68 + 14;

    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = theme.subtitleColor;
    const subLines = wrapLines(ctx, state.subtitle, W - padX * 2).slice(0, 2);
    subLines.forEach((line, i) => {
      ctx.fillText(line, padX, cursorY + titleOffset + i * 32);
    });
    cursorY += subLines.length * 32 + 28;

    // 4. Code Editor Card (shared syntax-highlighted line-by-line typewriter)
    const codeCardProgress = easeOutCubic((elapsed - 0.55) / 0.6);
    ctx.globalAlpha = codeCardProgress;

    const pointsCount = Math.min(3, (state.points || []).length);
    const pointsBlockH = pointsCount > 0 ? pointsCount * 78 : 0;
    const footerTopY = H - 126;
    const max45CodeH = Math.max(240, footerTopY - cursorY - pointsBlockH - 28);

    const { codeBoxHeight } = drawCodeEditorCard(ctx, {
      state,
      x: padX,
      y: cursorY,
      width: W - padX * 2,
      maxCardHeight: max45CodeH,
      elapsed,
      timings,
      showCursor,
      baseFontSize: 22
    });

    // Balance vertical spacing between code box and takeaways above footer
    const remainingSpace = Math.max(0, footerTopY - (cursorY + codeBoxHeight + pointsBlockH));
    const extraGap = Math.min(48, Math.round(remainingSpace * 0.35));
    cursorY += codeBoxHeight + 28 + extraGap;

    // 5. Key Takeaways Floating Cards (slide in one-by-one, gently dim when End CTA appears)
    const ctaEnabled = state.ctaEnabled !== false;
    const resourceConfigured = Boolean(state.resourceConfigured);
    const previewCtaDraft = Boolean(options.previewCtaDraft);
    const willRenderCta = showCta && ctaEnabled && elapsed >= timings.ctaStart && (
      (resourceConfigured && state.ctaText) ||
      (previewCtaDraft && state.ctaText) ||
      (!resourceConfigured && !previewCtaDraft)
    );
    const ctaAnimProg = willRenderCta ? easeOutCubic((elapsed - timings.ctaStart) / 0.65) : 0;
    const takeawayDimFactor = willRenderCta ? (1 - 0.72 * ctaAnimProg) : 1;

    const points = (state.points || []).slice(0, 3);
    const pointSpan = Math.max(0.5, timings.pointsDuration / Math.max(1, points.length));

    points.forEach((pt, idx) => {
      const pStart = timings.pointsStart + idx * pointSpan;
      const pProg = easeOutCubic((elapsed - pStart) / 0.65);
      if (pProg <= 0) return;

      ctx.save();
      ctx.globalAlpha = pProg * takeawayDimFactor;
      const slideY = (1 - pProg) * 18;
      const cardY = cursorY + idx * 78 + slideY;

      ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      roundRectPath(ctx, padX, cardY, W - padX * 2, 64, 18);
      ctx.fillStyle = theme.cardBg;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = pProg * takeawayDimFactor;
      const slideY2 = (1 - pProg) * 18;
      const cardY2 = cursorY + idx * 78 + slideY2;

      ctx.strokeStyle = theme.cardBorder;
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, padX, cardY2, W - padX * 2, 64, 18);
      ctx.stroke();

      // Star Icon box
      roundRectPath(ctx, padX + 18, cardY2 + 16, 32, 32, 8);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
      ctx.fill();

      ctx.fillStyle = theme.tagColor;
      ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦', padX + 34, cardY2 + 33);
      ctx.textAlign = 'left';

      ctx.fillStyle = theme.titleColor;
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      const maxPtW = W - padX * 2 - 84;
      let ptLabel = pt;
      while (ctx.measureText(ptLabel).width > maxPtW && ptLabel.length > 3) {
        ptLabel = ptLabel.slice(0, -4) + '...';
      }
      ctx.fillText(ptLabel, padX + 66, cardY2 + 33);
      ctx.restore();
    });

    // 5b. Dynamic End CTA Overlay Banner (Theme-aligned, mobile-friendly, no false promises)
    if (willRenderCta) {
      const ctaProg = ctaAnimProg;
      ctx.save();

      // Soft bottom focus scrim so CTA never visually clashes with dimmed takeaways
      const scrimGrad = ctx.createLinearGradient(0, H - 430, 0, H - 110);
      scrimGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      scrimGrad.addColorStop(1, 'rgba(15, 23, 42, 0.14)');
      ctx.globalAlpha = ctaProg;
      ctx.fillStyle = scrimGrad;
      ctx.fillRect(0, H - 430, W, 320);

      const ctaSlide = (1 - ctaProg) * 26;
      const ctaW = W - padX * 2;
      const isSafeBrandingMode = !resourceConfigured && !previewCtaDraft;
      const displayText = isSafeBrandingMode
        ? (state.safeCtaText || 'Is reel ko Save karein 📌 aur daily coding & career tips ke liye @codebytushu follow karein!')
        : String(state.ctaText || '').trim();

      ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
      const ctaLines = wrapLines(ctx, displayText, ctaW - 60).slice(0, 3);
      const ctaH = ctaLines.length >= 3 ? 196 : ctaLines.length === 2 ? 168 : 146;
      const ctaY = H - 126 - ctaH + ctaSlide;

      const accentHex = theme.tagColor || '#38bdf8';
      const cardSurface = theme.codeBg || '#0f172a';
      const cardText = theme.codeText || '#f8fafc';

      // Elevated Card Container
      ctx.shadowColor = 'rgba(15, 23, 42, 0.38)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 16;
      roundRectPath(ctx, padX, ctaY, ctaW, ctaH, 24);
      ctx.fillStyle = cardSurface;
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = isSafeBrandingMode ? theme.cardBorder : (!resourceConfigured ? '#f59e0b' : accentHex);
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, padX, ctaY, ctaW, ctaH, 24);
      ctx.stroke();

      // Top accent strip inside CTA card
      ctx.save();
      roundRectPath(ctx, padX, ctaY, ctaW, ctaH, 24);
      ctx.clip();
      ctx.fillStyle = isSafeBrandingMode ? accentHex : (!resourceConfigured ? '#f59e0b' : accentHex);
      ctx.fillRect(padX, ctaY, ctaW, 5);
      ctx.restore();

      if (isSafeBrandingMode) {
        // Honest branding-only ending (no false link promise when resource is missing)
        const brandPill = '📌 SAVE & FOLLOW @CODEBYTUSHU';
        ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
        const pillW = Math.max(290, ctx.measureText(brandPill).width + 44);
        roundRectPath(ctx, padX + 28, ctaY + 22, pillW, 40, 20);
        ctx.fillStyle = theme.accentPill || accentHex;
        ctx.fill();

        ctx.fillStyle = theme.accentPillText || '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(brandPill, padX + 28 + pillW / 2, ctaY + 42);
        ctx.textAlign = 'left';
      } else {
        // Highlighted Keyword Spotlight Badge: 💬 COMMENT + [ KEYWORD ]
        const kw = String(state.ctaKeyword || 'NOTES').trim().toUpperCase();
        const prefixLabel = '💬 COMMENT';
        ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
        const prefixW = ctx.measureText(prefixLabel).width + 24;

        ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
        const kwW = Math.max(82, ctx.measureText(kw).width + 32);
        const totalBadgeW = prefixW + kwW + 10;

        // Outer pill container
        roundRectPath(ctx, padX + 28, ctaY + 22, totalBadgeW, 42, 21);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fill();

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(prefixLabel, padX + 42, ctaY + 43);

        // Highlighted Keyword inner pill
        const kwPillX = padX + 28 + prefixW + 4;
        roundRectPath(ctx, kwPillX, ctaY + 26, kwW, 34, 17);
        ctx.fillStyle = !resourceConfigured ? '#f59e0b' : accentHex;
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(kw, kwPillX + kwW / 2, ctaY + 44);

        // Right-side Auto-DM / Draft status micro-pill
        const rightBadge = !resourceConfigured ? '⚠️ DRAFT: LINK PENDING' : '📩 AUTO-DM RESOURCE';
        ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
        const rbW = ctx.measureText(rightBadge).width + 26;
        const rbX = padX + ctaW - 28 - rbW;
        roundRectPath(ctx, rbX, ctaY + 26, rbW, 34, 17);
        ctx.fillStyle = !resourceConfigured ? 'rgba(245, 158, 11, 0.18)' : 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
        ctx.fillStyle = !resourceConfigured ? '#fbbf24' : '#cbd5e1';
        ctx.fillText(rightBadge, rbX + rbW / 2, ctaY + 43);
        ctx.textAlign = 'left';
      }

      // Clean, readable CTA message lines
      ctx.fillStyle = cardText;
      ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
      ctx.textBaseline = 'top';
      ctaLines.forEach((line, idx) => {
        ctx.fillText(line, padX + 30, ctaY + 78 + idx * 32);
      });
      ctx.restore();
    }

    // 6. Footer CTA + YouTube Badge
    ctx.globalAlpha = headerAlpha;
    const footerY = H - 102;
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 16);
    ctx.lineTo(W - padX, footerY - 16);
    ctx.stroke();

    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.titleColor;
    ctx.fillText('Follow ', padX, footerY + 20);
    const followW = ctx.measureText('Follow ').width;

    ctx.fillStyle = theme.tagColor;
    ctx.fillText('@codebytushu', padX + followW, footerY + 20);
    const handleW = ctx.measureText('@codebytushu').width;

    ctx.fillStyle = theme.titleColor;
    ctx.fillText(' for daily tips', padX + followW + handleW, footerY + 20);

    // YouTube Red Pill
    const ytLabel = '▶  YouTube: @codebytushu';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    const ytW = ctx.measureText(ytLabel).width + 44;
    const ytX = W - padX - ytW;

    ctx.save();
    ctx.shadowColor = 'rgba(239, 68, 68, 0.15)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    roundRectPath(ctx, ytX, footerY - 2, ytW, 44, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, ytX, footerY - 2, ytW, 44, 22);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.textAlign = 'center';
    ctx.fillText(ytLabel, ytX + ytW / 2, footerY + 21);

    ctx.restore();
  }

  function computeTimings(state) {
    const speedFactor = Number(state.speedFactor) || 1.0; // 1.0 = Relaxed/Readable, 1.35 = Very Slow, 0.75 = Fast
    if ((state.videoMode === 'reel' || state.aspectRatio === '9:16') && !hasRealCode(state)) {
      const s1Dur = 3.4 * speedFactor;
      const s2Dur = 5.2 * speedFactor;
      const s3Dur = 3.8 * speedFactor;
      const ctaHold = 4.6 * speedFactor;
      const scene2Start = s1Dur;
      const scene3Start = scene2Start + s2Dur;
      const ctaStart = scene3Start + s3Dur;
      return {
        totalDuration: ctaStart + ctaHold,
        scene2Start,
        scene3Start,
        ctaStart
      };
    }

    const codeLen = (state.code || '').length;

    const typeStart = 1.0 * speedFactor;
    const typeDuration = Math.max(5.5, Math.min(18.0, codeLen * 0.048)) * speedFactor;
    const pointsStart = typeStart + typeDuration + 0.45 * speedFactor;
    const pointsDuration = 3.8 * speedFactor;
    const ctaStart = pointsStart + pointsDuration + 0.75 * speedFactor;
    const ctaHold = 4.4 * speedFactor;
    const totalDuration = ctaStart + ctaHold;

    return {
      totalDuration,
      typeStart,
      typeDuration,
      pointsStart,
      pointsDuration,
      ctaStart
    };
  }

  /**
   * Live Preview Animation inside an on-screen <canvas>
   */
  async function previewAnimation(previewCanvas, state, onProgress, onDone) {
    await document.fonts.ready;
    await loadAvatar();

    const { W, H } = getCanvasDimensions(state);
    previewCanvas.width = W;
    previewCanvas.height = H;

    const ctx = previewCanvas.getContext('2d');
    const timings = computeTimings(state);
    const startTs = performance.now();
    let stopped = false;

    function tick(now) {
      if (stopped) return;
      const elapsed = (now - startTs) / 1000;
      drawFrame(ctx, state, elapsed, timings);
      if (onProgress) onProgress(Math.min(100, Math.round((elapsed / timings.totalDuration) * 100)));

      if (elapsed < timings.totalDuration) {
        requestAnimationFrame(tick);
      } else {
        if (onDone) onDone();
      }
    }

    requestAnimationFrame(tick);

    return () => {
      stopped = true;
    };
  }

  /**
   * Jump directly to & animate the Final End CTA segment inside the preview <canvas>
   */
  async function previewEndCta(previewCanvas, state, onProgress, onDone, options = {}) {
    await document.fonts.ready;
    await loadAvatar();

    const { W, H } = getCanvasDimensions(state);
    previewCanvas.width = W;
    previewCanvas.height = H;

    const ctx = previewCanvas.getContext('2d');
    const timings = computeTimings(state);
    const startOffset = Math.max(0, timings.ctaStart - 0.15);
    const segmentDur = Math.max(1.5, timings.totalDuration - startOffset);
    const startTs = performance.now();
    let stopped = false;

    function tick(now) {
      if (stopped) return;
      const segElapsed = (now - startTs) / 1000;
      const elapsed = startOffset + segElapsed;
      drawFrame(ctx, state, elapsed, timings, {
        showCta: true,
        showCursor: false,
        previewCtaDraft: options.previewCtaDraft !== false
      });
      if (onProgress) onProgress(Math.min(100, Math.round((segElapsed / segmentDur) * 100)));

      if (segElapsed < segmentDur) {
        requestAnimationFrame(tick);
      } else {
        if (onDone) onDone();
      }
    }

    requestAnimationFrame(tick);

    return () => {
      stopped = true;
    };
  }

  /**
   * Export true 1080x1920 (9:16 Reel) or 1080x1350 (4:5) Animated Video
   * Uses MP4 conversion via FFmpeg when server is online, or WebM directly in browser.
   */
  async function exportVideo(state, slug, onStatus, options = {}) {
    if (isRecording) {
      throw new Error('Video export already in progress.');
    }
    isRecording = true;

    try {
      await document.fonts.ready;
      await loadAvatar();

      const { W, H } = getCanvasDimensions(state);
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const timings = computeTimings(state);
      const fps = 30;
      const videoStream = canvas.captureStream(fps);
      const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : 'video/webm';

      const recorder = new MediaRecorder(videoStream, {
        mimeType: preferredMime,
        videoBitsPerSecond: 6000000
      });

      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const recordingPromise = new Promise((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: preferredMime }));
        };
      });

      drawFrame(ctx, state, 0, timings);
      recorder.start(100);

      const startTime = performance.now();
      const totalMs = timings.totalDuration * 1000;

      await new Promise((resolve) => {
        const interval = setInterval(() => {
          const elapsedMs = performance.now() - startTime;
          const elapsedSec = elapsedMs / 1000;
          drawFrame(ctx, state, elapsedSec, timings);

          const pct = Math.min(95, Math.round((elapsedMs / totalMs) * 95));
          if (onStatus) {
            onStatus(`🎬 Rendering ${W}×${H} Video (${elapsedSec.toFixed(1)}s / ${timings.totalDuration.toFixed(1)}s)...`, pct);
          }

          if (elapsedMs >= totalMs) {
            clearInterval(interval);
            resolve();
          }
        }, 1000 / fps);
      });

      recorder.stop();
      const webmBlob = await recordingPromise;

      let finalBlob = webmBlob;
      let ext = 'webm';

      // Re-check local server health and convert to Instagram-ready MP4 via FFmpeg
      const serverReady = window.CodeByTushuAI ? await window.CodeByTushuAI.checkServerHealth() : false;
      if (serverReady) {
        try {
          if (onStatus) onStatus('⚡ Converting to Instagram MP4 (H.264)...', 97);
          const apiRes = await fetch(`${window.CodeByTushuAI.getApiBase()}/api/convert-mp4`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: webmBlob
          });
          if (apiRes.ok) {
            finalBlob = await apiRes.blob();
            ext = 'mp4';
          }
        } catch (_) {}
      }

      const filename = `codebytushu_${slug}.${ext}`;
      if (options.autoDownload !== false) {
        const dlUrl = URL.createObjectURL(finalBlob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 4000);
      }

      // Save final video into ready-to-post/<slug>/ & output/ when server is online
      if (serverReady && window.CodeByTushuAI) {
        try {
          if (onStatus) onStatus('📁 Saving reel to ready-to-post/ folder...', 99);
          await fetch(`${window.CodeByTushuAI.getApiBase()}/api/save-asset`, {
            method: 'POST',
            headers: {
              'Content-Type': ext === 'mp4' ? 'video/mp4' : 'video/webm',
              'X-Filename': filename,
              'X-Ready-Slug': slug
            },
            body: finalBlob
          });
        } catch (_) {}
      }

      if (onStatus) onStatus(`✅ ${ext.toUpperCase()} Video Ready & Saved in ready-to-post/${slug}/!`, 100);
      return { filename, ext, blob: finalBlob };
    } finally {
      isRecording = false;
    }
  }

  /**
   * Export pixel-perfect 1080x1350 HD PNG using native Canvas 2D
   * (Eliminates html2canvas padding clip & rounded-border checkerboard artifacts)
   */
  async function exportPng(state, slug, options = {}) {
    await document.fonts.ready;
    await loadAvatar();

    const imageState = { ...state, videoMode: 'code', aspectRatio: '4:5' };
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');

    const timings = computeTimings(imageState);
    drawFrame(ctx, imageState, timings.totalDuration + 10, timings, { showCta: false, showCursor: false });

    const filename = `codebytushu_${slug}.png`;
    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1.0));
    if (options.autoDownload !== false) {
      const dlUrl = URL.createObjectURL(pngBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 4000);
    }

    // Also save copy into workspace output/ & ready-to-post/ folder if local server is online
    if (window.CodeByTushuAI) {
      const online = await window.CodeByTushuAI.checkServerHealth();
      if (online) {
        try {
          await fetch(`${window.CodeByTushuAI.getApiBase()}/api/save-asset`, {
            method: 'POST',
            headers: { 'Content-Type': 'image/png', 'X-Filename': filename, 'X-Ready-Slug': slug },
            body: pngBlob
          });
        } catch (_) {}
      }
    }

    return { filename, blob: pngBlob };
  }

  return {
    exportPng,
    previewAnimation,
    previewEndCta,
    exportVideo,
    drawFrame,
    computeTimings,
    hasRealCode
  };
})();
