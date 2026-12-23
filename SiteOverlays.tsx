import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { findBuiltInAsset, resolveCursorCss } from './studioAssets.ts';
import {
  buildSandboxedSrcDoc,
  createDefaultBackground,
  createDefaultTypography,
  extractSpotifyEmbedUrl,
  sanitizeSafeStudioUrl,
  sanitizeStudioCss,
} from './studioSanitize.ts';
import type {
  StudioBackground,
  StudioClipShape,
  StudioConfig,
  StudioEffects,
  StudioElement,
  StudioScope,
  StudioTypography,
} from './types.ts';
import { isSafeHttpUrl } from './urls.ts';

function ClockWidget() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="tabular-nums">
      <div className="text-[10px] opacity-70">local time</div>
      <div className="text-base font-bold">
        {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
      </div>
      <div className="text-[10px] opacity-70">
        {now.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
      </div>
    </div>
  );
}

export function computeClipPath(shape: StudioClipShape): string | undefined {
  switch (shape) {
    case 'circle':
      return 'circle(50% at 50% 50%)';
    case 'diamond':
      return 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)';
    case 'hexagon':
      return 'polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0% 50%)';
    case 'heart':
      return 'polygon(50% 92%, 14% 58%, 4% 38%, 8% 20%, 24% 10%, 40% 14%, 50% 26%, 60% 14%, 76% 10%, 92% 20%, 96% 38%, 86% 58%)';
    case 'star':
      return 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)';
    default:
      return undefined;
  }
}

export function computeElementVisualStyle(el: StudioElement): {
  style: CSSProperties;
  classes: string;
} {
  const fx: StudioEffects = el.effects;
  const anim = el.animation;
  const classes: string[] = [];

  if (fx.glitter) classes.push('sug-fx-glitter');
  if (fx.vhs) classes.push('sug-fx-vhs');
  if (fx.crt) classes.push('sug-fx-crt');
  if (fx.scanlines) classes.push('sug-fx-scanlines');
  if (fx.grain) classes.push('sug-fx-grain');
  if (fx.holographic) classes.push('sug-fx-holographic');
  if (fx.hoverEffect && fx.hoverEffect !== 'none') {
    classes.push(`sug-hover-${fx.hoverEffect}`);
  }
  if (fx.clipShape === 'polaroid') classes.push('sug-clip-polaroid');
  if (fx.clipShape === 'stamp') classes.push('sug-clip-stamp');

  const filters: string[] = [];
  if (fx.sepia > 0) filters.push(`sepia(${fx.sepia}%)`);
  if (fx.vintage) filters.push('sepia(35%) contrast(0.9) brightness(1.04) saturate(0.82)');
  if (fx.blur > 0) filters.push(`blur(${fx.blur}px)`);
  if (fx.glow) {
    filters.push(`drop-shadow(0 0 ${Math.max(4, fx.glowStrength)}px ${fx.glowColor})`);
  }
  if (fx.chromatic) {
    filters.push('contrast(1.08)');
  }

  const shadows: string[] = [];
  if (fx.boxShadow) {
    shadows.push(
      `${fx.boxShadowOffsetX}px ${fx.boxShadowOffsetY}px ${fx.boxShadowBlur}px ${fx.boxShadowColor}`
    );
  }
  if (fx.glow && el.bgColor !== 'transparent') {
    shadows.push(`0 0 ${fx.glowStrength}px ${fx.glowColor}`);
  }

  const textShadows: string[] = [];
  if (fx.textShadow) {
    textShadows.push(`2px 2px 0 ${fx.textShadowColor}`);
  }
  if (fx.chromatic) {
    textShadows.push('-2px 0 0 rgba(255, 0, 80, 0.7), 2px 0 0 rgba(0, 229, 255, 0.7)');
  }
  if (fx.textOutline) {
    const c = fx.textOutlineColor;
    textShadows.push(`-1px -1px 0 ${c}, 1px -1px 0 ${c}, -1px 1px 0 ${c}, 1px 1px 0 ${c}`);
  }

  const flipScale = `${el.flipX ? -1 : 1}, ${el.flipY ? -1 : 1}`;
  const animClass =
    anim.type !== 'none'
      ? anim.trigger === 'hover'
        ? `sug-anim-hover-${anim.type}`
        : `sug-anim-${anim.type}`
      : '';
  if (animClass) classes.push(animClass);

  const clipPath = computeClipPath(fx.clipShape);
  const borderRadius =
    fx.clipShape === 'rounded'
      ? Math.max(14, el.borderRadius)
      : fx.clipShape === 'circle'
        ? 999
        : el.borderRadius;

  const style: CSSProperties = {
    width: `${el.width}px`,
    height: el.height ? `${el.height}px` : 'auto',
    margin: `${el.margin}px`,
    padding: fx.clipShape === 'polaroid' ? '8px 8px 22px 8px' : `${el.padding}px`,
    transform: `rotate(${el.rotation}deg) scale(${flipScale})`,
    transformOrigin: 'center center',
    opacity: el.opacity,
    borderRadius: `${borderRadius}px`,
    backgroundColor: fx.clipShape === 'polaroid' && el.bgColor === 'transparent' ? '#ffffff' : el.bgColor,
    color: el.textColor,
    border:
      el.borderStyle === 'none' || el.borderWidth <= 0
        ? 'none'
        : `${el.borderWidth}px ${el.borderStyle} ${el.borderColor}`,
    boxShadow: shadows.length > 0 ? shadows.join(', ') : undefined,
    textShadow: textShadows.length > 0 ? textShadows.join(', ') : undefined,
    filter: filters.length > 0 ? filters.join(' ') : undefined,
    mixBlendMode: fx.blendMode !== 'normal' ? fx.blendMode : undefined,
    clipPath,
    overflow: fx.clipShape === 'none' ? 'visible' : 'hidden',
  };

  if (anim.type !== 'none') {
    style.animationDuration = `${anim.duration}s`;
    style.animationDelay = `${anim.delay}s`;
    style.animationDirection = anim.direction;
    style.animationIterationCount = anim.iteration === 'once' ? 1 : 'infinite';
  }

  return { style, classes: classes.join(' ') };
}

export function resolveBackgroundStyle(bg: StudioBackground): CSSProperties {
  if (bg.mode === 'default') return {};
  if (bg.mode === 'solid') {
    return { backgroundColor: bg.color, backgroundImage: 'none' };
  }
  if (bg.mode === 'gradient') {
    const stops = bg.gradientColors.join(', ');
    const img =
      bg.gradientType === 'radial'
        ? `radial-gradient(circle at center, ${stops})`
        : `linear-gradient(${bg.gradientAngle}deg, ${stops})`;
    return {
      backgroundColor: bg.gradientColors[0] || bg.color,
      backgroundImage: img,
      backgroundAttachment: bg.attachment,
    };
  }
  if (bg.mode === 'pattern') {
    const builtIn = findBuiltInAsset(bg.patternId);
    const patternUrl = builtIn?.url || sanitizeSafeStudioUrl(bg.imageUrl);
    if (!patternUrl) return { backgroundColor: bg.color };
    return {
      backgroundColor: bg.color,
      backgroundImage: `url("${patternUrl}")`,
      backgroundRepeat: 'repeat',
      backgroundSize: bg.size === 'tile' ? 'auto' : bg.size,
      backgroundPosition: bg.position,
      backgroundAttachment: bg.attachment,
    };
  }
  if (bg.mode === 'image') {
    const url = sanitizeSafeStudioUrl(bg.imageUrl);
    if (!url) return { backgroundColor: bg.color };
    return {
      backgroundColor: bg.color,
      backgroundImage: `url("${url}")`,
      backgroundSize: bg.size === 'tile' ? 'auto' : bg.size,
      backgroundPosition: bg.position,
      backgroundRepeat: bg.repeat,
      backgroundAttachment: bg.attachment,
    };
  }
  return {};
}

export function mergeStudioBackground(
  globalBg: StudioBackground | undefined,
  pageBg: StudioBackground | undefined
): StudioBackground {
  const g = globalBg || createDefaultBackground();
  const p = pageBg || createDefaultBackground();
  if (p.mode !== 'default') {
    return {
      ...g,
      ...p,
      overlayTexture: p.overlayTexture !== 'none' ? p.overlayTexture : g.overlayTexture,
      headerBg: p.headerBg || g.headerBg,
      mainBg: p.mainBg || g.mainBg,
    };
  }
  return {
    ...g,
    overlayTexture: p.overlayTexture !== 'none' ? p.overlayTexture : g.overlayTexture,
    headerBg: p.headerBg || g.headerBg,
    mainBg: p.mainBg || g.mainBg,
  };
}

export function mergeStudioTypography(
  globalTypo: StudioTypography | undefined,
  pageTypo: StudioTypography | undefined
): StudioTypography {
  const g = globalTypo || createDefaultTypography();
  const p = pageTypo || createDefaultTypography();
  return {
    fontFamily: p.fontFamily || g.fontFamily,
    customFontName: p.customFontName || g.customFontName,
    customFontUrl: p.customFontUrl || g.customFontUrl,
    fontSize: p.fontSize || g.fontSize,
    fontWeight: p.fontWeight !== 'inherit' ? p.fontWeight : g.fontWeight,
    letterSpacing: p.letterSpacing || g.letterSpacing,
    lineHeight: p.lineHeight || g.lineHeight,
    textShadowColor: p.textShadowColor || g.textShadowColor,
    textOutline: p.textOutline || g.textOutline,
    textOutlineColor: p.textOutline ? p.textOutlineColor : g.textOutlineColor,
    gradientText: p.gradientText || g.gradientText,
    gradientTextStart: p.gradientText ? p.gradientTextStart : g.gradientTextStart,
    gradientTextEnd: p.gradientText ? p.gradientTextEnd : g.gradientTextEnd,
    selectionBg: p.selectionBg || g.selectionBg,
    selectionColor: p.selectionColor || g.selectionColor,
    cursorDefault: p.cursorDefault || g.cursorDefault,
    cursorPointer: p.cursorPointer || g.cursorPointer,
  };
}

function buildTypographyCss(typo: StudioTypography, rootSelector: string): string {
  const lines: string[] = [];
  if (typo.customFontName && typo.customFontUrl) {
    const safeUrl = sanitizeSafeStudioUrl(typo.customFontUrl);
    if (safeUrl) {
      lines.push(
        `@font-face { font-family: "${typo.customFontName}"; src: url("${safeUrl}"); font-display: swap; }`
      );
    }
  }

  const rootDecls: string[] = [];
  if (typo.customFontName && typo.customFontUrl) {
    rootDecls.push(`font-family: "${typo.customFontName}", ui-monospace, monospace !important;`);
  } else if (typo.fontFamily) {
    rootDecls.push(`font-family: ${typo.fontFamily} !important;`);
  }
  if (typo.fontSize > 0) rootDecls.push(`font-size: ${typo.fontSize}px;`);
  if (typo.fontWeight !== 'inherit') rootDecls.push(`font-weight: ${typo.fontWeight};`);
  if (typo.letterSpacing !== 0) rootDecls.push(`letter-spacing: ${typo.letterSpacing}px;`);
  if (typo.lineHeight > 0) rootDecls.push(`line-height: ${typo.lineHeight};`);
  if (typo.textShadowColor) rootDecls.push(`text-shadow: 1px 1px 0 ${typo.textShadowColor};`);
  if (typo.textOutline) {
    const c = typo.textOutlineColor;
    rootDecls.push(
      `text-shadow: -1px -1px 0 ${c}, 1px -1px 0 ${c}, -1px 1px 0 ${c}, 1px 1px 0 ${c};`
    );
  }
  const curDef = typo.cursorDefault ? resolveCursorCss(typo.cursorDefault, 'auto') : '';
  if (curDef) rootDecls.push(`cursor: ${curDef};`);

  if (rootDecls.length > 0) {
    lines.push(`${rootSelector} { ${rootDecls.join(' ')} }`);
  }

  const curPtr = typo.cursorPointer ? resolveCursorCss(typo.cursorPointer, 'pointer') : '';
  if (curPtr) {
    lines.push(`${rootSelector} a, ${rootSelector} button, ${rootSelector} [role="button"] { cursor: ${curPtr}; }`);
  }

  if (typo.gradientText) {
    lines.push(
      `${rootSelector} h1, ${rootSelector} h2 { background: linear-gradient(90deg, ${typo.gradientTextStart}, ${typo.gradientTextEnd}); -webkit-background-clip: text; background-clip: text; color: transparent !important; }`
    );
  }

  if (typo.selectionBg || typo.selectionColor) {
    const sel: string[] = [];
    if (typo.selectionBg) sel.push(`background: ${typo.selectionBg};`);
    if (typo.selectionColor) sel.push(`color: ${typo.selectionColor};`);
    lines.push(`${rootSelector} ::selection { ${sel.join(' ')} }`);
  }

  return lines.join('\n');
}

function buildSectionBgCss(bg: StudioBackground, rootSelector: string): string {
  const lines: string[] = [];
  if (bg.headerBg) {
    lines.push(`${rootSelector} header { background-color: ${bg.headerBg} !important; }`);
  }
  if (bg.mainBg) {
    lines.push(`${rootSelector} main { background-color: ${bg.mainBg} !important; }`);
  }
  return lines.join('\n');
}

export function StudioElementView({ element }: { element: StudioElement }) {
  const isSafeUrl = (raw: string) => Boolean(sanitizeSafeStudioUrl(raw));

  if (element.kind === 'text') {
    return (
      <div
        className="whitespace-pre-wrap break-words leading-relaxed"
        style={{
          fontSize: `${element.fontSize}px`,
          fontWeight: element.fontWeight,
          textAlign: element.align,
        }}
      >
        {element.content || 'Double-click or edit text in inspector'}
      </div>
    );
  }

  if (element.kind === 'image' || element.kind === 'gif' || element.kind === 'graphic') {
    const builtIn = element.assetId ? findBuiltInAsset(element.assetId) : undefined;
    const src = builtIn?.url || element.url;
    if (!isSafeUrl(src)) {
      return (
        <div className="flex min-h-[56px] items-center justify-center border border-dashed border-[#023e8a]/50 p-3 text-[11px] opacity-75">
          [{element.kind}: choose graphic or URL]
        </div>
      );
    }
    return (
      <figure className="m-0">
        <img
          src={src}
          alt={element.caption || element.label}
          referrerPolicy="no-referrer"
          loading="lazy"
          draggable={false}
          className={`block h-auto w-full object-contain ${
            builtIn?.category === 'pixel' || builtIn?.category === 'badges' || builtIn?.category === 'icons'
              ? 'pixelated'
              : ''
          }`}
        />
        {element.caption && (
          <figcaption className="mt-1 text-[10px] opacity-80" style={{ textAlign: element.align }}>
            {element.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (element.kind === 'sticker') {
    const builtIn = element.assetId ? findBuiltInAsset(element.assetId) : undefined;
    const src = builtIn?.url || element.url;
    if (isSafeUrl(src)) {
      return (
        <img
          src={src}
          alt={element.label}
          referrerPolicy="no-referrer"
          draggable={false}
          className="pixelated mx-auto block h-auto w-full object-contain"
        />
      );
    }
    return (
      <div
        className="select-none leading-none font-bold"
        style={{ fontSize: `${Math.max(18, element.fontSize * 1.6)}px`, textAlign: element.align }}
      >
        {element.content || 'STAR'}
      </div>
    );
  }

  if (element.kind === 'html') {
    return (
      <iframe
        title={element.label || 'Custom HTML embed'}
        sandbox=""
        srcDoc={buildSandboxedSrcDoc(element.customHtml, element.customCss)}
        className="block w-full border-0 bg-transparent"
        style={{ height: element.height ? `${Math.max(40, element.height - element.padding * 2)}px` : '140px' }}
      />
    );
  }

  if (element.kind === 'spotify') {
    const embedUrl = extractSpotifyEmbedUrl(element.url);
    if (!embedUrl) {
      return (
        <div className="border border-dashed border-[#023e8a]/50 p-3 text-center text-[11px] opacity-75">
          [paste a Spotify playlist, album, or track URL]
        </div>
      );
    }
    return (
      <iframe
        title={element.label || 'Spotify Embed'}
        src={embedUrl}
        width="100%"
        height={element.height && element.height >= 152 ? element.height : 80}
        frameBorder="0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
        className="block w-full"
      />
    );
  }

  if (element.kind === 'decor') {
    if (element.decorVariant === 'divider') {
      return (
        <div className="py-1 text-center tracking-widest opacity-85" style={{ fontSize: `${element.fontSize}px` }}>
          {element.content || '+ - - - - + - - - - +'}
        </div>
      );
    }
    if (element.decorVariant === 'ribbon') {
      return (
        <div
          className="px-2 py-1 font-bold tracking-wide"
          style={{ fontSize: `${element.fontSize}px`, textAlign: element.align }}
        >
          {element.content || 'WELCOME TO SUGUMWAH'}
        </div>
      );
    }
    if (element.decorVariant === 'stars') {
      return (
        <div
          className="tracking-widest"
          style={{ fontSize: `${element.fontSize + 2}px`, textAlign: element.align }}
        >
          {element.content || '*  +  *  +  *'}
        </div>
      );
    }
    if (element.decorVariant === 'frame') {
      return (
        <div className="flex min-h-[48px] items-center justify-center p-2 text-[11px]" style={{ textAlign: element.align }}>
          {element.content || ''}
        </div>
      );
    }
    return (
      <div
        className="flex min-h-[26px] items-center justify-center text-[10px] tracking-wider opacity-85"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-45deg, transparent, transparent 6px, rgba(255,255,255,0.4) 6px, rgba(255,255,255,0.4) 10px)',
        }}
      >
        {element.content || ''}
      </div>
    );
  }

  if (element.widgetType === 'clock') {
    return <ClockWidget />;
  }
  if (element.widgetType === 'mood') {
    return (
      <div style={{ textAlign: element.align }}>
        <div className="text-[10px] opacity-65">current mood</div>
        <div className="mt-0.5 font-bold" style={{ fontSize: `${element.fontSize}px` }}>
          {element.content || 'calm and nostalgic'}
        </div>
      </div>
    );
  }
  if (element.widgetType === 'stamp') {
    return (
      <div className="text-center font-bold tracking-wider" style={{ fontSize: `${element.fontSize}px` }}>
        {element.content || 'MADE WITH LOVE'}
      </div>
    );
  }
  if (element.widgetType === 'links') {
    return (
      <div style={{ textAlign: element.align }}>
        <div className="mb-1.5 text-[10px] font-bold opacity-75">{element.content || 'links'}</div>
        {element.links.length === 0 ? (
          <div className="text-[10px] opacity-60">Add links in inspector</div>
        ) : (
          <ul className="space-y-1">
            {element.links.map((l, idx) => (
              <li key={idx}>
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:opacity-75"
                  style={{ fontSize: `${element.fontSize}px` }}
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div style={{ textAlign: element.align }}>
      <div className="mb-1 text-[10px] font-bold opacity-75">{element.label || 'note'}</div>
      <div className="whitespace-pre-wrap leading-relaxed" style={{ fontSize: `${element.fontSize}px` }}>
        {element.content || 'Write a quick pinned note here.'}
      </div>
    </div>
  );
}

interface SiteOverlaysProps {
  scope: Exclude<StudioScope, 'global'>;
  configs: Record<StudioScope, StudioConfig> | null;
  previewMode?: boolean;
  rootSelector?: string;
  selectedIds?: string[];
  onElementPointerDown?: (el: StudioElement, e: ReactPointerEvent<HTMLDivElement>) => void;
  onElementResizePointerDown?: (el: StudioElement, e: ReactPointerEvent<HTMLDivElement>) => void;
  onElementContextMenu?: (el: StudioElement, e: ReactMouseEvent<HTMLDivElement>) => void;
}

export default function SiteOverlays({
  scope,
  configs,
  previewMode = false,
  rootSelector = '.sugumwah-site-root',
  selectedIds = [],
  onElementPointerDown,
  onElementResizePointerDown,
  onElementContextMenu,
}: SiteOverlaysProps) {
  const globalCfg = configs?.global;
  const pageCfg = configs?.[scope];

  const mergedBg = useMemo(
    () => mergeStudioBackground(globalCfg?.background, pageCfg?.background),
    [globalCfg?.background, pageCfg?.background]
  );

  const mergedTypo = useMemo(
    () => mergeStudioTypography(globalCfg?.typography, pageCfg?.typography),
    [globalCfg?.typography, pageCfg?.typography]
  );

  if (!configs) return null;

  const combinedCss = [
    globalCfg?.customCss ? sanitizeStudioCss(globalCfg.customCss) : '',
    pageCfg?.customCss ? sanitizeStudioCss(pageCfg.customCss) : '',
    buildTypographyCss(mergedTypo, rootSelector),
    buildSectionBgCss(mergedBg, rootSelector),
  ]
    .filter(Boolean)
    .join('\n');

  const combinedHtml = [globalCfg?.customHtml || '', pageCfg?.customHtml || '']
    .filter((h) => h.trim().length > 0)
    .join('\n');

  const allElements = [
    ...(globalCfg?.elements || []),
    ...(pageCfg?.elements || []),
  ];

  const visibleElements = allElements
    .filter((el) => el.visible)
    .sort((a, b) => a.zIndex - b.zIndex);

  const bgStyle = resolveBackgroundStyle(mergedBg);
  const hasCustomBg = mergedBg.mode !== 'default';
  const hasOverlayTexture = mergedBg.overlayTexture !== 'none';

  const renderElementNode = (el: StudioElement) => {
    const { style, classes } = computeElementVisualStyle(el);
    const isSelected = previewMode && selectedIds.includes(el.id);
    const layerZ = el.layerRole === 'behind-text' ? Math.max(1, Math.min(5, el.zIndex)) : el.zIndex + 20;
    const posClass = el.positionMode === 'viewport' && !previewMode ? 'fixed' : 'absolute';
    const mobileHideClass = el.hideOnMobile ? 'hidden sm:block' : '';
    const canLink = !previewMode && el.linkUrl && isSafeHttpUrl(el.linkUrl);

    const inner = <StudioElementView element={el} />;
    const wrappedContent = canLink ? (
      <a
        href={el.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block h-full w-full"
      >
        {inner}
      </a>
    ) : (
      inner
    );

    return (
      <div
        key={el.id}
        data-studio-element-id={el.id}
        onPointerDown={
          previewMode && onElementPointerDown
            ? (e) => {
                e.stopPropagation();
                onElementPointerDown(el, e);
              }
            : undefined
        }
        onContextMenu={
          previewMode && onElementContextMenu
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                onElementContextMenu(el, e);
              }
            : undefined
        }
        className={`${posClass} ${mobileHideClass} ${
          previewMode ? 'pointer-events-auto select-none' : canLink || el.kind === 'html' || el.kind === 'spotify' || el.kind === 'widget' ? 'pointer-events-auto' : 'pointer-events-none'
        } ${isSelected ? 'outline-2 outline-dashed outline-[#00b4d8]' : ''} ${classes}`}
        style={{
          left: `${el.x}%`,
          top: `${el.y}%`,
          zIndex: layerZ,
          maxWidth: previewMode ? 'none' : '94vw',
          cursor: previewMode ? (el.locked ? 'not-allowed' : 'move') : undefined,
          ...style,
        }}
      >
        {wrappedContent}
        {previewMode && isSelected && !el.locked && onElementResizePointerDown && (
          <div
            role="presentation"
            title="Drag to resize"
            onPointerDown={(e) => {
              e.stopPropagation();
              onElementResizePointerDown(el, e);
            }}
            className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize border-2 border-[#023e8a] bg-[#00b4d8]"
          />
        )}
      </div>
    );
  };

  return (
    <>
      {combinedCss && <style data-sugumwah-studio-css="">{combinedCss}</style>}

      {hasCustomBg && (
        <div
          aria-hidden="true"
          className={`pointer-events-none ${previewMode ? 'absolute' : 'fixed'} inset-0 z-0`}
          style={{ ...bgStyle, opacity: mergedBg.opacity }}
        />
      )}

      {hasOverlayTexture && (
        <div
          aria-hidden="true"
          className={`pointer-events-none ${previewMode ? 'absolute' : 'fixed'} inset-0 z-[2] sug-bg-overlay-${mergedBg.overlayTexture}`}
          style={{ opacity: mergedBg.overlayOpacity }}
        />
      )}

      {/* Behind-text layer */}
      {visibleElements.some((el) => el.layerRole === 'behind-text') && (
        <div
          className={`pointer-events-none ${previewMode ? 'absolute' : 'fixed'} inset-0 z-[5] overflow-hidden`}
          aria-hidden={!previewMode}
        >
          {visibleElements
            .filter((el) => el.layerRole === 'behind-text')
            .map(renderElementNode)}
        </div>
      )}

      {/* Foreground decoration layer */}
      {visibleElements.some((el) => el.layerRole !== 'behind-text') && (
        <div
          className={`pointer-events-none ${previewMode ? 'absolute' : 'fixed'} inset-0 z-20 overflow-hidden`}
          aria-label="Custom site decorations"
        >
          {visibleElements
            .filter((el) => el.layerRole !== 'behind-text')
            .map(renderElementNode)}
        </div>
      )}

      {/* Sandboxed page-level custom HTML block */}
      {combinedHtml && (
        <div className="relative z-10 mx-auto mt-6 max-w-5xl px-4 pb-6">
          <iframe
            title="Custom Page HTML"
            sandbox=""
            srcDoc={buildSandboxedSrcDoc(combinedHtml, combinedCss)}
            className="block min-h-[84px] w-full border border-[#023e8a]/30 bg-transparent"
            height={130}
          />
        </div>
      )}
    </>
  );
}
