import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Redo2,
  Save,
  Smartphone,
  Star,
  Tablet,
  Trash2,
  Undo2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  deleteStudioAsset,
  deleteStudioPreset,
  fetchAdminStudio,
  publishStudioScope,
  revertStudioScope,
  saveStudioDraft,
  saveStudioPreset,
  updateStudioAsset,
  uploadStudioAsset,
} from './api.ts';
import PublicPagePreview from './PublicPagePreview.tsx';
import SiteOverlays from './SiteOverlays.tsx';
import {
  BUILT_IN_ASSETS,
  BUILT_IN_CATEGORIES,
  findBuiltInAsset,
  type BuiltInAsset,
  type BuiltInCategory,
} from './studioAssets.ts';
import {
  ALLOWED_IMAGE_MIMES,
  MAX_STUDIO_ASSET_BYTES,
  STUDIO_SCOPES,
  createDefaultAnimation,
  createDefaultBackground,
  createDefaultEffects,
  createDefaultTypography,
  createEmptyStudioConfig,
} from './studioSanitize.ts';
import type {
  AlbumSummary,
  StudioAnimation,
  StudioAnimationType,
  StudioAsset,
  StudioBackground,
  StudioBlendMode,
  StudioClipShape,
  StudioConfig,
  StudioDecorVariant,
  StudioEffects,
  StudioElement,
  StudioElementKind,
  StudioHoverEffect,
  StudioPreset,
  StudioRevision,
  StudioScope,
  StudioScopeRecord,
  StudioTypography,
  StudioWidgetType,
} from './types.ts';
import './WebsiteStudio.css';

interface WebsiteStudioProps {
  albums?: AlbumSummary[];
  spotifyEmbedUrl?: string | null;
  onPublishedChange?: () => void;
}

type ViewportKey = 'desktop' | 'tablet' | 'mobile';
type LeftTab = 'graphics' | 'layers';
type RightTab = 'element' | 'effects' | 'page';
type LibraryFilter = BuiltInCategory | 'all' | 'uploads' | 'favorites' | 'presets';

const SCOPE_LABELS: Record<StudioScope, string> = {
  global: 'Global (all pages)',
  home: 'Homepage',
  gallery: 'Gallery',
  diary: 'Diary',
  messages: 'Messaging',
};

const VIEWPORT_WIDTHS: Record<ViewportKey, number> = {
  desktop: 1280,
  tablet: 768,
  mobile: 390,
};

const FONT_PRESETS = [
  { label: 'Default monospace', value: '' },
  { label: 'VT323 pixel', value: '"VT323", monospace' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
  { label: 'Georgia serif', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Verdana retro', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", Helvetica, sans-serif' },
  { label: 'Comic Sans throwback', value: '"Comic Sans MS", cursive, sans-serif' },
];

const CSS_SNIPPETS: Array<{ label: string; code: string }> = [
  {
    label: 'Rounded photo frames',
    code: '.sugumwah-site-root img { border-radius: 10px; }',
  },
  {
    label: 'Aqua offset cards',
    code: '.sugumwah-site-root .zine-card { box-shadow: 6px 6px 0 #00b4d8; }',
  },
  {
    label: 'Dashed header rule',
    code: '.sugumwah-site-root header { border-bottom-style: dashed; }',
  },
  {
    label: 'Soft sky page glow',
    code: '.sugumwah-site-root h1 { text-shadow: 0 0 12px rgba(0, 180, 216, 0.55); }',
  },
];

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function cloneConfig(cfg: StudioConfig): StudioConfig {
  return JSON.parse(JSON.stringify(cfg)) as StudioConfig;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function createBaseElement(kind: StudioElementKind, label: string): StudioElement {
  return {
    id: uid('el'),
    kind,
    label,
    x: 10,
    y: 14,
    width: kind === 'decor' ? 240 : kind === 'html' ? 300 : kind === 'spotify' ? 300 : 180,
    height: kind === 'html' ? 140 : kind === 'spotify' ? 80 : null,
    margin: 0,
    padding: kind === 'graphic' || kind === 'sticker' || kind === 'image' || kind === 'gif' ? 2 : 8,
    align: 'left',
    rotation: 0,
    flipX: false,
    flipY: false,
    visible: true,
    locked: false,
    hideOnMobile: false,
    positionMode: 'page',
    layerRole: 'front',
    groupId: '',
    assetId: '',
    linkUrl: '',
    zIndex: 20,
    opacity: 1,
    borderRadius: 0,
    borderWidth: kind === 'graphic' || kind === 'sticker' ? 0 : 1,
    bgColor:
      kind === 'text' || kind === 'widget'
        ? '#ffffff'
        : kind === 'decor'
          ? '#ade8f4'
          : 'transparent',
    textColor: '#023e8a',
    borderColor: '#023e8a',
    borderStyle: kind === 'graphic' || kind === 'sticker' || kind === 'image' || kind === 'gif' ? 'none' : 'solid',
    fontSize: 13,
    fontWeight: 'normal',
    content:
      kind === 'text'
        ? 'Write a note here'
        : kind === 'widget'
          ? 'Pinned thought for today.'
          : kind === 'decor'
            ? ''
            : '',
    url: '',
    caption: '',
    customHtml:
      kind === 'html'
        ? '<div style="border:2px dashed #023e8a;padding:10px;background:#f2fbfe"><b>Custom embed</b><p style="margin:6px 0 0">Edit this HTML safely inside a sandbox.</p></div>'
        : '',
    customCss: '',
    decorVariant: 'tape',
    widgetType: 'note',
    links: [],
    effects: createDefaultEffects(),
    animation: createDefaultAnimation(),
  };
}

export default function WebsiteStudio({
  albums = [],
  spotifyEmbedUrl = null,
  onPublishedChange,
}: WebsiteStudioProps) {
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<Record<StudioScope, StudioScopeRecord> | null>(null);
  const [revisions, setRevisions] = useState<StudioRevision[]>([]);
  const [assets, setAssets] = useState<StudioAsset[]>([]);
  const [presets, setPresets] = useState<StudioPreset[]>([]);

  const [activeScope, setActiveScope] = useState<StudioScope>('home');
  const [globalPreviewPage, setGlobalPreviewPage] = useState<Exclude<StudioScope, 'global'>>('home');
  const [viewport, setViewport] = useState<ViewportKey>('desktop');
  const [zoom, setZoom] = useState(80);
  const [cleanPreview, setCleanPreview] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const [leftTab, setLeftTab] = useState<LeftTab>('graphics');
  const [rightTab, setRightTab] = useState<RightTab>('element');
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');
  const [uploadFolder, setUploadFolder] = useState('general');
  const [uploadTags, setUploadTags] = useState('');
  const [uploading, setUploading] = useState(false);
  const [localFavorites, setLocalFavorites] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem('sugumwah_studio_favs');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [draft, setDraft] = useState<StudioConfig>(createEmptyStudioConfig());
  const [historyPast, setHistoryPast] = useState<StudioConfig[]>([]);
  const [historyFuture, setHistoryFuture] = useState<StudioConfig[]>([]);
  const [dirty, setDirty] = useState(false);
  const [autosaveEnabled, setAutosaveEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<StudioElement[]>([]);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    elementId: string;
  } | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const interactionRef = useRef<{
    type: 'drag' | 'resize';
    startX: number;
    startY: number;
    canvasW: number;
    canvasH: number;
    initial: Array<{ id: string; x: number; y: number; width: number; height: number | null }>;
    snapshot: StudioConfig;
  } | null>(null);

  const previewPage: Exclude<StudioScope, 'global'> =
    activeScope === 'global' ? globalPreviewPage : activeScope;

  const flash = useCallback((msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
  }, []);

  const flashError = useCallback((msg: string) => {
    setStatusMsg(null);
    setErrorMsg(msg);
  }, []);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminStudio();
      const map = {} as Record<StudioScope, StudioScopeRecord>;
      for (const s of res.scopes) {
        map[s.scope] = s;
      }
      setRecords(map);
      setRevisions(res.revisions);
      setAssets(res.assets);
      setPresets(res.presets);
      const initialCfg = map[activeScope]?.draft || createEmptyStudioConfig();
      setDraft(cloneConfig(initialCfg));
      setHistoryPast([]);
      setHistoryFuture([]);
      setDirty(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load Website Studio.');
    } finally {
      setLoading(false);
    }
  }, [activeScope]);

  useEffect(() => {
    void loadStudio();
    // Load once on mount; scope switching uses records map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('sugumwah_studio_favs', JSON.stringify(localFavorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [localFavorites]);

  const switchScope = (nextScope: StudioScope) => {
    if (!records || nextScope === activeScope) return;
    if (dirty) {
      const updatedRecords = {
        ...records,
        [activeScope]: {
          ...records[activeScope],
          draft: cloneConfig(draft),
        },
      };
      setRecords(updatedRecords);
    }
    setActiveScope(nextScope);
    setDraft(cloneConfig(records[nextScope]?.draft || createEmptyStudioConfig()));
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedIds([]);
    setContextMenu(null);
    setDirty(false);
    flash(`Switched to ${SCOPE_LABELS[nextScope]}`);
  };

  const commitDraft = useCallback((updater: (prev: StudioConfig) => StudioConfig, recordHistory = true) => {
    setDraft((prev) => {
      const next = updater(prev);
      if (recordHistory) {
        setHistoryPast((past) => [...past.slice(-39), cloneConfig(prev)]);
        setHistoryFuture([]);
      }
      return next;
    });
    setDirty(true);
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((future) => [cloneConfig(draft), ...future.slice(0, 39)]);
      setDraft(previous);
      setDirty(true);
      return past.slice(0, -1);
    });
  }, [draft]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setHistoryPast((past) => [...past.slice(-39), cloneConfig(draft)]);
      setDraft(next);
      setDirty(true);
      return future.slice(1);
    });
  }, [draft]);

  const handleSaveDraft = useCallback(
    async (silent = false) => {
      setSaving(true);
      try {
        const res = await saveStudioDraft(activeScope, draft);
        setRecords((prev) => (prev ? { ...prev, [activeScope]: res.record } : prev));
        setDirty(false);
        if (!silent) flash(`Draft saved for ${SCOPE_LABELS[activeScope]}.`);
      } catch (err) {
        if (!silent) flashError(err instanceof Error ? err.message : 'Save draft failed.');
      } finally {
        setSaving(false);
      }
    },
    [activeScope, draft, flash, flashError]
  );

  // Debounced autosave
  useEffect(() => {
    if (!autosaveEnabled || !dirty || loading || interactionRef.current) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      void handleSaveDraft(true);
    }, 1600);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [autosaveEnabled, dirty, loading, draft, handleSaveDraft]);

  const handlePublish = async () => {
    setSaving(true);
    try {
      const label = `Published ${new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
      const res = await publishStudioScope(activeScope, draft, label);
      setRecords((prev) => (prev ? { ...prev, [activeScope]: res.record } : prev));
      setDirty(false);
      const fresh = await fetchAdminStudio();
      setRevisions(fresh.revisions);
      onPublishedChange?.();
      flash(`Published ${SCOPE_LABELS[activeScope]} live.`);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = async () => {
    if (!records?.[activeScope]?.hasPreviousPublished) return;
    setSaving(true);
    try {
      const res = await revertStudioScope(activeScope);
      setRecords((prev) => (prev ? { ...prev, [activeScope]: res.record } : prev));
      setDraft(cloneConfig(res.record.draft));
      setDirty(false);
      onPublishedChange?.();
      flash(`Reverted ${SCOPE_LABELS[activeScope]} to previous published version.`);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Revert failed.');
    } finally {
      setSaving(false);
    }
  };

  const selectedElements = useMemo(
    () => draft.elements.filter((el) => selectedIds.includes(el.id)),
    [draft.elements, selectedIds]
  );
  const primaryElement = selectedElements[selectedElements.length - 1] || null;

  const updateSelectedElements = useCallback(
    (updater: (el: StudioElement) => StudioElement, recordHistory = true) => {
      if (selectedIds.length === 0) return;
      commitDraft(
        (prev) => ({
          ...prev,
          elements: prev.elements.map((el) => (selectedIds.includes(el.id) ? updater(el) : el)),
        }),
        recordHistory
      );
    },
    [commitDraft, selectedIds]
  );

  const updatePrimary = useCallback(
    (patch: Partial<StudioElement>, recordHistory = true) => {
      if (!primaryElement) return;
      commitDraft(
        (prev) => ({
          ...prev,
          elements: prev.elements.map((el) =>
            el.id === primaryElement.id ? { ...el, ...patch } : el
          ),
        }),
        recordHistory
      );
    },
    [commitDraft, primaryElement]
  );

  const updatePrimaryEffects = (patch: Partial<StudioEffects>) => {
    if (!primaryElement) return;
    updatePrimary({ effects: { ...primaryElement.effects, ...patch } });
  };

  const updatePrimaryAnimation = (patch: Partial<StudioAnimation>) => {
    if (!primaryElement) return;
    updatePrimary({ animation: { ...primaryElement.animation, ...patch } });
  };

  const updateBackground = (patch: Partial<StudioBackground>) => {
    commitDraft((prev) => ({
      ...prev,
      background: { ...(prev.background || createDefaultBackground()), ...patch },
    }));
  };

  const updateTypography = (patch: Partial<StudioTypography>) => {
    commitDraft((prev) => ({
      ...prev,
      typography: { ...(prev.typography || createDefaultTypography()), ...patch },
    }));
  };

  const addElement = (el: StudioElement) => {
    const topZ = draft.elements.reduce((max, item) => Math.max(max, item.zIndex), 10);
    const placed: StudioElement = {
      ...el,
      id: uid('el'),
      zIndex: topZ + 1,
    };
    commitDraft((prev) => ({ ...prev, elements: [...prev.elements, placed] }));
    setSelectedIds([placed.id]);
    setRightTab('element');
    flash(`Added "${placed.label}".`);
  };

  const addBuiltInGraphic = (asset: BuiltInAsset) => {
    if (asset.isCursor) {
      updateTypography({ cursorDefault: asset.id, cursorPointer: asset.id });
      setRightTab('page');
      flash(`Applied cursor "${asset.name}".`);
      return;
    }
    if (asset.isPattern && asset.category === 'patterns') {
      updateBackground({ mode: 'pattern', patternId: asset.id, repeat: 'repeat', size: 'tile' });
      setRightTab('page');
      flash(`Applied background pattern "${asset.name}".`);
      return;
    }
    const el = createBaseElement('graphic', asset.name);
    el.assetId = asset.id;
    el.width = asset.defaultWidth;
    el.height = asset.defaultHeight ?? null;
    el.x = 12 + (draft.elements.length % 6) * 4;
    el.y = 14 + (draft.elements.length % 6) * 4;
    addElement(el);
  };

  const addUploadedAsset = (asset: StudioAsset) => {
    if (asset.kind === 'font') {
      const safeName = asset.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'CustomFont';
      updateTypography({ customFontName: safeName, customFontUrl: asset.url });
      setRightTab('page');
      flash(`Applied custom font "${safeName}".`);
      return;
    }
    const el = createBaseElement('image', asset.name);
    el.url = asset.url;
    el.width = 200;
    el.padding = 0;
    el.borderWidth = 0;
    el.borderStyle = 'none';
    el.x = 14 + (draft.elements.length % 6) * 4;
    el.y = 16 + (draft.elements.length % 6) * 4;
    addElement(el);
  };

  const duplicateSelection = useCallback(() => {
    if (selectedIds.length === 0) return;
    const copies: StudioElement[] = [];
    let topZ = draft.elements.reduce((m, e) => Math.max(m, e.zIndex), 10);
    for (const el of draft.elements) {
      if (selectedIds.includes(el.id)) {
        topZ += 1;
        copies.push({
          ...JSON.parse(JSON.stringify(el)) as StudioElement,
          id: uid('el'),
          x: Math.min(92, el.x + 3),
          y: Math.min(92, el.y + 3),
          zIndex: topZ,
          locked: false,
        });
      }
    }
    commitDraft((prev) => ({ ...prev, elements: [...prev.elements, ...copies] }));
    setSelectedIds(copies.map((c) => c.id));
  }, [commitDraft, draft.elements, selectedIds]);

  const deleteSelection = useCallback(() => {
    if (selectedIds.length === 0) return;
    commitDraft((prev) => ({
      ...prev,
      elements: prev.elements.filter((el) => !selectedIds.includes(el.id)),
    }));
    setSelectedIds([]);
  }, [commitDraft, selectedIds]);

  const shiftLayer = (id: string, delta: 1 | -1) => {
    commitDraft((prev) => {
      const sorted = [...prev.elements].sort((a, b) => a.zIndex - b.zIndex);
      const idx = sorted.findIndex((e) => e.id === id);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= sorted.length) return prev;
      const tmp = sorted[idx];
      sorted[idx] = sorted[target];
      sorted[target] = tmp;
      const reassigned = new Map<string, number>();
      sorted.forEach((el, i) => reassigned.set(el.id, i + 10));
      return {
        ...prev,
        elements: prev.elements.map((el) => ({ ...el, zIndex: reassigned.get(el.id) ?? el.zIndex })),
      };
    });
  };

  const toggleGroupSelection = () => {
    if (selectedIds.length < 2) return;
    const allGrouped =
      selectedElements.every((e) => e.groupId) &&
      new Set(selectedElements.map((e) => e.groupId)).size === 1;
    const nextGroup = allGrouped ? '' : uid('grp');
    updateSelectedElements((el) => ({ ...el, groupId: nextGroup }));
    flash(allGrouped ? 'Ungrouped elements.' : 'Grouped selected elements.');
  };

  const resetPrimaryElement = () => {
    if (!primaryElement) return;
    updatePrimary({
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      margin: 0,
      padding: 4,
      borderRadius: 0,
      effects: createDefaultEffects(),
      animation: createDefaultAnimation(),
    });
    flash('Reset element transforms and effects.');
  };

  const handleSaveAsPreset = async (el: StudioElement) => {
    try {
      const res = await saveStudioPreset({
        name: el.label || 'Saved Preset',
        folder: uploadFolder || 'general',
        element: el,
      });
      setPresets((prev) => [res.preset, ...prev]);
      flash(`Saved preset "${res.preset.name}".`);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to save preset.');
    }
  };

  const handleDeletePreset = async (id: string) => {
    try {
      await deleteStudioPreset(id);
      setPresets((prev) => prev.filter((p) => p.id !== id));
      flash('Deleted preset.');
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to delete preset.');
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_STUDIO_ASSET_BYTES) {
      flashError(`File is too large. Keep uploads under ${Math.round(MAX_STUDIO_ASSET_BYTES / 1000)} KB.`);
      return;
    }
    const mime = file.type || (file.name.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : '');
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      flashError('Unsupported image format. Use PNG, JPG, JPEG, SVG, GIF, or WebP.');
      return;
    }
    setUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await uploadStudioAsset({
        name: file.name,
        kind: 'image',
        mimeType: mime,
        folder: uploadFolder || 'general',
        tags: uploadTags,
        dataBase64,
      });
      setAssets((prev) => [res.asset, ...prev]);
      setLibraryFilter('uploads');
      flash(`Uploaded "${res.asset.name}".`);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleFontUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_STUDIO_ASSET_BYTES) {
      flashError(`Font is too large. Keep fonts under ${Math.round(MAX_STUDIO_ASSET_BYTES / 1000)} KB.`);
      return;
    }
    const lower = file.name.toLowerCase();
    const mime =
      file.type ||
      (lower.endsWith('.woff2')
        ? 'font/woff2'
        : lower.endsWith('.woff')
          ? 'font/woff'
          : lower.endsWith('.otf')
            ? 'font/otf'
            : 'font/ttf');
    setUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await uploadStudioAsset({
        name: file.name,
        kind: 'font',
        mimeType: mime,
        folder: 'fonts',
        tags: uploadTags || 'font',
        dataBase64,
      });
      setAssets((prev) => [res.asset, ...prev]);
      const safeName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'CustomFont';
      updateTypography({ customFontName: safeName, customFontUrl: res.asset.url });
      flash(`Uploaded and applied font "${safeName}".`);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Font upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleToggleUploadedFav = async (asset: StudioAsset) => {
    try {
      const res = await updateStudioAsset(asset.id, { favorite: !asset.favorite });
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? res.asset : a)));
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Could not update favorite.');
    }
  };

  const handleDeleteAsset = async (asset: StudioAsset) => {
    try {
      await deleteStudioAsset(asset.id);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      flash(`Deleted "${asset.name}".`);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const toggleLocalFav = (id: string) => {
    setLocalFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Pointer drag and resize handlers
  const handleElementPointerDown = useCallback(
    (el: StudioElement, e: ReactPointerEvent<HTMLDivElement>) => {
      setContextMenu(null);
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      if (!canvasRect) return;

      const isMulti = e.shiftKey || e.ctrlKey || e.metaKey;
      let nextIds: string[];
      if (isMulti) {
        nextIds = selectedIds.includes(el.id)
          ? selectedIds.filter((id) => id !== el.id)
          : [...selectedIds, el.id];
      } else if (el.groupId) {
        nextIds = draft.elements.filter((item) => item.groupId === el.groupId).map((i) => i.id);
      } else if (selectedIds.includes(el.id)) {
        nextIds = selectedIds;
      } else {
        nextIds = [el.id];
      }
      setSelectedIds(nextIds);
      setRightTab('element');

      if (el.locked) return;
      const moveTargets = draft.elements.filter((item) => nextIds.includes(item.id) && !item.locked);
      if (moveTargets.length === 0) return;

      interactionRef.current = {
        type: 'drag',
        startX: e.clientX,
        startY: e.clientY,
        canvasW: canvasRect.width,
        canvasH: canvasRect.height,
        initial: moveTargets.map((item) => ({
          id: item.id,
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height,
        })),
        snapshot: cloneConfig(draft),
      };
    },
    [draft, selectedIds]
  );

  const handleElementResizePointerDown = useCallback(
    (el: StudioElement, e: ReactPointerEvent<HTMLDivElement>) => {
      if (el.locked) return;
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      if (!canvasRect) return;
      interactionRef.current = {
        type: 'resize',
        startX: e.clientX,
        startY: e.clientY,
        canvasW: canvasRect.width,
        canvasH: canvasRect.height,
        initial: [{ id: el.id, x: el.x, y: el.y, width: el.width, height: el.height }],
        snapshot: cloneConfig(draft),
      };
    },
    [draft]
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const state = interactionRef.current;
      if (!state) return;
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      const scale = zoom / 100 || 1;

      if (state.type === 'drag') {
        const pctX = (dx / Math.max(1, state.canvasW)) * 100;
        const pctY = (dy / Math.max(1, state.canvasH)) * 100;
        setDraft((prev) => ({
          ...prev,
          elements: prev.elements.map((el) => {
            const init = state.initial.find((item) => item.id === el.id);
            if (!init) return el;
            return {
              ...el,
              x: Math.round(Math.max(-5, Math.min(95, init.x + pctX)) * 10) / 10,
              y: Math.round(Math.max(-5, Math.min(95, init.y + pctY)) * 10) / 10,
            };
          }),
        }));
      } else {
        const init = state.initial[0];
        if (!init) return;
        const nextWidth = Math.round(Math.max(32, Math.min(1100, init.width + dx / scale)));
        const nextHeight =
          init.height !== null
            ? Math.round(Math.max(24, Math.min(820, init.height + dy / scale)))
            : null;
        setDraft((prev) => ({
          ...prev,
          elements: prev.elements.map((el) =>
            el.id === init.id ? { ...el, width: nextWidth, height: nextHeight } : el
          ),
        }));
      }
    };

    const onUp = () => {
      const state = interactionRef.current;
      if (!state) return;
      interactionRef.current = null;
      setHistoryPast((past) => [...past.slice(-39), state.snapshot]);
      setHistoryFuture([]);
      setDirty(true);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [zoom]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;

      if (e.key === 'Escape') {
        setContextMenu(null);
        if (fullscreen) setFullscreen(false);
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && e.key.toLowerCase() === 'z' && e.shiftKey) || (mod && e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c' && selectedIds.length > 0) {
        setClipboard(draft.elements.filter((el) => selectedIds.includes(el.id)));
        flash('Copied selection.');
        return;
      }
      if (mod && e.key.toLowerCase() === 'v' && clipboard.length > 0) {
        e.preventDefault();
        const topZ = draft.elements.reduce((m, el) => Math.max(m, el.zIndex), 10);
        const pasted = clipboard.map((el, i) => ({
          ...JSON.parse(JSON.stringify(el)) as StudioElement,
          id: uid('el'),
          x: Math.min(92, el.x + 2.5),
          y: Math.min(92, el.y + 2.5),
          zIndex: topZ + i + 1,
          locked: false,
        }));
        commitDraft((prev) => ({ ...prev, elements: [...prev.elements, ...pasted] }));
        setSelectedIds(pasted.map((p) => p.id));
        flash('Pasted elements.');
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        deleteSelection();
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && selectedIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 2 : 0.5;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        updateSelectedElements((el) =>
          el.locked
            ? el
            : {
                ...el,
                x: Math.round(Math.max(-5, Math.min(95, el.x + dx)) * 10) / 10,
                y: Math.round(Math.max(-5, Math.min(95, el.y + dy)) * 10) / 10,
              }
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    clipboard,
    commitDraft,
    deleteSelection,
    draft.elements,
    duplicateSelection,
    flash,
    fullscreen,
    handleRedo,
    handleUndo,
    selectedIds,
    updateSelectedElements,
  ]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [contextMenu]);

  // Live merged configs for previewing the actual Sugumwah site
  const mergedPreviewConfigs = useMemo(() => {
    const out = {} as Record<StudioScope, StudioConfig>;
    for (const scope of STUDIO_SCOPES) {
      out[scope] =
        scope === activeScope
          ? draft
          : records?.[scope]?.draft || records?.[scope]?.published || createEmptyStudioConfig();
    }
    return out;
  }, [activeScope, draft, records]);

  const sortedLayers = useMemo(
    () => [...draft.elements].sort((a, b) => b.zIndex - a.zIndex),
    [draft.elements]
  );

  const folders = useMemo(() => {
    const set = new Set<string>(['general']);
    for (const a of assets) if (a.folder) set.add(a.folder);
    for (const p of presets) if (p.folder) set.add(p.folder);
    return Array.from(set).sort();
  }, [assets, presets]);

  const query = searchQuery.trim().toLowerCase();
  const filteredBuiltIns = useMemo(() => {
    if (libraryFilter === 'uploads' || libraryFilter === 'presets') return [];
    return BUILT_IN_ASSETS.filter((asset) => {
      if (libraryFilter === 'favorites' && !localFavorites.includes(asset.id)) return false;
      if (libraryFilter !== 'all' && libraryFilter !== 'favorites' && asset.category !== libraryFilter) {
        return false;
      }
      if (!query) return true;
      return (
        asset.name.toLowerCase().includes(query) ||
        asset.category.toLowerCase().includes(query) ||
        asset.tags.some((t) => t.toLowerCase().includes(query))
      );
    });
  }, [libraryFilter, localFavorites, query]);

  const filteredUploads = useMemo(() => {
    if (libraryFilter !== 'all' && libraryFilter !== 'uploads' && libraryFilter !== 'favorites') {
      return [];
    }
    return assets.filter((asset) => {
      if (libraryFilter === 'favorites' && !asset.favorite) return false;
      if (folderFilter !== 'all' && asset.folder !== folderFilter) return false;
      if (!query) return true;
      return (
        asset.name.toLowerCase().includes(query) ||
        asset.folder.toLowerCase().includes(query) ||
        asset.tags.toLowerCase().includes(query)
      );
    });
  }, [assets, folderFilter, libraryFilter, query]);

  const filteredPresets = useMemo(() => {
    if (libraryFilter !== 'presets' && libraryFilter !== 'all') return [];
    return presets.filter((preset) => {
      if (folderFilter !== 'all' && preset.folder !== folderFilter) return false;
      if (!query) return true;
      return preset.name.toLowerCase().includes(query) || preset.folder.toLowerCase().includes(query);
    });
  }, [folderFilter, libraryFilter, presets, query]);

  const uploadedFonts = useMemo(() => assets.filter((a) => a.kind === 'font'), [assets]);
  const uploadedImages = useMemo(() => assets.filter((a) => a.kind === 'image'), [assets]);
  const scopeRevisions = useMemo(
    () => revisions.filter((r) => r.scope === activeScope).slice(0, 12),
    [activeScope, revisions]
  );

  const bg = draft.background || createDefaultBackground();
  const typo = draft.typography || createDefaultTypography();

  if (loading) {
    return (
      <div className="border-2 border-[#023e8a] bg-[#fff] p-6 text-xs text-[#023e8a]">
        Loading Website Studio...
      </div>
    );
  }

  return (
    <div className={`ws-root ${fullscreen ? 'ws-fullscreen' : ''}`}>
      {/* Hidden file inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,image/gif,image/webp"
        className="hidden"
        onChange={handleImageUpload}
      />
      <input
        ref={fontInputRef}
        type="file"
        accept=".woff2,.woff,.ttf,.otf"
        className="hidden"
        onChange={handleFontUpload}
      />

      {/* Top Toolbar */}
      <div className="ws-toolbar">
        <div className="ws-toolbar-group">
          <label className="flex items-center gap-1.5 text-[11px] font-bold">
            <span>Editing</span>
            <select
              value={activeScope}
              onChange={(e) => switchScope(e.target.value as StudioScope)}
              className="ws-select"
            >
              {STUDIO_SCOPES.map((s) => (
                <option key={s} value={s}>
                  {SCOPE_LABELS[s]}
                </option>
              ))}
            </select>
          </label>

          {activeScope === 'global' && (
            <label className="flex items-center gap-1.5 text-[11px]">
              <span>Preview on</span>
              <select
                value={globalPreviewPage}
                onChange={(e) =>
                  setGlobalPreviewPage(e.target.value as Exclude<StudioScope, 'global'>)
                }
                className="ws-select"
              >
                <option value="home">Homepage</option>
                <option value="gallery">Gallery</option>
                <option value="diary">Diary</option>
                <option value="messages">Messaging</option>
              </select>
            </label>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`ws-btn ${viewport === 'desktop' ? 'ws-btn-active' : ''}`}
              title="Desktop preview"
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport('tablet')}
              className={`ws-btn ${viewport === 'tablet' ? 'ws-btn-active' : ''}`}
              title="Tablet preview"
            >
              <Tablet className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`ws-btn ${viewport === 'mobile' ? 'ws-btn-active' : ''}`}
              title="Mobile preview"
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
          </div>

          <label className="flex items-center gap-1 text-[10px]">
            <span>{zoom}%</span>
            <input
              type="range"
              min={50}
              max={150}
              step={5}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-20"
            />
          </label>
        </div>

        <div className="ws-toolbar-group">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyPast.length === 0}
            className="ws-btn"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyFuture.length === 0}
            className="ws-btn"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCleanPreview((v) => !v)}
            className={`ws-btn ${cleanPreview ? 'ws-btn-active' : ''}`}
          >
            {cleanPreview ? 'Show panels' : 'Clean preview'}
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="ws-btn"
            title="Toggle fullscreen"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <label className="ws-check text-[10px]">
            <input
              type="checkbox"
              checked={autosaveEnabled}
              onChange={(e) => setAutosaveEnabled(e.target.checked)}
            />
            autosave
          </label>
          <button
            type="button"
            onClick={() => void handleSaveDraft(false)}
            disabled={saving}
            className="ws-btn"
          >
            <Save className="h-3.5 w-3.5" />
            Save draft
          </button>
          <button
            type="button"
            onClick={handleRevert}
            disabled={saving || !records?.[activeScope]?.hasPreviousPublished}
            className="ws-btn"
          >
            Revert
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={saving}
            className="ws-btn ws-btn-primary"
          >
            Publish
          </button>
        </div>
      </div>

      {/* Status strip */}
      {(statusMsg || errorMsg) && (
        <div
          className={`mt-2 border px-2.5 py-1.5 text-[11px] ${
            errorMsg
              ? 'border-[#900] bg-[#fff5f5] text-[#900]'
              : 'border-[#023e8a] bg-[#e4f9ff] text-[#023e8a]'
          }`}
        >
          {errorMsg || statusMsg}
        </div>
      )}

      {/* Three-Panel Workbench */}
      <div className={`ws-workbench ${cleanPreview ? 'ws-clean' : ''}`}>
        {/* LEFT PANEL: Graphics Library & Layers */}
        {!cleanPreview && (
          <aside className="ws-panel" aria-label="Studio assets and layers">
            <div className="ws-panel-tabs">
              <button
                type="button"
                className={`ws-panel-tab ${leftTab === 'graphics' ? 'active' : ''}`}
                onClick={() => setLeftTab('graphics')}
              >
                Graphics
              </button>
              <button
                type="button"
                className={`ws-panel-tab ${leftTab === 'layers' ? 'active' : ''}`}
                onClick={() => setLeftTab('layers')}
              >
                Layers ({draft.elements.length})
              </button>
            </div>

            {leftTab === 'graphics' ? (
              <div className="ws-panel-body">
                {/* Quick add blocks */}
                <div className="ws-section">
                  <div className="ws-section-title">Quick add</div>
                  <div className="ws-chips">
                    {(
                      [
                        ['text', 'Text'],
                        ['widget', 'Widget'],
                        ['decor', 'Decor'],
                        ['html', 'HTML'],
                        ['spotify', 'Spotify'],
                        ['image', 'Image URL'],
                      ] as Array<[StudioElementKind, string]>
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => addElement(createBaseElement(kind, label))}
                        className="ws-chip"
                      >
                        + {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Upload image / font */}
                <div className="ws-section">
                  <div className="ws-section-title">Upload custom asset</div>
                  <div className="ws-grid-2">
                    <input
                      type="text"
                      value={uploadFolder}
                      onChange={(e) => setUploadFolder(e.target.value)}
                      placeholder="folder"
                      className="ws-input"
                    />
                    <input
                      type="text"
                      value={uploadTags}
                      onChange={(e) => setUploadTags(e.target.value)}
                      placeholder="tags"
                      className="ws-input"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => imageInputRef.current?.click()}
                      className="ws-btn flex-1 justify-center"
                    >
                      <Upload className="h-3 w-3" />
                      {uploading ? 'Uploading...' : 'Image / SVG / GIF'}
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fontInputRef.current?.click()}
                      className="ws-btn justify-center"
                    >
                      Font
                    </button>
                  </div>
                </div>

                {/* Search & filter */}
                <div className="ws-grid-2">
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="search graphics..."
                    className="ws-input"
                  />
                  <select
                    value={folderFilter}
                    onChange={(e) => setFolderFilter(e.target.value)}
                    className="ws-select"
                  >
                    <option value="all">All folders</option>
                    {folders.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ws-chips">
                  {BUILT_IN_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setLibraryFilter(cat.id)}
                      className={`ws-chip ${libraryFilter === cat.id ? 'active' : ''}`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Saved presets */}
                {filteredPresets.length > 0 && (
                  <div className="ws-section">
                    <div className="ws-section-title">Saved presets</div>
                    <div className="space-y-1.5">
                      {filteredPresets.map((preset) => (
                        <div
                          key={preset.id}
                          className="flex items-center justify-between gap-1 border border-[#023e8a] bg-[#fff] p-1.5 text-[10px]"
                        >
                          <button
                            type="button"
                            onClick={() => addElement(preset.element)}
                            className="truncate text-left font-semibold hover:underline"
                          >
                            + {preset.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePreset(preset.id)}
                            className="text-[#900] hover:underline"
                            title="Delete preset"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Uploaded assets */}
                {filteredUploads.length > 0 && (
                  <div className="ws-section">
                    <div className="ws-section-title">Uploaded files</div>
                    <div className="ws-asset-grid">
                      {filteredUploads.map((asset) => (
                        <div key={asset.id} className="ws-asset-card">
                          <div
                            className="ws-asset-thumb"
                            onClick={() => addUploadedAsset(asset)}
                            title="Click to add or apply"
                          >
                            {asset.kind === 'font' ? (
                              <span className="font-bold">Aa font</span>
                            ) : (
                              <img src={asset.url} alt={asset.name} />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-semibold">{asset.name}</span>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleToggleUploadedFav(asset)}
                                title="Favorite"
                              >
                                <Star
                                  className="h-3 w-3"
                                  fill={asset.favorite ? '#00b4d8' : 'none'}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteAsset(asset)}
                                className="text-[#900]"
                                title="Delete"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Built-in graphics */}
                {filteredBuiltIns.length > 0 && (
                  <div className="ws-asset-grid">
                    {filteredBuiltIns.map((asset) => {
                      const fav = localFavorites.includes(asset.id);
                      return (
                        <div key={asset.id} className="ws-asset-card">
                          <div
                            className="ws-asset-thumb"
                            onClick={() => addBuiltInGraphic(asset)}
                            title={
                              asset.isPattern
                                ? 'Click to apply as background pattern'
                                : asset.isCursor
                                  ? 'Click to apply as mouse cursor'
                                  : 'Click to place on page'
                            }
                          >
                            <img
                              src={asset.url}
                              alt={asset.name}
                              className={asset.pixelated ? 'pixelated' : ''}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate" title={asset.name}>
                              {asset.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleLocalFav(asset.id)}
                              title="Favorite"
                              className="shrink-0"
                            >
                              <Star className="h-3 w-3" fill={fav ? '#00b4d8' : 'none'} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {filteredBuiltIns.length === 0 &&
                  filteredUploads.length === 0 &&
                  filteredPresets.length === 0 && (
                    <p className="py-4 text-center text-[11px] text-[#023e8a]/65">
                      No matching graphics in this filter.
                    </p>
                  )}
              </div>
            ) : (
              <div className="ws-panel-body">
                {selectedIds.length >= 2 && (
                  <button type="button" onClick={toggleGroupSelection} className="ws-btn justify-center">
                    Group / ungroup selected ({selectedIds.length})
                  </button>
                )}
                {sortedLayers.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[#023e8a]/65">
                    No elements on this layer yet. Click any graphic on the Graphics tab to place it.
                  </p>
                ) : (
                  sortedLayers.map((el) => {
                    const selected = selectedIds.includes(el.id);
                    return (
                      <div
                        key={el.id}
                        className={`ws-layer-item ${selected ? 'selected' : ''}`}
                        onClick={(e) => {
                          if (e.shiftKey || e.ctrlKey || e.metaKey) {
                            setSelectedIds((prev) =>
                              prev.includes(el.id)
                                ? prev.filter((id) => id !== el.id)
                                : [...prev, el.id]
                            );
                          } else {
                            setSelectedIds([el.id]);
                          }
                          setRightTab('element');
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-semibold">{el.label}</span>
                          <span className="shrink-0 text-[9px] opacity-70">
                            {el.layerRole === 'behind-text' ? 'bg' : 'fg'} z{el.zIndex}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                commitDraft((prev) => ({
                                  ...prev,
                                  elements: prev.elements.map((item) =>
                                    item.id === el.id ? { ...item, visible: !item.visible } : item
                                  ),
                                }));
                              }}
                              title="Toggle visibility"
                            >
                              {el.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 opacity-50" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                commitDraft((prev) => ({
                                  ...prev,
                                  elements: prev.elements.map((item) =>
                                    item.id === el.id ? { ...item, locked: !item.locked } : item
                                  ),
                                }));
                              }}
                              title="Toggle lock"
                            >
                              {el.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3 opacity-55" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                shiftLayer(el.id, 1);
                              }}
                              title="Bring forward"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                shiftLayer(el.id, -1);
                              }}
                              title="Send backward"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedIds([el.id]);
                                duplicateSelection();
                              }}
                              title="Duplicate"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                commitDraft((prev) => ({
                                  ...prev,
                                  elements: prev.elements.filter((item) => item.id !== el.id),
                                }));
                                setSelectedIds((prev) => prev.filter((id) => id !== el.id));
                              }}
                              className="text-[#900]"
                              title="Delete"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </aside>
        )}

        {/* CENTER PANEL: Real Live Website Preview */}
        <section className="ws-stage-shell" aria-label="Live website preview">
          <div className="ws-stage-meta">
            <span>
              Live preview: {SCOPE_LABELS[previewPage]} ({VIEWPORT_WIDTHS[viewport]}px)
            </span>
            <span>
              {dirty ? 'unsaved changes' : saving ? 'saving...' : 'draft synced'}
              {selectedIds.length > 0 ? `, ${selectedIds.length} selected` : ''}
            </span>
          </div>

          <div
            className="ws-stage-scroll"
            onPointerDown={() => {
              setSelectedIds([]);
              setContextMenu(null);
            }}
          >
            <div
              ref={canvasRef}
              className="ws-canvas-frame sugumwah-ws-preview-root"
              style={{
                width: `${VIEWPORT_WIDTHS[viewport]}px`,
                transform: `scale(${zoom / 100})`,
                marginBottom: zoom < 100 ? `-${Math.round((1 - zoom / 100) * 600)}px` : undefined,
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <PublicPagePreview
                page={previewPage}
                albums={albums}
                spotifyEmbedUrl={spotifyEmbedUrl}
              />
              <SiteOverlays
                scope={previewPage}
                configs={mergedPreviewConfigs}
                previewMode={!cleanPreview}
                rootSelector=".sugumwah-ws-preview-root"
                selectedIds={cleanPreview ? [] : selectedIds}
                onElementPointerDown={handleElementPointerDown}
                onElementResizePointerDown={handleElementResizePointerDown}
                onElementContextMenu={(el, e: ReactMouseEvent<HTMLDivElement>) => {
                  if (!selectedIds.includes(el.id)) setSelectedIds([el.id]);
                  setContextMenu({ x: e.clientX, y: e.clientY, elementId: el.id });
                }}
              />
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: Element / Effects & Animation / Page Styling */}
        {!cleanPreview && (
          <aside className="ws-panel" aria-label="Inspector">
            <div className="ws-panel-tabs">
              <button
                type="button"
                className={`ws-panel-tab ${rightTab === 'element' ? 'active' : ''}`}
                onClick={() => setRightTab('element')}
              >
                Element
              </button>
              <button
                type="button"
                className={`ws-panel-tab ${rightTab === 'effects' ? 'active' : ''}`}
                onClick={() => setRightTab('effects')}
              >
                Effects
              </button>
              <button
                type="button"
                className={`ws-panel-tab ${rightTab === 'page' ? 'active' : ''}`}
                onClick={() => setRightTab('page')}
              >
                Page
              </button>
            </div>

            <div className="ws-panel-body">
              {rightTab === 'element' && (
                <>
                  {!primaryElement ? (
                    <div className="ws-section">
                      <p className="text-[11px] text-[#023e8a]/80">
                        Select any graphic or element on the live preview or in Layers to edit its
                        position, size, colors, link, and content.
                      </p>
                      <p className="text-[10px] text-[#023e8a]/65">
                        Shortcuts: Arrows nudge, Shift+Arrows nudge further, Ctrl+D duplicates,
                        Delete removes, Ctrl+Z undoes, right-click opens actions.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="ws-section">
                        <div className="ws-section-title">Identity and placement</div>
                        <label className="ws-field">
                          <span>Label</span>
                          <input
                            type="text"
                            value={primaryElement.label}
                            onChange={(e) => updatePrimary({ label: e.target.value })}
                            className="ws-input"
                          />
                        </label>
                        <div className="ws-grid-2">
                          <label className="ws-field">
                            <span>Position mode</span>
                            <select
                              value={primaryElement.positionMode}
                              onChange={(e) =>
                                updatePrimary({
                                  positionMode: e.target.value as 'page' | 'viewport',
                                })
                              }
                              className="ws-select"
                            >
                              <option value="page">Page scroll</option>
                              <option value="viewport">Fixed viewport</option>
                            </select>
                          </label>
                          <label className="ws-field">
                            <span>Layer role</span>
                            <select
                              value={primaryElement.layerRole}
                              onChange={(e) =>
                                updatePrimary({
                                  layerRole: e.target.value as 'front' | 'behind-text',
                                })
                              }
                              className="ws-select"
                            >
                              <option value="front">Front overlay</option>
                              <option value="behind-text">Behind text</option>
                            </select>
                          </label>
                        </div>
                        <div className="ws-grid-2">
                          <label className="ws-field">
                            <span>X (%)</span>
                            <input
                              type="number"
                              step={0.5}
                              value={primaryElement.x}
                              onChange={(e) => updatePrimary({ x: Number(e.target.value) })}
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Y (%)</span>
                            <input
                              type="number"
                              step={0.5}
                              value={primaryElement.y}
                              onChange={(e) => updatePrimary({ y: Number(e.target.value) })}
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Width (px)</span>
                            <input
                              type="number"
                              value={primaryElement.width}
                              onChange={(e) => updatePrimary({ width: Number(e.target.value) })}
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Height (px)</span>
                            <input
                              type="number"
                              value={primaryElement.height ?? ''}
                              placeholder="auto"
                              onChange={(e) =>
                                updatePrimary({
                                  height: e.target.value === '' ? null : Number(e.target.value),
                                })
                              }
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Rotation (deg)</span>
                            <input
                              type="number"
                              value={primaryElement.rotation}
                              onChange={(e) => updatePrimary({ rotation: Number(e.target.value) })}
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Opacity ({Math.round(primaryElement.opacity * 100)}%)</span>
                            <input
                              type="range"
                              min={0.05}
                              max={1}
                              step={0.05}
                              value={primaryElement.opacity}
                              onChange={(e) => updatePrimary({ opacity: Number(e.target.value) })}
                            />
                          </label>
                          <label className="ws-field">
                            <span>Margin (px)</span>
                            <input
                              type="number"
                              value={primaryElement.margin}
                              onChange={(e) => updatePrimary({ margin: Number(e.target.value) })}
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Padding (px)</span>
                            <input
                              type="number"
                              value={primaryElement.padding}
                              onChange={(e) => updatePrimary({ padding: Number(e.target.value) })}
                              className="ws-input"
                            />
                          </label>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <label className="ws-check">
                            <input
                              type="checkbox"
                              checked={primaryElement.flipX}
                              onChange={(e) => updatePrimary({ flipX: e.target.checked })}
                            />
                            flip X
                          </label>
                          <label className="ws-check">
                            <input
                              type="checkbox"
                              checked={primaryElement.flipY}
                              onChange={(e) => updatePrimary({ flipY: e.target.checked })}
                            />
                            flip Y
                          </label>
                          <label className="ws-check">
                            <input
                              type="checkbox"
                              checked={primaryElement.locked}
                              onChange={(e) => updatePrimary({ locked: e.target.checked })}
                            />
                            locked
                          </label>
                          <label className="ws-check">
                            <input
                              type="checkbox"
                              checked={primaryElement.hideOnMobile}
                              onChange={(e) => updatePrimary({ hideOnMobile: e.target.checked })}
                            />
                            hide mobile
                          </label>
                        </div>
                        <label className="ws-field">
                          <span>Click link URL (optional)</span>
                          <input
                            type="url"
                            value={primaryElement.linkUrl}
                            placeholder="https://..."
                            onChange={(e) => updatePrimary({ linkUrl: e.target.value })}
                            className="ws-input"
                          />
                        </label>
                      </div>

                      {/* Box & Text styling */}
                      <div className="ws-section">
                        <div className="ws-section-title">Box and text style</div>
                        <div className="ws-grid-3">
                          <label className="ws-field">
                            <span>Bg</span>
                            <input
                              type="text"
                              value={primaryElement.bgColor}
                              onChange={(e) => updatePrimary({ bgColor: e.target.value })}
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Text</span>
                            <input
                              type="color"
                              value={primaryElement.textColor}
                              onChange={(e) => updatePrimary({ textColor: e.target.value })}
                              className="h-7 w-full border border-[#023e8a]"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Border</span>
                            <input
                              type="color"
                              value={primaryElement.borderColor}
                              onChange={(e) => updatePrimary({ borderColor: e.target.value })}
                              className="h-7 w-full border border-[#023e8a]"
                            />
                          </label>
                        </div>
                        <div className="ws-grid-3">
                          <label className="ws-field">
                            <span>Style</span>
                            <select
                              value={primaryElement.borderStyle}
                              onChange={(e) =>
                                updatePrimary({
                                  borderStyle: e.target.value as StudioElement['borderStyle'],
                                })
                              }
                              className="ws-select"
                            >
                              <option value="none">none</option>
                              <option value="solid">solid</option>
                              <option value="dashed">dashed</option>
                              <option value="dotted">dotted</option>
                              <option value="double">double</option>
                            </select>
                          </label>
                          <label className="ws-field">
                            <span>Width</span>
                            <input
                              type="number"
                              min={0}
                              max={12}
                              value={primaryElement.borderWidth}
                              onChange={(e) =>
                                updatePrimary({ borderWidth: Number(e.target.value) })
                              }
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Radius</span>
                            <input
                              type="number"
                              min={0}
                              max={64}
                              value={primaryElement.borderRadius}
                              onChange={(e) =>
                                updatePrimary({ borderRadius: Number(e.target.value) })
                              }
                              className="ws-input"
                            />
                          </label>
                        </div>
                        <div className="ws-grid-3">
                          <label className="ws-field">
                            <span>Font px</span>
                            <input
                              type="number"
                              min={10}
                              max={64}
                              value={primaryElement.fontSize}
                              onChange={(e) => updatePrimary({ fontSize: Number(e.target.value) })}
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Weight</span>
                            <select
                              value={primaryElement.fontWeight}
                              onChange={(e) =>
                                updatePrimary({
                                  fontWeight: e.target.value as 'normal' | 'bold',
                                })
                              }
                              className="ws-select"
                            >
                              <option value="normal">normal</option>
                              <option value="bold">bold</option>
                            </select>
                          </label>
                          <label className="ws-field">
                            <span>Align</span>
                            <select
                              value={primaryElement.align}
                              onChange={(e) =>
                                updatePrimary({
                                  align: e.target.value as 'left' | 'center' | 'right',
                                })
                              }
                              className="ws-select"
                            >
                              <option value="left">left</option>
                              <option value="center">center</option>
                              <option value="right">right</option>
                            </select>
                          </label>
                        </div>
                      </div>

                      {/* Kind-specific content */}
                      <div className="ws-section">
                        <div className="ws-section-title">Content ({primaryElement.kind})</div>
                        {(primaryElement.kind === 'text' ||
                          primaryElement.kind === 'sticker' ||
                          primaryElement.kind === 'decor' ||
                          primaryElement.kind === 'widget') && (
                          <label className="ws-field">
                            <span>Text</span>
                            <textarea
                              rows={3}
                              value={primaryElement.content}
                              onChange={(e) => updatePrimary({ content: e.target.value })}
                              className="ws-textarea"
                            />
                          </label>
                        )}
                        {primaryElement.kind === 'decor' && (
                          <label className="ws-field">
                            <span>Decor variant</span>
                            <select
                              value={primaryElement.decorVariant}
                              onChange={(e) =>
                                updatePrimary({
                                  decorVariant: e.target.value as StudioDecorVariant,
                                })
                              }
                              className="ws-select"
                            >
                              <option value="tape">tape</option>
                              <option value="divider">divider</option>
                              <option value="ribbon">ribbon</option>
                              <option value="frame">frame</option>
                              <option value="stars">stars</option>
                            </select>
                          </label>
                        )}
                        {primaryElement.kind === 'widget' && (
                          <label className="ws-field">
                            <span>Widget type</span>
                            <select
                              value={primaryElement.widgetType}
                              onChange={(e) =>
                                updatePrimary({ widgetType: e.target.value as StudioWidgetType })
                              }
                              className="ws-select"
                            >
                              <option value="note">note</option>
                              <option value="mood">mood</option>
                              <option value="clock">clock</option>
                              <option value="links">links</option>
                              <option value="stamp">stamp</option>
                            </select>
                          </label>
                        )}
                        {(primaryElement.kind === 'image' ||
                          primaryElement.kind === 'gif' ||
                          primaryElement.kind === 'graphic' ||
                          primaryElement.kind === 'spotify' ||
                          primaryElement.kind === 'sticker') && (
                          <>
                            <label className="ws-field">
                              <span>
                                {primaryElement.kind === 'spotify' ? 'Spotify URL' : 'Image / GIF URL'}
                              </span>
                              <input
                                type="url"
                                value={primaryElement.url}
                                placeholder="https://... or /api/public/studio/assets/..."
                                onChange={(e) =>
                                  updatePrimary({ url: e.target.value, assetId: '' })
                                }
                                className="ws-input"
                              />
                            </label>
                            {primaryElement.kind !== 'spotify' && (
                              <label className="ws-field">
                                <span>Caption</span>
                                <input
                                  type="text"
                                  value={primaryElement.caption}
                                  onChange={(e) => updatePrimary({ caption: e.target.value })}
                                  className="ws-input"
                                />
                              </label>
                            )}
                          </>
                        )}
                        {primaryElement.kind === 'html' && (
                          <>
                            <p className="text-[10px] text-[#023e8a]/75">
                              Renders inside an isolated iframe sandbox with scripts disabled.
                            </p>
                            <label className="ws-field">
                              <span>HTML</span>
                              <textarea
                                rows={5}
                                value={primaryElement.customHtml}
                                onChange={(e) => updatePrimary({ customHtml: e.target.value })}
                                className="ws-textarea"
                              />
                            </label>
                            <label className="ws-field">
                              <span>Scoped CSS</span>
                              <textarea
                                rows={4}
                                value={primaryElement.customCss}
                                onChange={(e) => updatePrimary({ customCss: e.target.value })}
                                className="ws-textarea"
                              />
                            </label>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={duplicateSelection} className="ws-btn">
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveAsPreset(primaryElement)}
                          className="ws-btn"
                        >
                          Save preset
                        </button>
                        <button type="button" onClick={resetPrimaryElement} className="ws-btn">
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={deleteSelection}
                          className="ws-btn ws-btn-danger"
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}

              {rightTab === 'effects' && (
                <>
                  {!primaryElement ? (
                    <div className="ws-section">
                      <p className="text-[11px] text-[#023e8a]/80">
                        Select an element first to customize glow, glitter, VHS, CRT, clip shapes,
                        hover behavior, and animations.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="ws-section">
                        <div className="ws-section-title">Visual effects</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              ['glitter', 'Glitter sparkle'],
                              ['glow', 'Neon glow'],
                              ['textShadow', 'Text shadow'],
                              ['textOutline', 'Text outline'],
                              ['boxShadow', 'Box shadow'],
                              ['vhs', 'VHS flicker'],
                              ['crt', 'CRT screen'],
                              ['scanlines', 'Scanlines'],
                              ['chromatic', 'Chromatic RGB'],
                              ['grain', 'Film grain'],
                              ['vintage', 'Vintage wash'],
                              ['holographic', 'Holographic'],
                            ] as Array<[keyof StudioEffects, string]>
                          ).map(([key, label]) => (
                            <label key={key} className="ws-check text-[10px]">
                              <input
                                type="checkbox"
                                checked={Boolean(primaryElement.effects[key])}
                                onChange={(e) =>
                                  updatePrimaryEffects({ [key]: e.target.checked } as Partial<StudioEffects>)
                                }
                              />
                              {label}
                            </label>
                          ))}
                        </div>

                        {primaryElement.effects.glow && (
                          <div className="ws-grid-2">
                            <label className="ws-field">
                              <span>Glow color</span>
                              <input
                                type="color"
                                value={primaryElement.effects.glowColor}
                                onChange={(e) =>
                                  updatePrimaryEffects({ glowColor: e.target.value })
                                }
                                className="h-7 w-full border border-[#023e8a]"
                              />
                            </label>
                            <label className="ws-field">
                              <span>Glow strength ({primaryElement.effects.glowStrength})</span>
                              <input
                                type="range"
                                min={2}
                                max={36}
                                value={primaryElement.effects.glowStrength}
                                onChange={(e) =>
                                  updatePrimaryEffects({ glowStrength: Number(e.target.value) })
                                }
                              />
                            </label>
                          </div>
                        )}

                        {primaryElement.effects.boxShadow && (
                          <div className="ws-grid-2">
                            <label className="ws-field">
                              <span>Shadow color</span>
                              <input
                                type="color"
                                value={primaryElement.effects.boxShadowColor}
                                onChange={(e) =>
                                  updatePrimaryEffects({ boxShadowColor: e.target.value })
                                }
                                className="h-7 w-full border border-[#023e8a]"
                              />
                            </label>
                            <label className="ws-field">
                              <span>Blur ({primaryElement.effects.boxShadowBlur}px)</span>
                              <input
                                type="range"
                                min={0}
                                max={32}
                                value={primaryElement.effects.boxShadowBlur}
                                onChange={(e) =>
                                  updatePrimaryEffects({ boxShadowBlur: Number(e.target.value) })
                                }
                              />
                            </label>
                            <label className="ws-field">
                              <span>Offset X</span>
                              <input
                                type="number"
                                value={primaryElement.effects.boxShadowOffsetX}
                                onChange={(e) =>
                                  updatePrimaryEffects({ boxShadowOffsetX: Number(e.target.value) })
                                }
                                className="ws-input"
                              />
                            </label>
                            <label className="ws-field">
                              <span>Offset Y</span>
                              <input
                                type="number"
                                value={primaryElement.effects.boxShadowOffsetY}
                                onChange={(e) =>
                                  updatePrimaryEffects({ boxShadowOffsetY: Number(e.target.value) })
                                }
                                className="ws-input"
                              />
                            </label>
                          </div>
                        )}

                        <div className="ws-grid-2">
                          <label className="ws-field">
                            <span>Sepia ({primaryElement.effects.sepia}%)</span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={primaryElement.effects.sepia}
                              onChange={(e) =>
                                updatePrimaryEffects({ sepia: Number(e.target.value) })
                              }
                            />
                          </label>
                          <label className="ws-field">
                            <span>Blur ({primaryElement.effects.blur}px)</span>
                            <input
                              type="range"
                              min={0}
                              max={12}
                              step={0.5}
                              value={primaryElement.effects.blur}
                              onChange={(e) =>
                                updatePrimaryEffects({ blur: Number(e.target.value) })
                              }
                            />
                          </label>
                          <label className="ws-field">
                            <span>Blend mode</span>
                            <select
                              value={primaryElement.effects.blendMode}
                              onChange={(e) =>
                                updatePrimaryEffects({
                                  blendMode: e.target.value as StudioBlendMode,
                                })
                              }
                              className="ws-select"
                            >
                              {['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'difference', 'exclusion'].map((m) => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>
                          </label>
                          <label className="ws-field">
                            <span>Clip shape</span>
                            <select
                              value={primaryElement.effects.clipShape}
                              onChange={(e) =>
                                updatePrimaryEffects({
                                  clipShape: e.target.value as StudioClipShape,
                                })
                              }
                              className="ws-select"
                            >
                              {['none', 'circle', 'rounded', 'diamond', 'hexagon', 'heart', 'star', 'polaroid', 'stamp'].map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <label className="ws-field">
                          <span>Hover effect</span>
                          <select
                            value={primaryElement.effects.hoverEffect}
                            onChange={(e) =>
                              updatePrimaryEffects({
                                hoverEffect: e.target.value as StudioHoverEffect,
                              })
                            }
                            className="ws-select"
                          >
                            {['none', 'lift', 'scale', 'glow', 'shake', 'rotate', 'rainbow', 'flip'].map((h) => (
                              <option key={h} value={h}>{h}</option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="ws-section">
                        <div className="ws-section-title">Animation</div>
                        <div className="ws-grid-2">
                          <label className="ws-field">
                            <span>Motion</span>
                            <select
                              value={primaryElement.animation.type}
                              onChange={(e) =>
                                updatePrimaryAnimation({
                                  type: e.target.value as StudioAnimationType,
                                })
                              }
                              className="ws-select"
                            >
                              {['none', 'float', 'spin', 'bounce', 'shake', 'blink', 'scroll', 'pulse', 'fade'].map((a) => (
                                <option key={a} value={a}>{a}</option>
                              ))}
                            </select>
                          </label>
                          <label className="ws-field">
                            <span>Trigger</span>
                            <select
                              value={primaryElement.animation.trigger}
                              onChange={(e) =>
                                updatePrimaryAnimation({
                                  trigger: e.target.value as StudioAnimation['trigger'],
                                })
                              }
                              className="ws-select"
                            >
                              <option value="load">On load</option>
                              <option value="hover">On hover</option>
                            </select>
                          </label>
                          <label className="ws-field">
                            <span>Duration (s)</span>
                            <input
                              type="number"
                              min={0.25}
                              max={20}
                              step={0.25}
                              value={primaryElement.animation.duration}
                              onChange={(e) =>
                                updatePrimaryAnimation({ duration: Number(e.target.value) })
                              }
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Delay (s)</span>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              step={0.25}
                              value={primaryElement.animation.delay}
                              onChange={(e) =>
                                updatePrimaryAnimation({ delay: Number(e.target.value) })
                              }
                              className="ws-input"
                            />
                          </label>
                          <label className="ws-field">
                            <span>Direction</span>
                            <select
                              value={primaryElement.animation.direction}
                              onChange={(e) =>
                                updatePrimaryAnimation({
                                  direction: e.target.value as StudioAnimation['direction'],
                                })
                              }
                              className="ws-select"
                            >
                              <option value="normal">normal</option>
                              <option value="reverse">reverse</option>
                              <option value="alternate">alternate</option>
                            </select>
                          </label>
                          <label className="ws-field">
                            <span>Repeat</span>
                            <select
                              value={primaryElement.animation.iteration}
                              onChange={(e) =>
                                updatePrimaryAnimation({
                                  iteration: e.target.value as StudioAnimation['iteration'],
                                })
                              }
                              className="ws-select"
                            >
                              <option value="infinite">infinite</option>
                              <option value="once">once</option>
                            </select>
                          </label>
                        </div>
                        <p className="text-[10px] text-[#023e8a]/65">
                          Animations respect prefers-reduced-motion automatically.
                        </p>
                      </div>
                    </>
                  )}
                </>
              )}

              {rightTab === 'page' && (
                <>
                  {/* Background customization */}
                  <div className="ws-section">
                    <div className="ws-section-title">Background ({SCOPE_LABELS[activeScope]})</div>
                    <div className="ws-grid-2">
                      <label className="ws-field">
                        <span>Mode</span>
                        <select
                          value={bg.mode}
                          onChange={(e) =>
                            updateBackground({ mode: e.target.value as StudioBackground['mode'] })
                          }
                          className="ws-select"
                        >
                          <option value="default">Default</option>
                          <option value="solid">Solid color</option>
                          <option value="gradient">Gradient</option>
                          <option value="pattern">Pattern tile</option>
                          <option value="image">Image or GIF</option>
                        </select>
                      </label>
                      <label className="ws-field">
                        <span>Base color</span>
                        <input
                          type="color"
                          value={bg.color.startsWith('#') ? bg.color : '#f2fbfe'}
                          onChange={(e) => updateBackground({ color: e.target.value })}
                          className="h-7 w-full border border-[#023e8a]"
                        />
                      </label>
                    </div>

                    {bg.mode === 'gradient' && (
                      <>
                        <div className="ws-grid-2">
                          <label className="ws-field">
                            <span>Type</span>
                            <select
                              value={bg.gradientType}
                              onChange={(e) =>
                                updateBackground({
                                  gradientType: e.target.value as 'linear' | 'radial',
                                })
                              }
                              className="ws-select"
                            >
                              <option value="linear">Linear</option>
                              <option value="radial">Radial</option>
                            </select>
                          </label>
                          <label className="ws-field">
                            <span>Angle ({bg.gradientAngle}deg)</span>
                            <input
                              type="number"
                              min={0}
                              max={360}
                              value={bg.gradientAngle}
                              onChange={(e) =>
                                updateBackground({ gradientAngle: Number(e.target.value) })
                              }
                              className="ws-input"
                            />
                          </label>
                        </div>
                        <div className="space-y-1">
                          {bg.gradientColors.map((color, idx) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={color}
                                onChange={(e) => {
                                  const next = [...bg.gradientColors];
                                  next[idx] = e.target.value;
                                  updateBackground({ gradientColors: next });
                                }}
                                className="h-6 w-10 border border-[#023e8a]"
                              />
                              <input
                                type="text"
                                value={color}
                                onChange={(e) => {
                                  const next = [...bg.gradientColors];
                                  next[idx] = e.target.value;
                                  updateBackground({ gradientColors: next });
                                }}
                                className="ws-input flex-1"
                              />
                              {bg.gradientColors.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBackground({
                                      gradientColors: bg.gradientColors.filter((_, i) => i !== idx),
                                    })
                                  }
                                  className="ws-btn ws-btn-danger"
                                >
                                  x
                                </button>
                              )}
                            </div>
                          ))}
                          {bg.gradientColors.length < 5 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateBackground({
                                  gradientColors: [...bg.gradientColors, '#00b4d8'],
                                })
                              }
                              className="ws-btn"
                            >
                              + Add stop
                            </button>
                          )}
                        </div>
                      </>
                    )}

                    {bg.mode === 'pattern' && (
                      <label className="ws-field">
                        <span>Pattern tile</span>
                        <select
                          value={bg.patternId}
                          onChange={(e) => updateBackground({ patternId: e.target.value })}
                          className="ws-select"
                        >
                          <option value="">Choose pattern</option>
                          {BUILT_IN_ASSETS.filter((a) => a.isPattern).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {bg.mode === 'image' && (
                      <>
                        <label className="ws-field">
                          <span>Image / GIF URL</span>
                          <input
                            type="url"
                            value={bg.imageUrl}
                            placeholder="https://... or /api/public/studio/assets/..."
                            onChange={(e) => updateBackground({ imageUrl: e.target.value })}
                            className="ws-input"
                          />
                        </label>
                        {uploadedImages.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value) updateBackground({ imageUrl: e.target.value });
                            }}
                            className="ws-select"
                          >
                            <option value="">Pick uploaded image</option>
                            {uploadedImages.map((img) => (
                              <option key={img.id} value={img.url}>
                                {img.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </>
                    )}

                    <div className="ws-grid-2">
                      <label className="ws-field">
                        <span>Size</span>
                        <select
                          value={bg.size}
                          onChange={(e) =>
                            updateBackground({ size: e.target.value as StudioBackground['size'] })
                          }
                          className="ws-select"
                        >
                          <option value="cover">cover</option>
                          <option value="contain">contain</option>
                          <option value="auto">auto</option>
                          <option value="tile">tile</option>
                        </select>
                      </label>
                      <label className="ws-field">
                        <span>Repeat</span>
                        <select
                          value={bg.repeat}
                          onChange={(e) =>
                            updateBackground({
                              repeat: e.target.value as StudioBackground['repeat'],
                            })
                          }
                          className="ws-select"
                        >
                          <option value="no-repeat">no-repeat</option>
                          <option value="repeat">repeat</option>
                          <option value="repeat-x">repeat-x</option>
                          <option value="repeat-y">repeat-y</option>
                        </select>
                      </label>
                      <label className="ws-field">
                        <span>Attachment</span>
                        <select
                          value={bg.attachment}
                          onChange={(e) =>
                            updateBackground({
                              attachment: e.target.value as 'scroll' | 'fixed',
                            })
                          }
                          className="ws-select"
                        >
                          <option value="scroll">scroll</option>
                          <option value="fixed">fixed</option>
                        </select>
                      </label>
                      <label className="ws-field">
                        <span>Opacity ({Math.round(bg.opacity * 100)}%)</span>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={bg.opacity}
                          onChange={(e) => updateBackground({ opacity: Number(e.target.value) })}
                        />
                      </label>
                      <label className="ws-field">
                        <span>Texture overlay</span>
                        <select
                          value={bg.overlayTexture}
                          onChange={(e) =>
                            updateBackground({
                              overlayTexture: e.target.value as StudioBackground['overlayTexture'],
                            })
                          }
                          className="ws-select"
                        >
                          {['none', 'grain', 'scanlines', 'crt', 'vhs', 'glitter', 'paper'].map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </label>
                      <label className="ws-field">
                        <span>Overlay ({Math.round(bg.overlayOpacity * 100)}%)</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={bg.overlayOpacity}
                          onChange={(e) =>
                            updateBackground({ overlayOpacity: Number(e.target.value) })
                          }
                        />
                      </label>
                      <label className="ws-field">
                        <span>Header bg</span>
                        <input
                          type="text"
                          value={bg.headerBg}
                          placeholder="inherit"
                          onChange={(e) => updateBackground({ headerBg: e.target.value })}
                          className="ws-input"
                        />
                      </label>
                      <label className="ws-field">
                        <span>Main bg</span>
                        <input
                          type="text"
                          value={bg.mainBg}
                          placeholder="inherit"
                          onChange={(e) => updateBackground({ mainBg: e.target.value })}
                          className="ws-input"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Typography & Cursors */}
                  <div className="ws-section">
                    <div className="ws-section-title">Typography and cursors</div>
                    <label className="ws-field">
                      <span>Font family</span>
                      <select
                        value={typo.fontFamily}
                        onChange={(e) =>
                          updateTypography({
                            fontFamily: e.target.value,
                            customFontName: '',
                            customFontUrl: '',
                          })
                        }
                        className="ws-select"
                      >
                        {FONT_PRESETS.map((f) => (
                          <option key={f.label} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {uploadedFonts.length > 0 && (
                      <label className="ws-field">
                        <span>Uploaded custom font</span>
                        <select
                          value={typo.customFontUrl}
                          onChange={(e) => {
                            const found = uploadedFonts.find((f) => f.url === e.target.value);
                            if (!found) {
                              updateTypography({ customFontName: '', customFontUrl: '' });
                            } else {
                              const safeName =
                                found.name
                                  .replace(/\.[^.]+$/, '')
                                  .replace(/[^a-zA-Z0-9 _-]/g, '')
                                  .trim() || 'CustomFont';
                              updateTypography({ customFontName: safeName, customFontUrl: found.url });
                            }
                          }}
                          className="ws-select"
                        >
                          <option value="">None</option>
                          {uploadedFonts.map((f) => (
                            <option key={f.id} value={f.url}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <div className="ws-grid-2">
                      <label className="ws-field">
                        <span>Base size (0 inherit)</span>
                        <input
                          type="number"
                          min={0}
                          max={32}
                          value={typo.fontSize}
                          onChange={(e) => updateTypography({ fontSize: Number(e.target.value) })}
                          className="ws-input"
                        />
                      </label>
                      <label className="ws-field">
                        <span>Weight</span>
                        <select
                          value={typo.fontWeight}
                          onChange={(e) =>
                            updateTypography({
                              fontWeight: e.target.value as StudioTypography['fontWeight'],
                            })
                          }
                          className="ws-select"
                        >
                          <option value="inherit">inherit</option>
                          <option value="400">400</option>
                          <option value="500">500</option>
                          <option value="600">600</option>
                          <option value="700">700</option>
                        </select>
                      </label>
                      <label className="ws-field">
                        <span>Letter spacing</span>
                        <input
                          type="number"
                          min={-2}
                          max={8}
                          step={0.5}
                          value={typo.letterSpacing}
                          onChange={(e) =>
                            updateTypography({ letterSpacing: Number(e.target.value) })
                          }
                          className="ws-input"
                        />
                      </label>
                      <label className="ws-field">
                        <span>Line height (0 inherit)</span>
                        <input
                          type="number"
                          min={0}
                          max={2.5}
                          step={0.1}
                          value={typo.lineHeight}
                          onChange={(e) => updateTypography({ lineHeight: Number(e.target.value) })}
                          className="ws-input"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <label className="ws-check text-[10px]">
                        <input
                          type="checkbox"
                          checked={typo.gradientText}
                          onChange={(e) => updateTypography({ gradientText: e.target.checked })}
                        />
                        Gradient headings
                      </label>
                      <label className="ws-check text-[10px]">
                        <input
                          type="checkbox"
                          checked={typo.textOutline}
                          onChange={(e) => updateTypography({ textOutline: e.target.checked })}
                        />
                        Outline text
                      </label>
                    </div>
                    {typo.gradientText && (
                      <div className="ws-grid-2">
                        <input
                          type="color"
                          value={typo.gradientTextStart}
                          onChange={(e) => updateTypography({ gradientTextStart: e.target.value })}
                          className="h-7 w-full border border-[#023e8a]"
                        />
                        <input
                          type="color"
                          value={typo.gradientTextEnd}
                          onChange={(e) => updateTypography({ gradientTextEnd: e.target.value })}
                          className="h-7 w-full border border-[#023e8a]"
                        />
                      </div>
                    )}
                    <div className="ws-grid-2">
                      <label className="ws-field">
                        <span>Selection bg</span>
                        <input
                          type="text"
                          value={typo.selectionBg}
                          placeholder="#00b4d8"
                          onChange={(e) => updateTypography({ selectionBg: e.target.value })}
                          className="ws-input"
                        />
                      </label>
                      <label className="ws-field">
                        <span>Selection ink</span>
                        <input
                          type="text"
                          value={typo.selectionColor}
                          placeholder="#ffffff"
                          onChange={(e) => updateTypography({ selectionColor: e.target.value })}
                          className="ws-input"
                        />
                      </label>
                      <label className="ws-field">
                        <span>Default cursor</span>
                        <select
                          value={findBuiltInAsset(typo.cursorDefault)?.id || ''}
                          onChange={(e) => updateTypography({ cursorDefault: e.target.value })}
                          className="ws-select"
                        >
                          <option value="">Browser default</option>
                          {BUILT_IN_ASSETS.filter((a) => a.isCursor).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="ws-field">
                        <span>Pointer cursor</span>
                        <select
                          value={findBuiltInAsset(typo.cursorPointer)?.id || ''}
                          onChange={(e) => updateTypography({ cursorPointer: e.target.value })}
                          className="ws-select"
                        >
                          <option value="">Browser pointer</option>
                          {BUILT_IN_ASSETS.filter((a) => a.isCursor).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Custom CSS / HTML */}
                  <div className="ws-section">
                    <div className="ws-section-title">Custom CSS</div>
                    <div className="ws-chips">
                      {CSS_SNIPPETS.map((sn) => (
                        <button
                          key={sn.label}
                          type="button"
                          onClick={() =>
                            commitDraft((prev) => ({
                              ...prev,
                              customCss: prev.customCss ? `${prev.customCss}\n${sn.code}` : sn.code,
                            }))
                          }
                          className="ws-chip"
                        >
                          + {sn.label}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={5}
                      value={draft.customCss}
                      placeholder=".sugumwah-site-root { ... }"
                      onChange={(e) =>
                        commitDraft((prev) => ({ ...prev, customCss: e.target.value }))
                      }
                      className="ws-textarea"
                    />
                    <div className="ws-section-title mt-1">Page HTML (sandboxed iframe)</div>
                    <textarea
                      rows={4}
                      value={draft.customHtml}
                      placeholder="<p>Sandboxed custom block</p>"
                      onChange={(e) =>
                        commitDraft((prev) => ({ ...prev, customHtml: e.target.value }))
                      }
                      className="ws-textarea"
                    />
                  </div>

                  {/* Revisions */}
                  <div className="ws-section">
                    <div className="ws-section-title">Published revisions</div>
                    {scopeRevisions.length === 0 ? (
                      <p className="text-[10px] text-[#023e8a]/65">No published revisions yet.</p>
                    ) : (
                      <ul className="space-y-1 text-[10px]">
                        {scopeRevisions.map((r) => (
                          <li key={r.id} className="flex justify-between gap-2 border-b border-[#ade8f4] pb-1">
                            <span className="truncate font-semibold">{r.label}</span>
                            <span className="shrink-0 opacity-70">
                              {new Date(r.createdAt).toLocaleDateString()}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Right-click context menu */}
      {contextMenu && (() => {
        const el = draft.elements.find((item) => item.id === contextMenu.elementId);
        if (!el) return null;
        return (
          <div
            className="ws-context-menu"
            style={{ left: `${Math.min(window.innerWidth - 190, contextMenu.x)}px`, top: `${Math.min(window.innerHeight - 260, contextMenu.y)}px` }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                duplicateSelection();
                setContextMenu(null);
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                setClipboard(draft.elements.filter((item) => selectedIds.includes(item.id)));
                setContextMenu(null);
              }}
            >
              Copy
            </button>
            <button
              type="button"
              disabled={clipboard.length === 0}
              onClick={() => {
                if (clipboard.length > 0) {
                  const topZ = draft.elements.reduce((m, item) => Math.max(m, item.zIndex), 10);
                  const pasted = clipboard.map((item, i) => ({
                    ...JSON.parse(JSON.stringify(item)) as StudioElement,
                    id: uid('el'),
                    x: Math.min(92, item.x + 2.5),
                    y: Math.min(92, item.y + 2.5),
                    zIndex: topZ + i + 1,
                  }));
                  commitDraft((prev) => ({ ...prev, elements: [...prev.elements, ...pasted] }));
                  setSelectedIds(pasted.map((p) => p.id));
                }
                setContextMenu(null);
              }}
            >
              Paste
            </button>
            <hr />
            <button
              type="button"
              onClick={() => {
                shiftLayer(el.id, 1);
                setContextMenu(null);
              }}
            >
              Bring forward
            </button>
            <button
              type="button"
              onClick={() => {
                shiftLayer(el.id, -1);
                setContextMenu(null);
              }}
            >
              Send backward
            </button>
            <button
              type="button"
              onClick={() => {
                commitDraft((prev) => ({
                  ...prev,
                  elements: prev.elements.map((item) =>
                    item.id === el.id ? { ...item, locked: !item.locked } : item
                  ),
                }));
                setContextMenu(null);
              }}
            >
              {el.locked ? 'Unlock' : 'Lock'}
            </button>
            {selectedIds.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  toggleGroupSelection();
                  setContextMenu(null);
                }}
              >
                Group / ungroup
              </button>
            )}
            <hr />
            <button
              type="button"
              onClick={() => {
                void handleSaveAsPreset(el);
                setContextMenu(null);
              }}
            >
              Save as preset
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedIds([el.id]);
                resetPrimaryElement();
                setContextMenu(null);
              }}
            >
              Reset element
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                deleteSelection();
                setContextMenu(null);
              }}
            >
              Delete
            </button>
          </div>
        );
      })()}
    </div>
  );
}
