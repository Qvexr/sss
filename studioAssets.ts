/**
 * Built-in Sugumwah Graphics Library.
 * Every graphic, badge, frame, divider, pattern, texture, and cursor is a real
 * hand-crafted inline SVG data URI (crisp pixel art or vector) with zero emoji placeholders.
 */

export type BuiltInCategory =
  | 'pixel'
  | 'glitter'
  | 'badges'
  | 'icons'
  | 'dividers'
  | 'frames'
  | 'patterns'
  | 'textures'
  | 'y2k'
  | 'cursors';

export interface BuiltInAsset {
  id: string;
  name: string;
  category: BuiltInCategory;
  tags: string[];
  url: string;
  defaultWidth: number;
  defaultHeight?: number | null;
  pixelated?: boolean;
  isPattern?: boolean;
  patternSize?: string;
  isCursor?: boolean;
  hotspot?: string;
}

export const BUILT_IN_CATEGORIES: Array<{ id: BuiltInCategory | 'all' | 'uploads' | 'favorites' | 'presets'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'uploads', label: 'Uploads' },
  { id: 'presets', label: 'Presets' },
  { id: 'pixel', label: 'Pixel Art' },
  { id: 'glitter', label: 'Glitter' },
  { id: 'badges', label: '88x31 Badges' },
  { id: 'icons', label: 'Retro Icons' },
  { id: 'dividers', label: 'Dividers' },
  { id: 'frames', label: 'Frames' },
  { id: 'patterns', label: 'Patterns' },
  { id: 'textures', label: 'Textures' },
  { id: 'y2k', label: 'Y2K & Chrome' },
  { id: 'cursors', label: 'Cursors' },
];

function svgUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

/** Builds a crisp pixel-art SVG from a character grid and color map. */
function pixelGrid(rows: string[], palette: Record<string, string>): string {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const rects: string[] = [];
  for (let y = 0; y < h; y += 1) {
    const row = rows[y];
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) continue;
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>`);
    }
  }
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${rects.join('')}</svg>`
  );
}

export const BUILT_IN_ASSETS: BuiltInAsset[] = [
  /* ============ PIXEL ART & PETS ============ */
  {
    id: 'pet-arlene',
    name: 'Arlene (sugupa cat)',
    category: 'pixel',
    tags: ['cat', 'arlene', 'sugupa', 'pet', 'pixel'],
    url: '/assets/aistudio/pixel_cat_32945147.png',
    defaultWidth: 110,
    pixelated: true,
  },
  {
    id: 'pet-tiki',
    name: 'Tiki (suguma dog)',
    category: 'pixel',
    tags: ['dog', 'tiki', 'suguma', 'pet', 'pixel'],
    url: '/assets/aistudio/pixel_dog_5996eda2.png',
    defaultWidth: 110,
    pixelated: true,
  },
  {
    id: 'px-heart-cyan',
    name: 'Pixel Heart Aqua',
    category: 'pixel',
    tags: ['heart', 'love', 'aqua', 'blue', 'pixel'],
    url: pixelGrid(
      [
        '..KKK.KKK..',
        '.KAAAKAAAK.',
        'KAWAAAAAAA.',
        'KAWAAAAAAAK',
        'KAAABBBBBBK',
        '.KBBBBBBBK.',
        '..KBBBBBK..',
        '...KBBBK...',
        '....KBK....',
        '.....K.....',
      ],
      { K: '#023e8a', A: '#00b4d8', B: '#0096c7', W: '#ffffff' }
    ),
    defaultWidth: 68,
    pixelated: true,
  },
  {
    id: 'px-heart-pink',
    name: 'Pixel Heart Rose',
    category: 'pixel',
    tags: ['heart', 'love', 'pink', 'rose', 'pixel'],
    url: pixelGrid(
      [
        '..KKK.KKK..',
        '.KPPPKPPPK.',
        'KPWPPPPPPPK',
        'KPPPPPPPPPK',
        'KPPPRRRRRPK',
        '.KPRRRRRPK.',
        '..KRRRRRK..',
        '...KRRRK...',
        '....KRK....',
        '.....K.....',
      ],
      { K: '#4a1026', P: '#ff7597', R: '#e6396e', W: '#ffffff' }
    ),
    defaultWidth: 68,
    pixelated: true,
  },
  {
    id: 'px-star',
    name: 'Pixel Star',
    category: 'pixel',
    tags: ['star', 'sparkle', 'yellow', 'pixel'],
    url: pixelGrid(
      [
        '.....K.....',
        '....KYK....',
        '....KYK....',
        'KKK.KWK.KKK',
        '.KYYYYYYYK.',
        '..KYYYYYK..',
        '..KYYGYYK..',
        '.KYGK.KGYK.',
        '.KKK...KKK.',
      ],
      { K: '#023e8a', Y: '#ffd166', G: '#f4a261', W: '#fff9d6' }
    ),
    defaultWidth: 64,
    pixelated: true,
  },
  {
    id: 'px-daisy',
    name: 'Pixel Daisy',
    category: 'pixel',
    tags: ['flower', 'daisy', 'plant', 'pixel'],
    url: pixelGrid(
      [
        '...KK.KK...',
        '..KWWKWWK..',
        '.KWWWWWWWK.',
        'KWWWKYYKWWK',
        'KWWKYYYYKWW',
        'KWWWKYYKWWK',
        '.KWWWWWWWK.',
        '..KWWGWWK..',
        '....KGK....',
        '..KKKGKKK..',
        '..KLLGLLK..',
        '...KKGKK...',
      ],
      { K: '#023e8a', W: '#ffffff', Y: '#ffd166', G: '#52b788', L: '#74c69d' }
    ),
    defaultWidth: 64,
    pixelated: true,
  },
  {
    id: 'px-cherry',
    name: 'Pixel Cherries',
    category: 'pixel',
    tags: ['cherry', 'fruit', 'cute', 'pixel'],
    url: pixelGrid(
      [
        '......KKKK..',
        '....KKGGLLK.',
        '...KGG..KKK.',
        '..KG...KG...',
        '.KKK...KKK..',
        'KRWKK.KRWKK.',
        'KRRRK.KRRRK.',
        'KRRRK.KRRRK.',
        '.KKK...KKK..',
      ],
      { K: '#023e8a', G: '#40916c', L: '#74c69d', R: '#d62828', W: '#ffd6d6' }
    ),
    defaultWidth: 68,
    pixelated: true,
  },
  {
    id: 'px-floppy',
    name: 'Pixel Floppy Disk',
    category: 'pixel',
    tags: ['floppy', 'retro', 'computer', 'save', 'pixel'],
    url: pixelGrid(
      [
        'KKKKKKKKKK.',
        'KBSSSSSSBBK',
        'KBSSKKSSBBK',
        'KBSSSSSSBBK',
        'KBBBBBBBBBK',
        'KBWWWWWWWBK',
        'KBWLLLLLWBK',
        'KBWWWWWWWBK',
        'KBWLLLLLWBK',
        'KKKKKKKKKKK',
      ],
      { K: '#023e8a', B: '#00b4d8', S: '#ade8f4', W: '#ffffff', L: '#90e0ef' }
    ),
    defaultWidth: 64,
    pixelated: true,
  },
  {
    id: 'px-cassette',
    name: 'Pixel Cassette Tape',
    category: 'pixel',
    tags: ['music', 'cassette', 'tape', 'audio', 'pixel'],
    url: pixelGrid(
      [
        'KKKKKKKKKKKKKK',
        'KCCCCCCCCCCCCK',
        'KCWWWWWWWWWWCK',
        'KCWKKWWWWKKWCK',
        'KCWKAKWWKAKWCK',
        'KCWKKWWWWKKWCK',
        'KCBBBBBBBBBBCK',
        'KCKKCCCCCCKKCK',
        'KKKKKKKKKKKKKK',
      ],
      { K: '#023e8a', C: '#48cae4', W: '#f2fbfe', A: '#023e8a', B: '#0077b6' }
    ),
    defaultWidth: 96,
    pixelated: true,
  },
  {
    id: 'px-camera',
    name: 'Pixel Digicam',
    category: 'pixel',
    tags: ['camera', 'digicam', 'photo', 'pixel'],
    url: pixelGrid(
      [
        '....KKKK......',
        '..KKSSSSKK.KK.',
        'KKKKKKKKKKKKKK',
        'KSSSKKKKSSSSAK',
        'KSSKBBBBKSSSSK',
        'KSSKBWWBKSSSSK',
        'KSSKBBBBKSSSSK',
        'KSSSKKKKSSSSSK',
        'KKKKKKKKKKKKKK',
      ],
      { K: '#023e8a', S: '#ade8f4', B: '#00b4d8', W: '#ffffff', A: '#ff6b6b' }
    ),
    defaultWidth: 88,
    pixelated: true,
  },
  {
    id: 'px-cloud',
    name: 'Pixel Cloud',
    category: 'pixel',
    tags: ['cloud', 'sky', 'blue', 'pixel'],
    url: pixelGrid(
      [
        '....KKKKKK....',
        '...KWWWWWWK...',
        '.KKWWSSSSWWKK.',
        'KWWWWWWWWWWWWK',
        'KWSSWWWWWWSSWK',
        'KSSSWWWWWWWSSK',
        '.KKKKKKKKKKKK.',
      ],
      { K: '#023e8a', W: '#ffffff', S: '#ade8f4' }
    ),
    defaultWidth: 96,
    pixelated: true,
  },
  {
    id: 'px-moon',
    name: 'Pixel Crescent Moon',
    category: 'pixel',
    tags: ['moon', 'night', 'star', 'pixel'],
    url: pixelGrid(
      [
        '....KKKK...',
        '..KKYYYYK..',
        '.KYYYKKK...',
        '.KYYK......',
        'KYYYK..S...',
        'KYYYK.SSS..',
        '.KYYK..S...',
        '.KYYYKKK...',
        '..KKYYYYKK.',
        '....KKKKKK.',
      ],
      { K: '#023e8a', Y: '#ade8f4', S: '#00b4d8' }
    ),
    defaultWidth: 68,
    pixelated: true,
  },
  {
    id: 'px-mug',
    name: 'Pixel Tea Mug',
    category: 'pixel',
    tags: ['mug', 'tea', 'coffee', 'furniture', 'object', 'pixel'],
    url: pixelGrid(
      [
        '..S...S...',
        '...S...S..',
        '.KKKKKKK..',
        'KBBBBBBBK.',
        'KWBBBBBWKK',
        'KBBBBBBKBK',
        'KBBBBBBKK.',
        '.KKKKKKK..',
      ],
      { K: '#023e8a', B: '#ade8f4', W: '#ffffff', S: '#00b4d8' }
    ),
    defaultWidth: 68,
    pixelated: true,
  },
  {
    id: 'px-computer',
    name: 'Pixel CRT PC',
    category: 'pixel',
    tags: ['computer', 'crt', 'retro', 'object', 'pixel'],
    url: pixelGrid(
      [
        '.KKKKKKKKKK.',
        'KSSSSSSSSSSK',
        'KSBBBBBBBBSK',
        'KSBWBBBBBBSK',
        'KSBBBBBBBBSK',
        'KSBWWWWBBBSK',
        'KSSSSSSSSSSK',
        '.KKKKKKKKKK.',
        '...KSSSSK...',
        '.KKKKKKKKKK.',
      ],
      { K: '#023e8a', S: '#d9f2fa', B: '#0077b6', W: '#ade8f4' }
    ),
    defaultWidth: 86,
    pixelated: true,
  },
  {
    id: 'px-butterfly',
    name: 'Pixel Butterfly',
    category: 'pixel',
    tags: ['butterfly', 'animal', 'aqua', 'y2k', 'pixel'],
    url: pixelGrid(
      [
        '.KKK...K...KKK.',
        'KAAAK.K.K.KAAAK',
        'KAWAAK.K.KAAWAK',
        'KAAAAK.K.KAAAAK',
        '.KKKKK.K.KKKKK.',
        '.KSSSK.K.KSSSK.',
        '.KSSAK.K.KASSK.',
        '..KKK.....KKK..',
      ],
      { K: '#023e8a', A: '#00b4d8', S: '#ade8f4', W: '#ffffff' }
    ),
    defaultWidth: 84,
    pixelated: true,
  },
  {
    id: 'px-music-note',
    name: 'Pixel Music Note',
    category: 'pixel',
    tags: ['music', 'note', 'audio', 'pixel'],
    url: pixelGrid(
      [
        '....KKKKKK',
        '....KAAAAK',
        '....KAKKAK',
        '....KA..KA',
        '....KA..KA',
        '.KKKKA.KKA',
        'KAAAAKKA..',
        'KAAAAKKA..',
        '.KKKK.K...',
      ],
      { K: '#023e8a', A: '#00b4d8' }
    ),
    defaultWidth: 64,
    pixelated: true,
  },

  /* ============ GLITTER & SPARKLE ============ */
  {
    id: 'gl-twinkle-cluster',
    name: 'Twinkle Cluster',
    category: 'glitter',
    tags: ['glitter', 'sparkle', 'twinkle', 'animated'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">
        <path d="M30 8 L34 26 L52 30 L34 34 L30 52 L26 34 L8 30 L26 26 Z" fill="#00b4d8" stroke="#023e8a" stroke-width="2">
          <animate attributeName="opacity" values="1;0.35;1" dur="1.4s" repeatCount="indefinite"/>
        </path>
        <path d="M84 18 L87 31 L100 34 L87 37 L84 50 L81 37 L68 34 L81 31 Z" fill="#ade8f4" stroke="#023e8a" stroke-width="1.8">
          <animate attributeName="opacity" values="0.35;1;0.35" dur="1.1s" repeatCount="indefinite"/>
        </path>
        <path d="M62 46 L64 56 L74 58 L64 60 L62 70 L60 60 L50 58 L60 56 Z" fill="#ffffff" stroke="#023e8a" stroke-width="1.5">
          <animate attributeName="opacity" values="0.9;0.2;0.9" dur="1.7s" repeatCount="indefinite"/>
        </path>
      </svg>`
    ),
    defaultWidth: 120,
  },
  {
    id: 'gl-four-point',
    name: 'Sparkle Star Crisp',
    category: 'glitter',
    tags: ['glitter', 'sparkle', 'star'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <path d="M32 2 L38 26 L62 32 L38 38 L32 62 L26 38 L2 32 L26 26 Z" fill="#ade8f4" stroke="#023e8a" stroke-width="2"/>
        <circle cx="32" cy="32" r="5" fill="#ffffff"/>
      </svg>`
    ),
    defaultWidth: 56,
  },
  {
    id: 'gl-shimmer-dots',
    name: 'Animated Glitter Strip',
    category: 'glitter',
    tags: ['glitter', 'shimmer', 'animated', 'bar'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 26">
        <rect x="0" y="0" width="220" height="26" fill="none"/>
        <g fill="#00b4d8">
          <rect x="8" y="10" width="6" height="6"><animate attributeName="opacity" values="1;0.2;1" dur="0.9s" repeatCount="indefinite"/></rect>
          <rect x="34" y="4" width="5" height="5" fill="#ade8f4"><animate attributeName="opacity" values="0.3;1;0.3" dur="1.2s" repeatCount="indefinite"/></rect>
          <rect x="64" y="14" width="6" height="6" fill="#023e8a"><animate attributeName="opacity" values="1;0.1;1" dur="1.1s" repeatCount="indefinite"/></rect>
          <rect x="96" y="6" width="7" height="7"><animate attributeName="opacity" values="0.2;1;0.2" dur="0.8s" repeatCount="indefinite"/></rect>
          <rect x="130" y="13" width="5" height="5" fill="#ade8f4"><animate attributeName="opacity" values="1;0.3;1" dur="1.4s" repeatCount="indefinite"/></rect>
          <rect x="162" y="5" width="6" height="6" fill="#023e8a"><animate attributeName="opacity" values="0.2;1;0.2" dur="1s" repeatCount="indefinite"/></rect>
          <rect x="196" y="11" width="6" height="6"><animate attributeName="opacity" values="1;0.2;1" dur="1.3s" repeatCount="indefinite"/></rect>
        </g>
      </svg>`
    ),
    defaultWidth: 220,
  },

  /* ============ 88x31 RETRO WEB BUTTONS ============ */
  ...[
    { id: 'btn-sugumwah', label: 'SUGUMWAH', sub: 'ARCHIVE', bg: '#023e8a', fg: '#ade8f4', bar: '#00b4d8' },
    { id: 'btn-love', label: 'MADE WITH', sub: 'LOVE', bg: '#ade8f4', fg: '#023e8a', bar: '#00b4d8' },
    { id: 'btn-digicam', label: 'DIGICAM', sub: 'CLUB', bg: '#00b4d8', fg: '#023e8a', bar: '#ffffff' },
    { id: 'btn-2am', label: 'BEST VIEWED', sub: 'AT 2 AM', bg: '#023e8a', fg: '#ffffff', bar: '#ade8f4' },
    { id: 'btn-pixel', label: 'PIXEL', sub: 'ZONE', bg: '#f2fbfe', fg: '#023e8a', bar: '#00b4d8' },
    { id: 'btn-ocean', label: 'NO ADS', sub: 'JUST US', bg: '#0077b6', fg: '#ffffff', bar: '#ade8f4' },
  ].map((b): BuiltInAsset => ({
    id: b.id,
    name: `88x31 ${b.label} ${b.sub}`,
    category: 'badges',
    tags: ['88x31', 'button', 'badge', 'retro', b.label.toLowerCase()],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="31" viewBox="0 0 88 31" shape-rendering="crispEdges">
        <rect x="0" y="0" width="88" height="31" fill="${b.bg}"/>
        <rect x="0" y="0" width="88" height="1" fill="#ffffff" opacity="0.6"/>
        <rect x="0" y="0" width="1" height="31" fill="#ffffff" opacity="0.6"/>
        <rect x="0" y="30" width="88" height="1" fill="#023e8a"/>
        <rect x="87" y="0" width="1" height="31" fill="#023e8a"/>
        <rect x="4" y="4" width="6" height="23" fill="${b.bar}"/>
        <text x="15" y="13" font-family="monospace" font-size="8" font-weight="700" fill="${b.fg}">${b.label}</text>
        <text x="15" y="24" font-family="monospace" font-size="9" font-weight="700" fill="${b.fg}">${b.sub}</text>
      </svg>`
    ),
    defaultWidth: 132,
    pixelated: true,
  })),

  /* ============ VINTAGE WEB ICONS ============ */
  {
    id: 'ico-mail',
    name: 'Vintage Mail Envelope',
    category: 'icons',
    tags: ['icon', 'mail', 'message', 'envelope', 'retro'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 36" shape-rendering="crispEdges">
        <rect x="2" y="2" width="44" height="32" fill="#f2fbfe" stroke="#023e8a" stroke-width="3"/>
        <path d="M4 5 L24 21 L44 5" fill="none" stroke="#00b4d8" stroke-width="3"/>
        <path d="M4 31 L16 17 M44 31 L32 17" fill="none" stroke="#023e8a" stroke-width="2"/>
      </svg>`
    ),
    defaultWidth: 56,
    pixelated: true,
  },
  {
    id: 'ico-folder',
    name: 'Classic Folder',
    category: 'icons',
    tags: ['icon', 'folder', 'files', 'retro'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 40" shape-rendering="crispEdges">
        <path d="M2 8 H18 L22 13 H46 V36 H2 Z" fill="#ade8f4" stroke="#023e8a" stroke-width="3"/>
        <rect x="5" y="16" width="38" height="4" fill="#00b4d8"/>
      </svg>`
    ),
    defaultWidth: 56,
    pixelated: true,
  },
  {
    id: 'ico-cd',
    name: 'CD-ROM Disc',
    category: 'icons',
    tags: ['icon', 'cd', 'music', 'disc', 'y2k'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="21" fill="#ade8f4" stroke="#023e8a" stroke-width="2.5"/>
        <path d="M24 3 L34 24 L24 45 L14 24 Z" fill="#00b4d8" opacity="0.45"/>
        <path d="M3 24 L24 14 L45 24 L24 34 Z" fill="#ffffff" opacity="0.55"/>
        <circle cx="24" cy="24" r="7" fill="#f2fbfe" stroke="#023e8a" stroke-width="2"/>
      </svg>`
    ),
    defaultWidth: 64,
  },
  {
    id: 'ico-home',
    name: 'Pixel Home House',
    category: 'icons',
    tags: ['icon', 'home', 'house', 'retro'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 44" shape-rendering="crispEdges">
        <polygon points="24,4 4,22 44,22" fill="#00b4d8" stroke="#023e8a" stroke-width="3"/>
        <rect x="10" y="22" width="28" height="18" fill="#ffffff" stroke="#023e8a" stroke-width="3"/>
        <rect x="20" y="28" width="8" height="12" fill="#023e8a"/>
      </svg>`
    ),
    defaultWidth: 54,
    pixelated: true,
  },

  /* ============ DIVIDERS & ARROWS ============ */
  {
    id: 'div-pixel-dash',
    name: 'Pixel Blue Divider',
    category: 'dividers',
    tags: ['divider', 'line', 'border', 'blue'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 14" shape-rendering="crispEdges">
        <line x1="0" y1="7" x2="300" y2="7" stroke="#023e8a" stroke-width="2" stroke-dasharray="8 6"/>
        <rect x="142" y="2" width="10" height="10" fill="#00b4d8" stroke="#023e8a" stroke-width="2"/>
      </svg>`
    ),
    defaultWidth: 280,
    pixelated: true,
  },
  {
    id: 'div-wave',
    name: 'Wavy Tide Divider',
    category: 'dividers',
    tags: ['divider', 'wave', 'water', 'aqua'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 18">
        <path d="M0 9 Q15 1 30 9 T60 9 T90 9 T120 9 T150 9 T180 9 T210 9 T240 9 T270 9 T300 9" fill="none" stroke="#00b4d8" stroke-width="3"/>
      </svg>`
    ),
    defaultWidth: 280,
  },
  {
    id: 'div-checker',
    name: 'Checkerboard Strip',
    category: 'dividers',
    tags: ['divider', 'checker', 'border', 'pixel'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 16" shape-rendering="crispEdges">
        ${Array.from({ length: 30 }, (_, i) =>
          `<rect x="${i * 8}" y="0" width="8" height="8" fill="${i % 2 === 0 ? '#023e8a' : '#ade8f4'}"/><rect x="${i * 8}" y="8" width="8" height="8" fill="${i % 2 === 0 ? '#ade8f4' : '#023e8a'}"/>`
        ).join('')}
      </svg>`
    ),
    defaultWidth: 260,
    pixelated: true,
  },
  {
    id: 'div-arrow-right',
    name: 'Pixel Arrow Right',
    category: 'dividers',
    tags: ['arrow', 'pointer', 'pixel'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 28" shape-rendering="crispEdges">
        <path d="M2 10 H38 V2 L62 14 L38 26 V18 H2 Z" fill="#00b4d8" stroke="#023e8a" stroke-width="3"/>
      </svg>`
    ),
    defaultWidth: 74,
    pixelated: true,
  },
  {
    id: 'div-tape-aqua',
    name: 'Washi Tape Aqua',
    category: 'dividers',
    tags: ['tape', 'scrapbook', 'aqua', 'decor'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 34">
        <polygon points="4,2 176,2 172,10 178,18 171,26 177,32 5,32 9,24 2,16 8,8" fill="#ade8f4" fill-opacity="0.82" stroke="#023e8a" stroke-width="1"/>
        <line x1="20" y1="2" x2="8" y2="32" stroke="#00b4d8" stroke-opacity="0.35" stroke-width="6"/>
        <line x1="60" y1="2" x2="48" y2="32" stroke="#00b4d8" stroke-opacity="0.35" stroke-width="6"/>
        <line x1="100" y1="2" x2="88" y2="32" stroke="#00b4d8" stroke-opacity="0.35" stroke-width="6"/>
        <line x1="140" y1="2" x2="128" y2="32" stroke="#00b4d8" stroke-opacity="0.35" stroke-width="6"/>
      </svg>`
    ),
    defaultWidth: 160,
  },

  /* ============ FRAMES ============ */
  {
    id: 'frame-polaroid',
    name: 'Polaroid Frame',
    category: 'frames',
    tags: ['frame', 'polaroid', 'scrapbook', 'photo'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 264">
        <rect x="2" y="2" width="216" height="260" fill="#ffffff" stroke="#023e8a" stroke-width="3"/>
        <rect x="18" y="18" width="184" height="184" fill="#ade8f4" fill-opacity="0.22" stroke="#023e8a" stroke-width="2" stroke-dasharray="5 4"/>
        <text x="110" y="236" text-anchor="middle" font-family="monospace" font-size="11" fill="#023e8a">memory frame</text>
      </svg>`
    ),
    defaultWidth: 200,
  },
  {
    id: 'frame-filmstrip',
    name: 'Film Strip Frame',
    category: 'frames',
    tags: ['frame', 'film', 'strip', 'analog', 'photo'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 300">
        <rect x="0" y="0" width="120" height="300" fill="#023e8a"/>
        ${[14, 34, 54, 74, 94, 114, 134, 154, 174, 194, 214, 234, 254, 274].map(
          (y) => `<rect x="6" y="${y}" width="8" height="10" fill="#f2fbfe"/><rect x="106" y="${y}" width="8" height="10" fill="#f2fbfe"/>`
        ).join('')}
        <rect x="20" y="14" width="80" height="60" fill="#ade8f4" fill-opacity="0.3" stroke="#00b4d8" stroke-width="1"/>
        <rect x="20" y="84" width="80" height="60" fill="#ade8f4" fill-opacity="0.3" stroke="#00b4d8" stroke-width="1"/>
        <rect x="20" y="154" width="80" height="60" fill="#ade8f4" fill-opacity="0.3" stroke="#00b4d8" stroke-width="1"/>
        <rect x="20" y="224" width="80" height="60" fill="#ade8f4" fill-opacity="0.3" stroke="#00b4d8" stroke-width="1"/>
      </svg>`
    ),
    defaultWidth: 110,
  },
  {
    id: 'frame-corners',
    name: 'Scrapbook Tape Corners',
    category: 'frames',
    tags: ['frame', 'tape', 'corner', 'scrapbook'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
        <rect x="12" y="12" width="216" height="156" fill="none" stroke="#023e8a" stroke-width="2" stroke-dasharray="6 4"/>
        <polygon points="0,28 38,0 48,12 10,40" fill="#00b4d8" fill-opacity="0.55" stroke="#023e8a" stroke-width="1"/>
        <polygon points="202,0 240,28 230,40 192,12" fill="#00b4d8" fill-opacity="0.55" stroke="#023e8a" stroke-width="1"/>
      </svg>`
    ),
    defaultWidth: 220,
  },

  /* ============ SEAMLESS REPEATING PATTERNS ============ */
  {
    id: 'pat-grid',
    name: 'Aqua Graph Grid',
    category: 'patterns',
    tags: ['pattern', 'grid', 'graph', 'seamless', 'background'],
    isPattern: true,
    patternSize: '24px 24px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">
        <rect width="24" height="24" fill="#f2fbfe"/>
        <path d="M24 0 H0 V24" fill="none" stroke="#ade8f4" stroke-width="1"/>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'pat-dots',
    name: 'Polka Dots Sky',
    category: 'patterns',
    tags: ['pattern', 'dots', 'polka', 'seamless', 'background'],
    isPattern: true,
    patternSize: '20px 20px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20">
        <rect width="20" height="20" fill="#f2fbfe"/>
        <circle cx="5" cy="5" r="2" fill="#00b4d8" opacity="0.45"/>
        <circle cx="15" cy="15" r="2" fill="#023e8a" opacity="0.22"/>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'pat-gingham',
    name: 'Coastal Gingham',
    category: 'patterns',
    tags: ['pattern', 'gingham', 'plaid', 'scrapbook', 'seamless'],
    isPattern: true,
    patternSize: '32px 32px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">
        <rect width="32" height="32" fill="#f2fbfe"/>
        <rect width="16" height="32" fill="#ade8f4" opacity="0.45"/>
        <rect width="32" height="16" fill="#ade8f4" opacity="0.45"/>
        <rect width="16" height="16" fill="#00b4d8" opacity="0.25"/>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'pat-checker',
    name: 'Pixel Checker Sky',
    category: 'patterns',
    tags: ['pattern', 'checker', 'pixel', 'y2k', 'seamless'],
    isPattern: true,
    patternSize: '24px 24px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" shape-rendering="crispEdges">
        <rect width="24" height="24" fill="#f2fbfe"/>
        <rect width="12" height="12" fill="#ade8f4" opacity="0.7"/>
        <rect x="12" y="12" width="12" height="12" fill="#ade8f4" opacity="0.7"/>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'pat-stripes',
    name: 'Diagonal Stripes',
    category: 'patterns',
    tags: ['pattern', 'stripes', 'seamless', 'background'],
    isPattern: true,
    patternSize: '16px 16px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16">
        <rect width="16" height="16" fill="#f2fbfe"/>
        <path d="M-4 4 L4 -4 M0 16 L16 0 M12 20 L20 12" stroke="#ade8f4" stroke-width="5"/>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'pat-stars',
    name: 'Tiny Starfield',
    category: 'patterns',
    tags: ['pattern', 'stars', 'night', 'navy', 'seamless'],
    isPattern: true,
    patternSize: '48px 48px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48">
        <rect width="48" height="48" fill="#023e8a"/>
        <rect x="8" y="10" width="2" height="2" fill="#ade8f4"/>
        <rect x="30" y="6" width="3" height="3" fill="#00b4d8"/>
        <rect x="20" y="28" width="2" height="2" fill="#ffffff"/>
        <rect x="40" y="34" width="2" height="2" fill="#ade8f4"/>
        <rect x="6" y="38" width="2" height="2" fill="#00b4d8"/>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'pat-notebook',
    name: 'Lined Notebook Paper',
    category: 'patterns',
    tags: ['pattern', 'paper', 'notebook', 'scrapbook', 'seamless'],
    isPattern: true,
    patternSize: '40px 28px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="28">
        <rect width="40" height="28" fill="#f8fdff"/>
        <line x1="0" y1="27" x2="40" y2="27" stroke="#ade8f4" stroke-width="1.5"/>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'pat-waves',
    name: 'Seafoam Waves',
    category: 'patterns',
    tags: ['pattern', 'waves', 'ocean', 'aqua', 'seamless'],
    isPattern: true,
    patternSize: '40px 20px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20">
        <rect width="40" height="20" fill="#eefaff"/>
        <path d="M0 10 Q10 2 20 10 T40 10" fill="none" stroke="#00b4d8" stroke-opacity="0.35" stroke-width="2"/>
      </svg>`
    ),
    defaultWidth: 180,
  },

  /* ============ TEXTURES & OVERLAYS ============ */
  {
    id: 'tex-scanlines',
    name: 'CRT Scanlines',
    category: 'textures',
    tags: ['texture', 'crt', 'scanlines', 'vhs', 'overlay'],
    isPattern: true,
    patternSize: '100% 4px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4">
        <rect width="4" height="2" fill="#023e8a" fill-opacity="0.18"/>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'tex-grain',
    name: 'Analog Film Grain',
    category: 'textures',
    tags: ['texture', 'grain', 'noise', 'film', 'overlay'],
    isPattern: true,
    patternSize: '120px 120px',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">
        <filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/></filter>
        <rect width="120" height="120" filter="url(#n)" opacity="0.35"/>
      </svg>`
    ),
    defaultWidth: 180,
  },

  /* ============ Y2K & CHROME ============ */
  {
    id: 'y2k-oval',
    name: 'Chrome Oval Seal',
    category: 'y2k',
    tags: ['y2k', 'chrome', 'oval', 'holo'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 76">
        <defs>
          <linearGradient id="chr" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ffffff"/>
            <stop offset="48%" stop-color="#ade8f4"/>
            <stop offset="52%" stop-color="#023e8a"/>
            <stop offset="100%" stop-color="#00b4d8"/>
          </linearGradient>
        </defs>
        <ellipse cx="90" cy="38" rx="84" ry="30" fill="url(#chr)" stroke="#023e8a" stroke-width="3"/>
        <ellipse cx="90" cy="38" rx="76" ry="22" fill="none" stroke="#ffffff" stroke-width="1.5"/>
        <text x="90" y="43" text-anchor="middle" font-family="monospace" font-size="16" font-weight="700" fill="#ffffff" stroke="#023e8a" stroke-width="0.6">SUGUMWAH</text>
      </svg>`
    ),
    defaultWidth: 180,
  },
  {
    id: 'y2k-globe',
    name: 'Wireframe Globe',
    category: 'y2k',
    tags: ['y2k', 'globe', 'wireframe', 'cyber', 'retro'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="44" fill="#ade8f4" fill-opacity="0.25" stroke="#023e8a" stroke-width="2.5"/>
        <ellipse cx="50" cy="50" rx="22" ry="44" fill="none" stroke="#023e8a" stroke-width="2"/>
        <ellipse cx="50" cy="50" rx="44" ry="18" fill="none" stroke="#00b4d8" stroke-width="2"/>
        <line x1="6" y1="50" x2="94" y2="50" stroke="#023e8a" stroke-width="2"/>
        <line x1="50" y1="6" x2="50" y2="94" stroke="#023e8a" stroke-width="2"/>
      </svg>`
    ),
    defaultWidth: 96,
  },
  {
    id: 'y2k-barcode',
    name: 'Barcode Strip',
    category: 'y2k',
    tags: ['y2k', 'barcode', 'grunge', 'label'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 56" shape-rendering="crispEdges">
        <rect x="0" y="0" width="180" height="56" fill="#ffffff" stroke="#023e8a" stroke-width="2"/>
        ${[10, 14, 22, 26, 31, 38, 46, 50, 56, 63, 70, 74, 82, 90, 96, 102, 110, 118, 124, 132, 140, 146, 154, 162, 168].map(
          (x, i) => `<rect x="${x}" y="8" width="${i % 3 === 0 ? 4 : 2}" height="32" fill="#023e8a"/>`
        ).join('')}
        <text x="90" y="50" text-anchor="middle" font-family="monospace" font-size="9" fill="#023e8a">00-02-3E-8A-SUG</text>
      </svg>`
    ),
    defaultWidth: 160,
    pixelated: true,
  },
  {
    id: 'y2k-star-ring',
    name: 'Holographic Orbit Star',
    category: 'y2k',
    tags: ['y2k', 'holo', 'orbit', 'star'],
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90">
        <ellipse cx="60" cy="46" rx="52" ry="18" transform="rotate(-14 60 46)" fill="none" stroke="#00b4d8" stroke-width="3"/>
        <path d="M60 10 L69 36 L96 45 L69 54 L60 80 L51 54 L24 45 L51 36 Z" fill="#ade8f4" stroke="#023e8a" stroke-width="2.5"/>
        <ellipse cx="60" cy="46" rx="52" ry="18" transform="rotate(-14 60 46)" fill="none" stroke="#023e8a" stroke-width="1.2" stroke-dasharray="4 4"/>
      </svg>`
    ),
    defaultWidth: 120,
  },

  /* ============ CUSTOM PIXEL MOUSE CURSORS ============ */
  {
    id: 'cur-arrow',
    name: 'Aqua Pixel Arrow',
    category: 'cursors',
    tags: ['cursor', 'arrow', 'pixel', 'aqua'],
    isCursor: true,
    hotspot: '2 2',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 16 16" shape-rendering="crispEdges">
        <polygon points="1,1 1,13 4,10 7,15 9,14 6,9 11,9" fill="#00b4d8" stroke="#023e8a" stroke-width="1"/>
      </svg>`
    ),
    defaultWidth: 40,
    pixelated: true,
  },
  {
    id: 'cur-heart',
    name: 'Pixel Heart Cursor',
    category: 'cursors',
    tags: ['cursor', 'heart', 'pixel'],
    isCursor: true,
    hotspot: '8 8',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 11 10" shape-rendering="crispEdges">
        <path d="M2 1h3v1h1V1h3v1h1v3H9v1H8v1H7v1H6v1H5V8H4V7H3V6H2V5H1V2h1V1z" fill="#00b4d8" stroke="#023e8a" stroke-width="0.6"/>
        <rect x="2" y="2" width="1" height="1" fill="#ffffff"/>
      </svg>`
    ),
    defaultWidth: 40,
    pixelated: true,
  },
  {
    id: 'cur-wand',
    name: 'Sparkle Star Cursor',
    category: 'cursors',
    tags: ['cursor', 'sparkle', 'star', 'pointer'],
    isCursor: true,
    hotspot: '12 12',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
        <path d="M12 1 L14.5 9.5 L23 12 L14.5 14.5 L12 23 L9.5 14.5 L1 12 L9.5 9.5 Z" fill="#ade8f4" stroke="#023e8a" stroke-width="1.5"/>
      </svg>`
    ),
    defaultWidth: 40,
  },
  {
    id: 'cur-crosshair',
    name: 'Pixel Crosshair',
    category: 'cursors',
    tags: ['cursor', 'crosshair', 'retro'],
    isCursor: true,
    hotspot: '12 12',
    url: svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" shape-rendering="crispEdges">
        <rect x="11" y="2" width="2" height="7" fill="#023e8a"/>
        <rect x="11" y="15" width="2" height="7" fill="#023e8a"/>
        <rect x="2" y="11" width="7" height="2" fill="#023e8a"/>
        <rect x="15" y="11" width="7" height="2" fill="#023e8a"/>
        <rect x="10" y="10" width="4" height="4" fill="#00b4d8"/>
      </svg>`
    ),
    defaultWidth: 40,
    pixelated: true,
  },
];

export function findBuiltInAsset(id: string): BuiltInAsset | undefined {
  return BUILT_IN_ASSETS.find((a) => a.id === id);
}

export function resolveCursorCss(value: string, fallback: string): string {
  const clean = (value || '').trim();
  if (!clean || clean === 'default' || clean === 'pointer' || clean === 'crosshair' || clean === 'text' || clean === 'wait' || clean === 'help' || clean === 'grab') {
    return clean || fallback;
  }
  const builtIn = findBuiltInAsset(clean);
  if (builtIn && builtIn.isCursor) {
    return `url("${builtIn.url}") ${builtIn.hotspot || '0 0'}, ${fallback}`;
  }
  if ((clean.startsWith('/') && !clean.startsWith('//')) || /^https?:\/\//i.test(clean)) {
    return `url("${clean}") 4 4, ${fallback}`;
  }
  return fallback;
}
