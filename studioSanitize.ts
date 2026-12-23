import type {
  StudioAnimation,
  StudioAnimationType,
  StudioBackground,
  StudioBlendMode,
  StudioClipShape,
  StudioConfig,
  StudioDecorVariant,
  StudioEffects,
  StudioElement,
  StudioElementKind,
  StudioHoverEffect,
  StudioScope,
  StudioTypography,
  StudioWidgetType,
} from './types.ts';
import { isSafeHttpUrl } from './urls.ts';

export const STUDIO_SCOPES: StudioScope[] = ['global', 'home', 'gallery', 'diary', 'messages'];

const ALLOWED_HTML_TAGS = new Set([
  'a', 'abbr', 'b', 'blockquote', 'br', 'center', 'code', 'del', 'details', 'div',
  'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i',
  'img', 'ins', 'kbd', 'li', 'mark', 'marquee', 'ol', 'p', 'pre', 'q', 's',
  'small', 'span', 'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td',
  'tfoot', 'th', 'thead', 'tr', 'u', 'ul',
]);

const DROP_TAG_WITH_CONTENT_RE = /<(script|style|iframe|object|embed|applet|svg|math|form|textarea|noscript|template)[^>]*>[\s\S]*?<\/\1>/gi;
const DROP_SELF_CLOSING_RE = /<(script|style|iframe|object|embed|applet|svg|math|form|input|button|select|option|meta|link|base)[^>]*\/?>/gi;
const ALLOWED_ATTRS = new Set([
  'alt', 'align', 'bgcolor', 'border', 'cellpadding', 'cellspacing', 'class',
  'color', 'colspan', 'direction', 'height', 'href', 'id', 'rowspan',
  'scrollamount', 'src', 'style', 'target', 'title', 'valign', 'width',
]);

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\)|[a-z]{3,20}|transparent)$/i;

export function isStudioScope(value: unknown): value is StudioScope {
  return (
    value === 'global' ||
    value === 'home' ||
    value === 'gallery' ||
    value === 'diary' ||
    value === 'messages'
  );
}

export function createDefaultEffects(): StudioEffects {
  return {
    glitter: false,
    glow: false,
    glowColor: '#00b4d8',
    glowStrength: 14,
    textShadow: false,
    textShadowColor: '#023e8a',
    textOutline: false,
    textOutlineColor: '#023e8a',
    boxShadow: false,
    boxShadowColor: '#023e8a',
    boxShadowBlur: 0,
    boxShadowOffsetX: 4,
    boxShadowOffsetY: 4,
    vhs: false,
    crt: false,
    scanlines: false,
    chromatic: false,
    grain: false,
    sepia: 0,
    vintage: false,
    blur: 0,
    holographic: false,
    blendMode: 'normal',
    clipShape: 'none',
    hoverEffect: 'none',
  };
}

export function createDefaultAnimation(): StudioAnimation {
  return {
    type: 'none',
    trigger: 'load',
    duration: 3,
    delay: 0,
    direction: 'normal',
    iteration: 'infinite',
  };
}

export function createDefaultBackground(): StudioBackground {
  return {
    mode: 'default',
    color: '#f2fbfe',
    gradientType: 'linear',
    gradientAngle: 135,
    gradientColors: ['#ade8f4', '#f2fbfe', '#00b4d8'],
    imageUrl: '',
    patternId: '',
    size: 'cover',
    position: 'center',
    repeat: 'no-repeat',
    attachment: 'scroll',
    opacity: 1,
    overlayTexture: 'none',
    overlayOpacity: 0.25,
    headerBg: '',
    mainBg: '',
  };
}

export function createDefaultTypography(): StudioTypography {
  return {
    fontFamily: '',
    customFontName: '',
    customFontUrl: '',
    fontSize: 0,
    fontWeight: 'inherit',
    letterSpacing: 0,
    lineHeight: 0,
    textShadowColor: '',
    textOutline: false,
    textOutlineColor: '#023e8a',
    gradientText: false,
    gradientTextStart: '#023e8a',
    gradientTextEnd: '#00b4d8',
    selectionBg: '',
    selectionColor: '',
    cursorDefault: '',
    cursorPointer: '',
  };
}

export function createEmptyStudioConfig(): StudioConfig {
  return {
    customCss: '',
    customHtml: '',
    background: createDefaultBackground(),
    typography: createDefaultTypography(),
    elements: [],
  };
}

function stripBalancedCall(input: string, callStartRe: RegExp, replacement: string): string {
  let out = '';
  let lastIndex = 0;
  callStartRe.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = callStartRe.exec(input)) !== null) {
    out += input.slice(lastIndex, match.index) + replacement;
    let depth = 1;
    let i = match.index + match[0].length;
    while (i < input.length && depth > 0) {
      if (input[i] === '(') depth += 1;
      else if (input[i] === ')') depth -= 1;
      i += 1;
    }
    lastIndex = i;
    callStartRe.lastIndex = i;
  }

  out += input.slice(lastIndex);
  return out;
}

/**
 * Strips executable/dangerous CSS constructs while preserving SpaceHey-style visual styling.
 */
export function sanitizeStudioCss(raw: string): string {
  if (typeof raw !== 'string') return '';
  let css = raw.slice(0, 60_000);
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  css = css.replace(/<(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\/\1>/gi, '');
  css = css.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  css = css.replace(/<!--|-->/g, '');
  css = css.replace(/@import\b[^;]*;?/gi, '');
  css = css.replace(/@charset\b[^;]*;?/gi, '');
  css = stripBalancedCall(css, /expression\s*\(/gi, '');
  css = css.replace(/behavior\s*:[^;}]*/gi, '');
  css = css.replace(/-moz-binding\s*:[^;}]*/gi, '');
  css = stripBalancedCall(
    css,
    /url\s*\(\s*(?:['"]?\s*)(?:javascript|vbscript|data\s*:\s*text\/html)/gi,
    'none'
  );
  return css.trim();
}

/**
 * Sanitizes an uploaded SVG graphic before storing/serving so embedded scripts or event handlers cannot execute.
 */
export function sanitizeUploadedSvg(rawSvg: string): string {
  let svg = rawSvg.slice(0, 300_000);
  svg = svg.replace(/<!--[\s\S]*?-->/g, '');
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|applet|link|meta|base)[^>]*>[\s\S]*?<\/\1>/gi, '');
  svg = svg.replace(/<(script|foreignObject|iframe|object|embed|applet|link|meta|base)[^>]*\/?>/gi, '');
  // Strip inline event handlers (onload, onclick, etc.)
  svg = svg.replace(/\s+on[a-zA-Z-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // Strip javascript:/vbscript:/data:text/html in href/xlink:href/src
  svg = svg.replace(/\s+(?:xlink:)?(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi, '');
  // Strip external http(s) href/xlink:href on <use>/<image> to prevent SSRF/tracking
  svg = svg.replace(/<(?:use|feImage)\b[^>]*>/gi, '');
  // Sanitize any <style> contents inside SVG
  svg = svg.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_full, body: string) => {
    return `<style>${sanitizeStudioCss(body)}</style>`;
  });
  return svg.trim();
}

function sanitizeInlineStyle(styleValue: string): string {
  const safeParts: string[] = [];
  for (const decl of styleValue.split(';')) {
    const colon = decl.indexOf(':');
    if (colon === -1) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decl.slice(colon + 1).trim();
    if (!prop || !val) continue;
    if (!/^[a-z-]+$/.test(prop)) continue;
    if (/expression|javascript:|vbscript:|behavior|-moz-binding|@import|data:text\/html/i.test(val)) {
      continue;
    }
    safeParts.push(`${prop}: ${val}`);
  }
  return safeParts.join('; ');
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeTagAttributes(tagName: string, rawAttrs: string): string {
  const out: string[] = [];
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  let hasTarget = false;

  while ((match = attrRe.exec(rawAttrs)) !== null) {
    const attrName = match[1].toLowerCase();
    const rawVal = (match[2] ?? match[3] ?? match[4] ?? '').trim();

    if (attrName.startsWith('on') || attrName === 'srcdoc' || !ALLOWED_ATTRS.has(attrName)) {
      continue;
    }

    if (attrName === 'href' || attrName === 'src') {
      const isRelativeLocal = rawVal.startsWith('/') && !rawVal.startsWith('//');
      const isSafeDataImg = attrName === 'src' && /^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml)[;,]/i.test(rawVal);
      if (!isRelativeLocal && !isSafeDataImg && !isSafeHttpUrl(rawVal)) {
        continue;
      }
      out.push(`${attrName}="${escapeAttr(rawVal)}"`);
      continue;
    }

    if (attrName === 'style') {
      const cleaned = sanitizeInlineStyle(rawVal);
      if (cleaned) out.push(`style="${escapeAttr(cleaned)}"`);
      continue;
    }

    if (attrName === 'target' && tagName === 'a') {
      hasTarget = true;
      out.push('target="_blank"');
      continue;
    }

    out.push(`${attrName}="${escapeAttr(rawVal)}"`);
  }

  if (tagName === 'a') {
    if (!hasTarget) out.push('target="_blank"');
    out.push('rel="noopener noreferrer"');
  }
  if (tagName === 'img') {
    out.push('referrerpolicy="no-referrer"');
    out.push('loading="lazy"');
  }

  return out.length > 0 ? ` ${out.join(' ')}` : '';
}

export function sanitizeStudioHtml(raw: string): string {
  if (typeof raw !== 'string') return '';
  let html = raw.slice(0, 60_000);
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(DROP_TAG_WITH_CONTENT_RE, '');
  html = html.replace(DROP_SELF_CLOSING_RE, '');

  html = html.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (full, tagRaw: string, attrsRaw: string) => {
    const tag = tagRaw.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) {
      return '';
    }
    const isClosing = full.startsWith('</');
    if (isClosing) {
      return `</${tag}>`;
    }
    const selfClosing = full.trim().endsWith('/>') || tag === 'br' || tag === 'hr' || tag === 'img';
    const cleanAttrs = sanitizeTagAttributes(tag, attrsRaw);
    return selfClosing ? `<${tag}${cleanAttrs} />` : `<${tag}${cleanAttrs}>`;
  });

  return html.trim();
}

export function buildSandboxedSrcDoc(html: string, css: string): string {
  const safeHtml = sanitizeStudioHtml(html);
  const safeCss = sanitizeStudioCss(css);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline'; font-src https: data:;" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 6px;
    background: transparent;
    color: #023e8a;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
    font-size: 13px;
    line-height: 1.45;
    overflow-wrap: break-word;
  }
  img { max-width: 100%; height: auto; }
  a { color: #023e8a; }
  ${safeCss}
</style>
</head>
<body>${safeHtml}</body>
</html>`;
}

export function extractSpotifyEmbedUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const uriMatch = trimmed.match(/^spotify:(playlist|album|track):([A-Za-z0-9]{15,30})$/);
  if (uriMatch) {
    return `https://open.spotify.com/embed/${uriMatch[1]}/${uriMatch[2]}?utm_source=generator`;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'open.spotify.com' && host !== 'play.spotify.com') return null;
    const parts = parsed.pathname.split('/').filter(Boolean);
    for (const type of ['playlist', 'album', 'track']) {
      const idx = parts.indexOf(type);
      if (idx !== -1 && parts[idx + 1] && /^[A-Za-z0-9]{15,30}$/.test(parts[idx + 1])) {
        return `https://open.spotify.com/embed/${type}/${parts[idx + 1]}?utm_source=generator`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return COLOR_RE.test(trimmed) ? trimmed : fallback;
}

export function sanitizeSafeStudioUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^data:image\/svg\+xml;charset=utf-8,/i.test(trimmed)) return trimmed.slice(0, 20_000);
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(trimmed)) return trimmed.slice(0, 480_000);
  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

function sanitizeFontFamily(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[<>{};]/g, '').trim().slice(0, 120);
}

const VALID_KINDS = new Set<StudioElementKind>([
  'text', 'image', 'gif', 'sticker', 'graphic', 'html', 'spotify', 'decor', 'widget',
]);
const VALID_DECORS = new Set<StudioDecorVariant>([
  'tape', 'divider', 'ribbon', 'frame', 'stars',
]);
const VALID_WIDGETS = new Set<StudioWidgetType>([
  'note', 'mood', 'clock', 'links', 'stamp',
]);
const VALID_BLENDS = new Set<StudioBlendMode>([
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'difference', 'exclusion',
]);
const VALID_CLIPS = new Set<StudioClipShape>([
  'none', 'circle', 'rounded', 'diamond', 'hexagon', 'heart', 'star', 'polaroid', 'stamp',
]);
const VALID_HOVERS = new Set<StudioHoverEffect>([
  'none', 'lift', 'scale', 'glow', 'shake', 'rotate', 'rainbow', 'flip',
]);
const VALID_ANIMS = new Set<StudioAnimationType>([
  'none', 'float', 'spin', 'bounce', 'shake', 'blink', 'scroll', 'pulse', 'fade',
]);
const VALID_TEXTURES = new Set(['none', 'grain', 'scanlines', 'crt', 'vhs', 'glitter', 'paper']);

export function sanitizeStudioEffects(raw: unknown): StudioEffects {
  const def = createDefaultEffects();
  if (!raw || typeof raw !== 'object') return def;
  const o = raw as Record<string, unknown>;
  return {
    glitter: o.glitter === true,
    glow: o.glow === true,
    glowColor: sanitizeColor(o.glowColor, def.glowColor),
    glowStrength: clampNum(o.glowStrength, 0, 40, def.glowStrength),
    textShadow: o.textShadow === true,
    textShadowColor: sanitizeColor(o.textShadowColor, def.textShadowColor),
    textOutline: o.textOutline === true,
    textOutlineColor: sanitizeColor(o.textOutlineColor, def.textOutlineColor),
    boxShadow: o.boxShadow === true,
    boxShadowColor: sanitizeColor(o.boxShadowColor, def.boxShadowColor),
    boxShadowBlur: clampNum(o.boxShadowBlur, 0, 40, def.boxShadowBlur),
    boxShadowOffsetX: clampNum(o.boxShadowOffsetX, -30, 30, def.boxShadowOffsetX),
    boxShadowOffsetY: clampNum(o.boxShadowOffsetY, -30, 30, def.boxShadowOffsetY),
    vhs: o.vhs === true,
    crt: o.crt === true,
    scanlines: o.scanlines === true,
    chromatic: o.chromatic === true,
    grain: o.grain === true,
    sepia: clampNum(o.sepia, 0, 100, 0),
    vintage: o.vintage === true,
    blur: clampNum(o.blur, 0, 20, 0),
    holographic: o.holographic === true,
    blendMode: VALID_BLENDS.has(o.blendMode as StudioBlendMode) ? (o.blendMode as StudioBlendMode) : 'normal',
    clipShape: VALID_CLIPS.has(o.clipShape as StudioClipShape) ? (o.clipShape as StudioClipShape) : 'none',
    hoverEffect: VALID_HOVERS.has(o.hoverEffect as StudioHoverEffect) ? (o.hoverEffect as StudioHoverEffect) : 'none',
  };
}

export function sanitizeStudioAnimation(raw: unknown): StudioAnimation {
  const def = createDefaultAnimation();
  if (!raw || typeof raw !== 'object') return def;
  const o = raw as Record<string, unknown>;
  return {
    type: VALID_ANIMS.has(o.type as StudioAnimationType) ? (o.type as StudioAnimationType) : 'none',
    trigger: o.trigger === 'hover' ? 'hover' : 'load',
    duration: clampNum(o.duration, 0.25, 20, def.duration),
    delay: clampNum(o.delay, 0, 10, 0),
    direction: o.direction === 'reverse' || o.direction === 'alternate' ? o.direction : 'normal',
    iteration: o.iteration === 'once' ? 'once' : 'infinite',
  };
}

export function sanitizeStudioBackground(raw: unknown): StudioBackground {
  const def = createDefaultBackground();
  if (!raw || typeof raw !== 'object') return def;
  const o = raw as Record<string, unknown>;
  const mode =
    o.mode === 'solid' || o.mode === 'gradient' || o.mode === 'image' || o.mode === 'pattern'
      ? o.mode
      : 'default';
  const gradientColors = Array.isArray(o.gradientColors)
    ? o.gradientColors.slice(0, 5).map((c) => sanitizeColor(c, '#ade8f4'))
    : def.gradientColors;
  if (gradientColors.length < 2) gradientColors.push('#00b4d8');
  return {
    mode,
    color: sanitizeColor(o.color, def.color),
    gradientType: o.gradientType === 'radial' ? 'radial' : 'linear',
    gradientAngle: clampNum(o.gradientAngle, 0, 360, def.gradientAngle),
    gradientColors,
    imageUrl: sanitizeSafeStudioUrl(o.imageUrl),
    patternId: typeof o.patternId === 'string' ? o.patternId.trim().slice(0, 60) : '',
    size: o.size === 'contain' || o.size === 'auto' || o.size === 'tile' ? o.size : 'cover',
    position: typeof o.position === 'string' ? o.position.replace(/[^a-z0-9 %]/gi, '').slice(0, 30) || 'center' : 'center',
    repeat: o.repeat === 'repeat' || o.repeat === 'repeat-x' || o.repeat === 'repeat-y' ? o.repeat : 'no-repeat',
    attachment: o.attachment === 'fixed' ? 'fixed' : 'scroll',
    opacity: clampNum(o.opacity, 0.05, 1, 1),
    overlayTexture: VALID_TEXTURES.has(String(o.overlayTexture))
      ? (o.overlayTexture as StudioBackground['overlayTexture'])
      : 'none',
    overlayOpacity: clampNum(o.overlayOpacity, 0, 1, 0.25),
    headerBg: typeof o.headerBg === 'string' && o.headerBg.trim() ? sanitizeColor(o.headerBg, '') : '',
    mainBg: typeof o.mainBg === 'string' && o.mainBg.trim() ? sanitizeColor(o.mainBg, '') : '',
  };
}

export function sanitizeStudioTypography(raw: unknown): StudioTypography {
  const def = createDefaultTypography();
  if (!raw || typeof raw !== 'object') return def;
  const o = raw as Record<string, unknown>;
  const fw = String(o.fontWeight || 'inherit');
  return {
    fontFamily: sanitizeFontFamily(o.fontFamily),
    customFontName: sanitizeFontFamily(o.customFontName).replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 50),
    customFontUrl: sanitizeSafeStudioUrl(o.customFontUrl),
    fontSize: o.fontSize ? clampNum(o.fontSize, 0, 32, 0) : 0,
    fontWeight:
      fw === '400' || fw === '500' || fw === '600' || fw === '700' ? fw : 'inherit',
    letterSpacing: clampNum(o.letterSpacing, -2, 8, 0),
    lineHeight: o.lineHeight ? clampNum(o.lineHeight, 0, 2.5, 0) : 0,
    textShadowColor: typeof o.textShadowColor === 'string' && o.textShadowColor.trim()
      ? sanitizeColor(o.textShadowColor, '')
      : '',
    textOutline: o.textOutline === true,
    textOutlineColor: sanitizeColor(o.textOutlineColor, def.textOutlineColor),
    gradientText: o.gradientText === true,
    gradientTextStart: sanitizeColor(o.gradientTextStart, def.gradientTextStart),
    gradientTextEnd: sanitizeColor(o.gradientTextEnd, def.gradientTextEnd),
    selectionBg: typeof o.selectionBg === 'string' && o.selectionBg.trim()
      ? sanitizeColor(o.selectionBg, '')
      : '',
    selectionColor: typeof o.selectionColor === 'string' && o.selectionColor.trim()
      ? sanitizeColor(o.selectionColor, '')
      : '',
    cursorDefault: typeof o.cursorDefault === 'string' ? o.cursorDefault.trim().slice(0, 240) : '',
    cursorPointer: typeof o.cursorPointer === 'string' ? o.cursorPointer.trim().slice(0, 240) : '',
  };
}

export function sanitizeStudioElement(raw: unknown): StudioElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : '';
  if (!id) return null;

  const kind: StudioElementKind = VALID_KINDS.has(obj.kind as StudioElementKind)
    ? (obj.kind as StudioElementKind)
    : 'text';

  const align = obj.align === 'center' || obj.align === 'right' ? obj.align : 'left';
  const borderStyle =
    obj.borderStyle === 'none' ||
    obj.borderStyle === 'dashed' ||
    obj.borderStyle === 'dotted' ||
    obj.borderStyle === 'double'
      ? obj.borderStyle
      : 'solid';
  const fontWeight = obj.fontWeight === 'bold' ? 'bold' : 'normal';
  const decorVariant: StudioDecorVariant = VALID_DECORS.has(obj.decorVariant as StudioDecorVariant)
    ? (obj.decorVariant as StudioDecorVariant)
    : 'tape';
  const widgetType: StudioWidgetType = VALID_WIDGETS.has(obj.widgetType as StudioWidgetType)
    ? (obj.widgetType as StudioWidgetType)
    : 'note';

  const links: Array<{ label: string; url: string }> = [];
  if (Array.isArray(obj.links)) {
    for (const item of obj.links.slice(0, 12)) {
      if (!item || typeof item !== 'object') continue;
      const l = item as Record<string, unknown>;
      const label = typeof l.label === 'string' ? l.label.trim().slice(0, 60) : '';
      const url = sanitizeSafeStudioUrl(l.url);
      if (label && url) links.push({ label, url });
    }
  }

  return {
    id,
    kind,
    label: typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : kind,
    x: clampNum(obj.x, -5, 96, 8),
    y: clampNum(obj.y, -5, 96, 12),
    width: clampNum(obj.width, 28, 1200, 220),
    height: obj.height === null || obj.height === '' || obj.height === undefined
      ? null
      : clampNum(obj.height, 20, 900, 120),
    margin: clampNum(obj.margin, 0, 64, 0),
    padding: clampNum(obj.padding, 0, 64, 8),
    align,
    rotation: clampNum(obj.rotation, -180, 180, 0),
    flipX: obj.flipX === true,
    flipY: obj.flipY === true,
    visible: obj.visible !== false,
    locked: obj.locked === true,
    hideOnMobile: obj.hideOnMobile === true,
    positionMode: obj.positionMode === 'viewport' ? 'viewport' : 'page',
    layerRole: obj.layerRole === 'behind-text' ? 'behind-text' : 'front',
    groupId: typeof obj.groupId === 'string' ? obj.groupId.trim().slice(0, 60) : '',
    assetId: typeof obj.assetId === 'string' ? obj.assetId.trim().slice(0, 80) : '',
    linkUrl: sanitizeSafeStudioUrl(obj.linkUrl),
    zIndex: Math.round(clampNum(obj.zIndex, 1, 999, 10)),
    opacity: clampNum(obj.opacity, 0.05, 1, 1),
    borderRadius: clampNum(obj.borderRadius, 0, 64, 0),
    borderWidth: clampNum(obj.borderWidth, 0, 12, borderStyle === 'none' ? 0 : 1),
    bgColor: sanitizeColor(obj.bgColor, 'transparent'),
    textColor: sanitizeColor(obj.textColor, '#023e8a'),
    borderColor: sanitizeColor(obj.borderColor, '#023e8a'),
    borderStyle,
    fontSize: clampNum(obj.fontSize, 10, 64, 13),
    fontWeight,
    content: typeof obj.content === 'string' ? obj.content.slice(0, 5000) : '',
    url: sanitizeSafeStudioUrl(obj.url),
    caption: typeof obj.caption === 'string' ? obj.caption.slice(0, 240) : '',
    customHtml: sanitizeStudioHtml(typeof obj.customHtml === 'string' ? obj.customHtml : ''),
    customCss: sanitizeStudioCss(typeof obj.customCss === 'string' ? obj.customCss : ''),
    decorVariant,
    widgetType,
    links,
    effects: sanitizeStudioEffects(obj.effects),
    animation: sanitizeStudioAnimation(obj.animation),
  };
}

export function sanitizeStudioConfig(raw: unknown): StudioConfig {
  if (!raw || typeof raw !== 'object') return createEmptyStudioConfig();
  const obj = raw as Record<string, unknown>;
  const elements: StudioElement[] = [];
  if (Array.isArray(obj.elements)) {
    for (const el of obj.elements.slice(0, 100)) {
      const clean = sanitizeStudioElement(el);
      if (clean) elements.push(clean);
    }
  }
  return {
    customCss: sanitizeStudioCss(typeof obj.customCss === 'string' ? obj.customCss : ''),
    customHtml: sanitizeStudioHtml(typeof obj.customHtml === 'string' ? obj.customHtml : ''),
    background: sanitizeStudioBackground(obj.background),
    typography: sanitizeStudioTypography(obj.typography),
    elements,
  };
}

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/svg+xml',
  'image/gif',
  'image/webp',
]);

export const ALLOWED_FONT_MIMES = new Set([
  'font/woff2',
  'font/woff',
  'font/ttf',
  'font/otf',
  'application/font-woff2',
  'application/font-woff',
  'application/x-font-ttf',
  'application/x-font-opentype',
  'application/octet-stream',
]);

export const MAX_STUDIO_ASSET_BYTES = 600_000;
