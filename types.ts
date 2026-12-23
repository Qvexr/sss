export type PhotoCategory = 'DIGICAM' | 'PHONE';

export interface AlbumSummary {
  id: string;
  slug: string;
  title: string;
  coverUrl: string;
  published: boolean;
  sortOrder: number;
  digicamCount: number;
  phoneCount: number;
  photoCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Photo {
  id: string;
  albumId: string;
  category: PhotoCategory;
  imageUrl: string;
  caption: string;
  sortOrder: number;
  createdAt: string;
}

export interface AlbumDetail extends AlbumSummary {
  photos: Photo[];
}

export interface PublicArchiveResponse {
  albums: AlbumSummary[];
  spotifyPlaylistUrl: string;
  spotifyEmbedUrl: string | null;
}

export interface AdminOverviewResponse {
  albums: AlbumSummary[];
  photos: Photo[];
  spotifyPlaylistUrl: string;
  spotifyEmbedUrl: string | null;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  username: string;
  expectedUsername: string;
  configured: boolean;
  needsSetup: boolean;
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  directLikely: boolean;
  warning: string | null;
  error: string | null;
}

export interface SpotifyValidationResult {
  valid: boolean;
  playlistId: string | null;
  canonicalUrl: string;
  embedUrl: string | null;
  error: string | null;
}

/* ---- Diary ---- */
export interface DiaryEntry {
  id: string;
  title: string;
  entryDate: string;
  content: string;
  pages: string[];
  createdAt: string;
  updatedAt: string;
}

/* ---- Private Messaging (exactly two accounts: sugupa & suguma) ---- */
export type ChatUsername = 'sugupa' | 'suguma';

export interface ChatAuthStatusResponse {
  authenticated: boolean;
  username: ChatUsername | '';
  partner: ChatUsername | '';
  configured: boolean;
  needsSetup: boolean;
}

export interface ChatMessage {
  id: string;
  sender: ChatUsername;
  recipient: ChatUsername;
  body: string;
  imageUrl: string;
  createdAt: string;
  readAt: string | null;
  deletedAt: string | null;
}

export interface ChatPresence {
  username: ChatUsername;
  online: boolean;
  lastSeenAt: string | null;
}

export interface ChatSyncResponse {
  me: ChatUsername;
  partner: ChatPresence;
  messages: ChatMessage[];
  serverTime: string;
}

/* ---- Built-In Website Studio (graphics & decoration editor) ---- */
export type StudioScope = 'global' | 'home' | 'gallery' | 'diary' | 'messages';

export type StudioElementKind =
  | 'text'
  | 'image'
  | 'gif'
  | 'sticker'
  | 'graphic'
  | 'html'
  | 'spotify'
  | 'decor'
  | 'widget';

export type StudioDecorVariant = 'tape' | 'divider' | 'ribbon' | 'frame' | 'stars';
export type StudioWidgetType = 'note' | 'mood' | 'clock' | 'links' | 'stamp';

export type StudioBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'difference'
  | 'exclusion';

export type StudioClipShape =
  | 'none'
  | 'circle'
  | 'rounded'
  | 'diamond'
  | 'hexagon'
  | 'heart'
  | 'star'
  | 'polaroid'
  | 'stamp';

export type StudioHoverEffect =
  | 'none'
  | 'lift'
  | 'scale'
  | 'glow'
  | 'shake'
  | 'rotate'
  | 'rainbow'
  | 'flip';

export type StudioAnimationType =
  | 'none'
  | 'float'
  | 'spin'
  | 'bounce'
  | 'shake'
  | 'blink'
  | 'scroll'
  | 'pulse'
  | 'fade';

export interface StudioEffects {
  glitter: boolean;
  glow: boolean;
  glowColor: string;
  glowStrength: number;
  textShadow: boolean;
  textShadowColor: string;
  textOutline: boolean;
  textOutlineColor: string;
  boxShadow: boolean;
  boxShadowColor: string;
  boxShadowBlur: number;
  boxShadowOffsetX: number;
  boxShadowOffsetY: number;
  vhs: boolean;
  crt: boolean;
  scanlines: boolean;
  chromatic: boolean;
  grain: boolean;
  sepia: number;
  vintage: boolean;
  blur: number;
  holographic: boolean;
  blendMode: StudioBlendMode;
  clipShape: StudioClipShape;
  hoverEffect: StudioHoverEffect;
}

export interface StudioAnimation {
  type: StudioAnimationType;
  trigger: 'load' | 'hover';
  duration: number;
  delay: number;
  direction: 'normal' | 'reverse' | 'alternate';
  iteration: 'infinite' | 'once';
}

export interface StudioBackground {
  mode: 'default' | 'solid' | 'gradient' | 'image' | 'pattern';
  color: string;
  gradientType: 'linear' | 'radial';
  gradientAngle: number;
  gradientColors: string[];
  imageUrl: string;
  patternId: string;
  size: 'cover' | 'contain' | 'auto' | 'tile';
  position: string;
  repeat: 'no-repeat' | 'repeat' | 'repeat-x' | 'repeat-y';
  attachment: 'scroll' | 'fixed';
  opacity: number;
  overlayTexture: 'none' | 'grain' | 'scanlines' | 'crt' | 'vhs' | 'glitter' | 'paper';
  overlayOpacity: number;
  headerBg: string;
  mainBg: string;
}

export interface StudioTypography {
  fontFamily: string;
  customFontName: string;
  customFontUrl: string;
  fontSize: number; // 0 = inherit default
  fontWeight: 'inherit' | '400' | '500' | '600' | '700';
  letterSpacing: number;
  lineHeight: number; // 0 = inherit default
  textShadowColor: string;
  textOutline: boolean;
  textOutlineColor: string;
  gradientText: boolean;
  gradientTextStart: string;
  gradientTextEnd: string;
  selectionBg: string;
  selectionColor: string;
  cursorDefault: string;
  cursorPointer: string;
}

export interface StudioLinkItem {
  label: string;
  url: string;
}

export interface StudioElement {
  id: string;
  kind: StudioElementKind;
  label: string;
  x: number; // % from left
  y: number; // % from top
  width: number; // px
  height: number | null; // px or auto
  margin: number; // px
  padding: number; // px
  align: 'left' | 'center' | 'right';
  rotation: number; // degrees
  flipX: boolean;
  flipY: boolean;
  visible: boolean;
  locked: boolean;
  hideOnMobile: boolean;
  positionMode: 'page' | 'viewport';
  layerRole: 'front' | 'behind-text';
  groupId: string;
  assetId: string;
  linkUrl: string;
  zIndex: number;
  opacity: number;
  borderRadius: number;
  borderWidth: number;
  bgColor: string;
  textColor: string;
  borderColor: string;
  borderStyle: 'none' | 'solid' | 'dashed' | 'dotted' | 'double';
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  content: string;
  url: string;
  caption: string;
  customHtml: string;
  customCss: string;
  decorVariant: StudioDecorVariant;
  widgetType: StudioWidgetType;
  links: StudioLinkItem[];
  effects: StudioEffects;
  animation: StudioAnimation;
}

export interface StudioConfig {
  customCss: string;
  customHtml: string;
  background: StudioBackground;
  typography: StudioTypography;
  elements: StudioElement[];
}

export interface StudioScopeRecord {
  scope: StudioScope;
  draft: StudioConfig;
  published: StudioConfig;
  hasPreviousPublished: boolean;
  draftUpdatedAt: string;
  publishedAt: string | null;
  publishedVersion: number;
}

export interface StudioRevision {
  id: string;
  scope: StudioScope;
  label: string;
  createdAt: string;
}

export type StudioAssetKind = 'image' | 'font';

export interface StudioAsset {
  id: string;
  name: string;
  kind: StudioAssetKind;
  mimeType: string;
  folder: string;
  tags: string;
  favorite: boolean;
  byteSize: number;
  url: string;
  createdAt: string;
}

export interface StudioPreset {
  id: string;
  name: string;
  folder: string;
  element: StudioElement;
  createdAt: string;
}

export interface AdminStudioResponse {
  scopes: StudioScopeRecord[];
  revisions: StudioRevision[];
  assets: StudioAsset[];
  presets: StudioPreset[];
}

export interface PublicStudioResponse {
  configs: Record<StudioScope, StudioConfig>;
}
