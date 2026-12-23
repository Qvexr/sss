import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  FlipHorizontal,
  FlipVertical,
  ImagePlus,
  PenTool,
  RotateCcw,
  RotateCw,
  Sticker,
  Trash2,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import type { Photo } from './types.ts';
import './PhotoStudio.css';

type StudioMode = 'polaroid' | 'editor' | 'scrapbook' | 'strip';
type ExportFormat = 'png' | 'jpeg';

type VintageFilterId =
  | 'none'
  | 'kodachrome'
  | 'faded90s'
  | 'sx70'
  | 'disposable'
  | 'matte'
  | 'sunset';

const VINTAGE_FILTERS: Array<{ id: VintageFilterId; label: string; css: string; tint?: string }> = [
  { id: 'none', label: 'Original', css: '' },
  {
    id: 'kodachrome',
    label: 'Kodachrome',
    css: 'contrast(1.14) saturate(1.22) brightness(1.02)',
    tint: 'rgba(255, 196, 120, 0.08)',
  },
  {
    id: 'faded90s',
    label: 'Faded 90s',
    css: 'contrast(0.88) brightness(1.08) saturate(0.84) sepia(0.14)',
    tint: 'rgba(235, 224, 198, 0.14)',
  },
  {
    id: 'sx70',
    label: 'SX-70',
    css: 'contrast(1.06) saturate(0.92) sepia(0.24) brightness(1.03)',
    tint: 'rgba(180, 145, 92, 0.1)',
  },
  {
    id: 'disposable',
    label: 'Flash',
    css: 'contrast(1.18) brightness(1.06) saturate(1.12)',
    tint: 'rgba(130, 195, 165, 0.07)',
  },
  {
    id: 'matte',
    label: 'Matte',
    css: 'contrast(0.84) saturate(0.76) brightness(1.05)',
    tint: 'rgba(92, 120, 95, 0.12)',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    css: 'contrast(1.05) saturate(1.28) sepia(0.28) hue-rotate(-8deg)',
    tint: 'rgba(255, 130, 80, 0.1)',
  },
];

const POLAROID_FRAMES = [
  { id: 'cream', label: 'Cream', bg: '#f7f3e8', ink: '#2c251d' },
  { id: 'white', label: 'White', bg: '#ffffff', ink: '#1e1e1e' },
  { id: 'blush', label: 'Blush', bg: '#f5e4e2', ink: '#472a27' },
  { id: 'kraft', label: 'Kraft', bg: '#d8c3a2', ink: '#2b1e12' },
  { id: 'night', label: 'Night', bg: '#1b1b19', ink: '#f2efe7' },
];

const STRIP_FRAMES = [
  { id: 'white', label: 'White', bg: '#ffffff', ink: '#111111' },
  { id: 'cream', label: 'Cream', bg: '#f4efe2', ink: '#231d15' },
  { id: 'black', label: 'Black', bg: '#141414', ink: '#f4f3ef' },
  { id: 'cherry', label: 'Cherry', bg: '#7f242c', ink: '#fbf5ee' },
  { id: 'sage', label: 'Sage', bg: '#4e624d', ink: '#f6f3e8' },
  { id: 'slate', label: 'Slate', bg: '#304354', ink: '#f3f5f7' },
  { id: 'blush', label: 'Blush', bg: '#edd8d6', ink: '#3c2524' },
];

const SCRAPBOOK_PAPERS = [
  { id: 'cream', label: 'Cream', bg: '#f6f1e4', ink: '#1f1912', pattern: 'none' },
  { id: 'dots', label: 'Dotted', bg: '#f7f5ee', ink: '#1f1912', pattern: 'dots' },
  { id: 'grid', label: 'Grid', bg: '#faf8f2', ink: '#1f1912', pattern: 'grid' },
  { id: 'kraft', label: 'Kraft', bg: '#d6bfa0', ink: '#2b1d10', pattern: 'none' },
  { id: 'dark', label: 'Film', bg: '#1c1c1a', ink: '#f4f3ef', pattern: 'dots-light' },
] as const;

const STICKERS = [
  { id: 'heart', label: 'Heart', kind: 'emoji' as const, value: '❤️' },
  { id: 'star', label: 'Star', kind: 'emoji' as const, value: '⭐' },
  { id: 'flower', label: 'Flower', kind: 'emoji' as const, value: '🌸' },
  { id: 'camera', label: 'Camera', kind: 'emoji' as const, value: '📸' },
  { id: 'sparkles', label: 'Sparkles', kind: 'emoji' as const, value: '✨' },
  { id: 'bow', label: 'Ribbon', kind: 'emoji' as const, value: '🎀' },
  { id: 'moon', label: 'Moon', kind: 'emoji' as const, value: '🌙' },
  { id: 'note', label: 'Music', kind: 'emoji' as const, value: '🎧' },
  { id: 'arlene', label: 'Arlene', kind: 'image' as const, value: '/assets/aistudio/pixel_cat_32945147.png' },
  { id: 'tiki', label: 'Tiki', kind: 'image' as const, value: '/assets/aistudio/pixel_dog_5996eda2.png' },
];

const TAPE_STYLES = [
  { id: 'cream', label: 'Paper Tape', color: 'rgba(235, 224, 190, 0.85)', stripe: 'rgba(180,160,110,0.22)' },
  { id: 'pink', label: 'Rose Washi', color: 'rgba(238, 186, 184, 0.82)', stripe: 'rgba(255,255,255,0.45)' },
  { id: 'sage', label: 'Sage Washi', color: 'rgba(176, 200, 168, 0.82)', stripe: 'rgba(255,255,255,0.4)' },
  { id: 'sky', label: 'Sky Washi', color: 'rgba(172, 202, 224, 0.82)', stripe: 'rgba(255,255,255,0.45)' },
  { id: 'check', label: 'Ink Tape', color: 'rgba(30, 30, 28, 0.78)', stripe: 'rgba(255,255,255,0.25)' },
];

interface ScrapbookItem {
  id: string;
  kind: 'photo' | 'sticker-emoji' | 'sticker-image' | 'text' | 'tape';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scale: number;
  src?: string;
  text?: string;
  font?: 'serif' | 'mono' | 'pixel';
  color?: string;
  tapeStripe?: string;
}

interface DoodleStroke {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

interface PhotoStudioProps {
  galleryPhotos: Photo[];
  onBack: () => void;
}

function makeUid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image (the host may block cross-origin canvas access). Try uploading the file directly from your device.'));
    img.src = src;
  });
}

function applyFilmGrain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  amount: number
) {
  if (amount <= 0) return;
  const imgData = ctx.getImageData(Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y)), Math.max(1, Math.floor(w)), Math.max(1, Math.floor(h)));
  const data = imgData.data;
  const strength = amount * 0.65;
  let seed = 1337;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const noise = ((seed / 2147483647) - 0.5) * strength;
    data[i] = Math.min(255, Math.max(0, data[i] + noise));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
  }
  ctx.putImageData(imgData, Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y)));
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1,
  panX = 0,
  panY = 0
) {
  const imgRatio = img.width / img.height;
  const boxRatio = dw / dh;
  let drawW = dw;
  let drawH = dh;
  if (imgRatio > boxRatio) {
    drawH = dh * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = dw * zoom;
    drawH = drawW / imgRatio;
  }
  const maxOffsetX = Math.max(0, (drawW - dw) / 2);
  const maxOffsetY = Math.max(0, (drawH - dh) / 2);
  const ox = dx + (dw - drawW) / 2 + (panX / 100) * maxOffsetX;
  const oy = dy + (dh - drawH) / 2 + (panY / 100) * maxOffsetY;
  ctx.drawImage(img, ox, oy, drawW, drawH);
}

function getFontFamily(font: 'serif' | 'mono' | 'pixel'): string {
  if (font === 'serif') return 'Georgia, "Times New Roman", serif';
  if (font === 'pixel') return '"VT323", ui-monospace, monospace';
  return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
}

export default function PhotoStudio({ galleryPhotos, onBack }: PhotoStudioProps) {
  const [mode, setMode] = useState<StudioMode>('polaroid');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [jpgQuality, setJpgQuality] = useState(92);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [showGalleryPicker, setShowGalleryPicker] = useState<null | 'main' | 'scrapbook' | 0 | 1 | 2 | 3>(null);

  // Shared primary image (for Polaroid & Editor)
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const mainFileRef = useRef<HTMLInputElement | null>(null);
  const scrapbookFileRef = useRef<HTMLInputElement | null>(null);
  const stripFileRefs = useRef<Array<HTMLInputElement | null>>([]);
  const activeStripSlotRef = useRef<number>(0);

  // Polaroid state
  const [polFrame, setPolFrame] = useState(POLAROID_FRAMES[0]);
  const [polBorder, setPolBorder] = useState(44);
  const [polChin, setPolChin] = useState(140);
  const [polCaption, setPolCaption] = useState('stuck in the moment');
  const [polDate, setPolDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [polFont, setPolFont] = useState<'serif' | 'mono' | 'pixel'>('serif');
  const [polShadow, setPolShadow] = useState(28);
  const [polTilt, setPolTilt] = useState(0);
  const [polZoom, setPolZoom] = useState(1);
  const [polPanX, setPolPanX] = useState(0);
  const [polPanY, setPolPanY] = useState(0);

  // Photo Editor state
  const [edCrop, setEdCrop] = useState<'orig' | '1:1' | '4:3' | '3:4' | '4:5' | '16:9'>('orig');
  const [edPanX, setEdPanX] = useState(0);
  const [edPanY, setEdPanY] = useState(0);
  const [edRotate, setEdRotate] = useState(0);
  const [edStraighten, setEdStraighten] = useState(0);
  const [edFlipH, setEdFlipH] = useState(false);
  const [edFlipV, setEdFlipV] = useState(false);
  const [edBrightness, setEdBrightness] = useState(100);
  const [edContrast, setEdContrast] = useState(100);
  const [edSaturation, setEdSaturation] = useState(100);
  const [edWarmth, setEdWarmth] = useState(0);
  const [edFilter, setEdFilter] = useState<VintageFilterId>('none');
  const [edGrain, setEdGrain] = useState(0);
  const [edBw, setEdBw] = useState(false);

  // Scrapbook state
  const [sbPaper, setSbPaper] = useState<(typeof SCRAPBOOK_PAPERS)[number]>(SCRAPBOOK_PAPERS[1]);
  const [sbItems, setSbItems] = useState<ScrapbookItem[]>([]);
  const [sbSelectedId, setSbSelectedId] = useState<string | null>(null);
  const [sbImageCache, setSbImageCache] = useState<Record<string, HTMLImageElement>>({});
  const [sbTool, setSbTool] = useState<'select' | 'doodle'>('select');
  const [sbDoodleColor, setSbDoodleColor] = useState('#111111');
  const [sbDoodleWidth, setSbDoodleWidth] = useState(4);
  const [sbDoodles, setSbDoodles] = useState<DoodleStroke[]>([]);
  const [sbTextDraft, setSbTextDraft] = useState('little note...');
  const [sbTextFont, setSbTextFont] = useState<'serif' | 'mono' | 'pixel'>('serif');
  const [sbTextColor, setSbTextColor] = useState('#111111');
  const activeDragRef = useRef<{
    type: 'item' | 'doodle' | 'polaroid';
    id?: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Photo Strip state
  const [stripLayout, setStripLayout] = useState<'1x4' | '2x2'>('1x4');
  const [stripFrame, setStripFrame] = useState(STRIP_FRAMES[0]);
  const [stripGap, setStripGap] = useState(20);
  const [stripTitle, setStripTitle] = useState('sugumwah booth');
  const [stripDate, setStripDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [stripFilter, setStripFilter] = useState<'none' | 'bw' | 'warm' | 'flash'>('none');
  const [stripPhotos, setStripPhotos] = useState<Array<HTMLImageElement | null>>([null, null, null, null]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load main image when URL changes
  useEffect(() => {
    if (!sourceUrl) {
      setSourceImg(null);
      return;
    }
    let cancelled = false;
    setStudioError(null);
    loadImage(sourceUrl)
      .then((img) => {
        if (!cancelled) setSourceImg(img);
      })
      .catch((err) => {
        if (!cancelled) setStudioError(err instanceof Error ? err.message : 'Failed to load image.');
      });
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  const handleMainFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSourceUrl(String(reader.result));
      setPolZoom(1);
      setPolPanX(0);
      setPolPanY(0);
    };
    reader.readAsDataURL(file);
  };

  const handleScrapbookFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const src = String(reader.result);
      try {
        const img = await loadImage(src);
        const id = makeUid();
        const maxSide = 300;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(80, Math.round(img.width * scale));
        const h = Math.max(80, Math.round(img.height * scale));
        setSbImageCache((prev) => ({ ...prev, [src]: img }));
        setSbItems((prev) => [
          ...prev,
          {
            id,
            kind: 'photo',
            x: 450 + (prev.length % 4) * 24,
            y: 350 + (prev.length % 4) * 20,
            width: w,
            height: h,
            rotation: ((prev.length % 5) - 2) * 3,
            scale: 1,
            src,
          },
        ]);
        setSbSelectedId(id);
        setSbTool('select');
      } catch (err) {
        setStudioError(err instanceof Error ? err.message : 'Could not add image.');
      }
    };
    reader.readAsDataURL(file);
  };

  const addGalleryPhotoToScrapbook = async (url: string) => {
    setStudioError(null);
    try {
      const img = await loadImage(url);
      const id = makeUid();
      const scale = Math.min(1, 300 / Math.max(img.width, img.height));
      setSbImageCache((prev) => ({ ...prev, [url]: img }));
      setSbItems((prev) => [
        ...prev,
        {
          id,
          kind: 'photo',
          x: 450 + (prev.length % 4) * 22,
          y: 350 + (prev.length % 4) * 18,
          width: Math.max(80, Math.round(img.width * scale)),
          height: Math.max(80, Math.round(img.height * scale)),
          rotation: ((prev.length % 5) - 2) * 3,
          scale: 1,
          src: url,
        },
      ]);
      setSbSelectedId(id);
      setSbTool('select');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Could not load gallery photo.');
    }
  };

  const handleStripFile = (slotIdx: number, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const img = await loadImage(String(reader.result));
        setStripPhotos((prev) => {
          const next = [...prev];
          next[slotIdx] = img;
          return next;
        });
      } catch (err) {
        setStudioError(err instanceof Error ? err.message : 'Could not load photo.');
      }
    };
    reader.readAsDataURL(file);
  };

  const setStripSlotFromUrl = async (slotIdx: number, url: string) => {
    setStudioError(null);
    try {
      const img = await loadImage(url);
      setStripPhotos((prev) => {
        const next = [...prev];
        next[slotIdx] = img;
        return next;
      });
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Could not load gallery photo.');
    }
  };

  const addSticker = async (sticker: (typeof STICKERS)[number]) => {
    const id = makeUid();
    if (sticker.kind === 'image') {
      try {
        const img = await loadImage(sticker.value);
        setSbImageCache((prev) => ({ ...prev, [sticker.value]: img }));
        setSbItems((prev) => [
          ...prev,
          {
            id,
            kind: 'sticker-image',
            x: 450,
            y: 350,
            width: 110,
            height: Math.round((img.height / img.width) * 110),
            rotation: 0,
            scale: 1,
            src: sticker.value,
          },
        ]);
        setSbSelectedId(id);
        setSbTool('select');
      } catch (err) {
        setStudioError(err instanceof Error ? err.message : 'Could not load sticker.');
      }
    } else {
      setSbItems((prev) => [
        ...prev,
        {
          id,
          kind: 'sticker-emoji',
          x: 450,
          y: 350,
          width: 72,
          height: 72,
          rotation: 0,
          scale: 1,
          text: sticker.value,
        },
      ]);
      setSbSelectedId(id);
      setSbTool('select');
    }
  };

  const addTape = (tape: (typeof TAPE_STYLES)[number]) => {
    const id = makeUid();
    setSbItems((prev) => [
      ...prev,
      {
        id,
        kind: 'tape',
        x: 450,
        y: 250,
        width: 160,
        height: 36,
        rotation: -6,
        scale: 1,
        color: tape.color,
        tapeStripe: tape.stripe,
      },
    ]);
    setSbSelectedId(id);
    setSbTool('select');
  };

  const addTextItem = () => {
    const content = sbTextDraft.trim();
    if (!content) return;
    const id = makeUid();
    setSbItems((prev) => [
      ...prev,
      {
        id,
        kind: 'text',
        x: 450,
        y: 420,
        width: Math.max(120, content.length * 16),
        height: 48,
        rotation: 0,
        scale: 1,
        text: content,
        font: sbTextFont,
        color: sbTextColor,
      },
    ]);
    setSbSelectedId(id);
    setSbTool('select');
  };

  // Render active Canvas whenever parameters change
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (mode === 'polaroid') {
      const photoW = 640;
      const photoH = 640;
      const cardW = photoW + polBorder * 2;
      const cardH = photoH + polBorder + polChin;
      const pad = Math.max(24, polShadow * 2 + 28);
      canvas.width = cardW + pad * 2;
      canvas.height = cardH + pad * 2;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((polTilt * Math.PI) / 180);

      // Shadow
      if (polShadow > 0) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
        ctx.shadowBlur = polShadow;
        ctx.shadowOffsetX = polShadow * 0.22;
        ctx.shadowOffsetY = polShadow * 0.35;
      }

      // Frame paper
      ctx.fillStyle = polFrame.bg;
      ctx.fillRect(-cardW / 2, -cardH / 2, cardW, cardH);

      // Reset shadow for inner content
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      // Subtle hairline edge
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-cardW / 2, -cardH / 2, cardW, cardH);

      // Photo aperture
      const px = -cardW / 2 + polBorder;
      const py = -cardH / 2 + polBorder;
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, photoW, photoH);
      ctx.clip();
      if (sourceImg) {
        drawCoverImage(ctx, sourceImg, px, py, photoW, photoH, polZoom, polPanX, polPanY);
      } else {
        ctx.fillStyle = '#ddd9ce';
        ctx.fillRect(px, py, photoW, photoH);
        ctx.fillStyle = '#666';
        ctx.font = '22px ui-monospace, Menlo, Monaco, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Upload or choose a photo', px + photoW / 2, py + photoH / 2);
      }
      ctx.restore();

      // Caption & Date
      ctx.fillStyle = polFrame.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chinTop = py + photoH;
      if (polCaption.trim()) {
        const fontSize = polFont === 'pixel' ? 40 : polFont === 'serif' ? 32 : 24;
        ctx.font = `${polFont === 'serif' ? 'italic ' : ''}${fontSize}px ${getFontFamily(polFont)}`;
        ctx.fillText(polCaption, 0, chinTop + polChin * 0.42, photoW - 20);
      }
      if (polDate.trim()) {
        ctx.globalAlpha = 0.65;
        ctx.font = '18px ui-monospace, Menlo, Monaco, Consolas, monospace';
        ctx.fillText(polDate, 0, chinTop + polChin * 0.74, photoW - 20);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
      return;
    }

    if (mode === 'editor') {
      if (!sourceImg) {
        canvas.width = 720;
        canvas.height = 500;
        ctx.fillStyle = '#e5e2d9';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#555';
        ctx.font = '20px ui-monospace, Menlo, Monaco, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Upload a photo or pick one from the gallery', 360, 250);
        return;
      }

      const maxDim = 960;
      const baseRatio =
        edCrop === '1:1'
          ? 1
          : edCrop === '4:3'
            ? 4 / 3
            : edCrop === '3:4'
              ? 3 / 4
              : edCrop === '4:5'
                ? 4 / 5
                : edCrop === '16:9'
                  ? 16 / 9
                  : sourceImg.width / sourceImg.height;

      const rotatedQuarter = Math.abs(edRotate) % 180 === 90;
      const outRatio = rotatedQuarter ? 1 / baseRatio : baseRatio;
      const cw = outRatio >= 1 ? maxDim : Math.round(maxDim * outRatio);
      const ch = outRatio >= 1 ? Math.round(maxDim / outRatio) : maxDim;
      canvas.width = cw;
      canvas.height = ch;

      ctx.clearRect(0, 0, cw, ch);

      const filterDef = VINTAGE_FILTERS.find((f) => f.id === edFilter);
      const filterParts = [
        `brightness(${edBrightness}%)`,
        `contrast(${edContrast}%)`,
        `saturate(${edSaturation}%)`,
      ];
      if (edBw) filterParts.push('grayscale(1)');
      if (edWarmth > 0) filterParts.push(`sepia(${(edWarmth / 100) * 0.55})`);
      if (filterDef?.css) filterParts.push(filterDef.css);

      ctx.save();
      ctx.filter = filterParts.join(' ');
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate(((edRotate + edStraighten) * Math.PI) / 180);
      ctx.scale(edFlipH ? -1 : 1, edFlipV ? -1 : 1);

      const drawW = rotatedQuarter ? ch : cw;
      const drawH = rotatedQuarter ? cw : ch;
      const zoomForStraighten = edStraighten !== 0 ? 1 + Math.abs(edStraighten) * 0.018 : 1;
      drawCoverImage(
        ctx,
        sourceImg,
        -drawW / 2,
        -drawH / 2,
        drawW,
        drawH,
        zoomForStraighten,
        edPanX,
        edPanY
      );
      ctx.restore();

      // Cool warmth shift when negative
      if (edWarmth < 0) {
        ctx.fillStyle = `rgba(90, 145, 225, ${(Math.abs(edWarmth) / 100) * 0.22})`;
        ctx.fillRect(0, 0, cw, ch);
      } else if (edWarmth > 0) {
        ctx.fillStyle = `rgba(255, 165, 80, ${(edWarmth / 100) * 0.14})`;
        ctx.fillRect(0, 0, cw, ch);
      }

      if (filterDef?.tint) {
        ctx.fillStyle = filterDef.tint;
        ctx.fillRect(0, 0, cw, ch);
      }

      if (edGrain > 0) {
        applyFilmGrain(ctx, 0, 0, cw, ch, edGrain);
      }
      return;
    }

    if (mode === 'scrapbook') {
      const cw = 900;
      const ch = 700;
      canvas.width = cw;
      canvas.height = ch;

      // Paper base
      ctx.fillStyle = sbPaper.bg;
      ctx.fillRect(0, 0, cw, ch);

      if (sbPaper.pattern === 'dots') {
        ctx.fillStyle = 'rgba(17,17,17,0.12)';
        for (let x = 20; x < cw; x += 26) {
          for (let y = 20; y < ch; y += 26) {
            ctx.fillRect(x, y, 2, 2);
          }
        }
      } else if (sbPaper.pattern === 'dots-light') {
        ctx.fillStyle = 'rgba(244,243,239,0.14)';
        for (let x = 20; x < cw; x += 26) {
          for (let y = 20; y < ch; y += 26) {
            ctx.fillRect(x, y, 2, 2);
          }
        }
      } else if (sbPaper.pattern === 'grid') {
        ctx.strokeStyle = 'rgba(17,17,17,0.08)';
        ctx.lineWidth = 1;
        for (let x = 0; x < cw; x += 28) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, ch);
          ctx.stroke();
        }
        for (let y = 0; y < ch; y += 28) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(cw, y);
          ctx.stroke();
        }
      }

      // Draw layers
      for (const item of sbItems) {
        ctx.save();
        ctx.translate(item.x, item.y);
        ctx.rotate((item.rotation * Math.PI) / 180);
        ctx.scale(item.scale, item.scale);

        if (item.kind === 'photo' && item.src && sbImageCache[item.src]) {
          ctx.shadowColor = 'rgba(0,0,0,0.22)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 5;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-item.width / 2 - 8, -item.height / 2 - 8, item.width + 16, item.height + 24);
          ctx.shadowColor = 'transparent';
          ctx.drawImage(sbImageCache[item.src], -item.width / 2, -item.height / 2, item.width, item.height);
        } else if (item.kind === 'sticker-image' && item.src && sbImageCache[item.src]) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(sbImageCache[item.src], -item.width / 2, -item.height / 2, item.width, item.height);
          ctx.imageSmoothingEnabled = true;
        } else if (item.kind === 'sticker-emoji' && item.text) {
          ctx.font = `${item.width}px serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(item.text, 0, 0);
        } else if (item.kind === 'tape') {
          ctx.fillStyle = item.color || 'rgba(235, 224, 190, 0.85)';
          ctx.fillRect(-item.width / 2, -item.height / 2, item.width, item.height);
          if (item.tapeStripe) {
            ctx.fillStyle = item.tapeStripe;
            for (let sx = -item.width / 2; sx < item.width / 2; sx += 18) {
              ctx.fillRect(sx, -item.height / 2, 6, item.height);
            }
          }
          ctx.strokeStyle = 'rgba(0,0,0,0.12)';
          ctx.lineWidth = 1;
          ctx.strokeRect(-item.width / 2, -item.height / 2, item.width, item.height);
        } else if (item.kind === 'text' && item.text) {
          ctx.fillStyle = item.color || '#111111';
          const sz = item.font === 'pixel' ? 38 : item.font === 'serif' ? 30 : 24;
          ctx.font = `${item.font === 'serif' ? 'italic ' : ''}${sz}px ${getFontFamily(item.font || 'serif')}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(item.text, 0, 0);
        }

        if (item.id === sbSelectedId && sbTool === 'select') {
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = '#111111';
          ctx.lineWidth = 2 / item.scale;
          ctx.strokeRect(-item.width / 2 - 12, -item.height / 2 - 12, item.width + 24, item.height + 24);
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // Draw doodles on top
      for (const stroke of sbDoodles) {
        if (stroke.points.length < 2) continue;
        ctx.save();
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i += 1) {
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    // Photo Strips mode
    const isGrid = stripLayout === '2x2';
    const slotW = isGrid ? 380 : 380;
    const slotH = isGrid ? 320 : 280;
    const pad = stripGap;
    const footerH = 96;
    const cols = isGrid ? 2 : 1;
    const rows = isGrid ? 2 : 4;
    const cw = pad + cols * slotW + (cols - 1) * pad + pad;
    const ch = pad + rows * slotH + (rows - 1) * pad + footerH;
    canvas.width = cw;
    canvas.height = ch;

    ctx.fillStyle = stripFrame.bg;
    ctx.fillRect(0, 0, cw, ch);

    const filterCss =
      stripFilter === 'bw'
        ? 'grayscale(1) contrast(1.18)'
        : stripFilter === 'warm'
          ? 'sepia(0.28) contrast(1.06) saturate(1.1)'
          : stripFilter === 'flash'
            ? 'contrast(1.15) brightness(1.08) saturate(1.08)'
            : 'none';

    for (let i = 0; i < 4; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const sx = pad + col * (slotW + pad);
      const sy = pad + row * (slotH + pad);
      const img = stripPhotos[i];

      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, slotW, slotH);
      ctx.clip();
      if (img) {
        ctx.filter = filterCss;
        drawCoverImage(ctx, img, sx, sy, slotW, slotH, 1, 0, 0);
        ctx.filter = 'none';
      } else {
        ctx.fillStyle = 'rgba(128,128,128,0.18)';
        ctx.fillRect(sx, sy, slotW, slotH);
        ctx.fillStyle = stripFrame.ink;
        ctx.globalAlpha = 0.55;
        ctx.font = '18px ui-monospace, Menlo, Monaco, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`Photo ${i + 1}`, sx + slotW / 2, sy + slotH / 2);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    ctx.fillStyle = stripFrame.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const footTop = pad + rows * slotH + (rows - 1) * pad;
    if (stripTitle.trim()) {
      ctx.font = 'bold 24px ui-monospace, Menlo, Monaco, Consolas, monospace';
      ctx.fillText(stripTitle, cw / 2, footTop + 34, cw - 30);
    }
    if (stripDate.trim()) {
      ctx.globalAlpha = 0.68;
      ctx.font = '15px ui-monospace, Menlo, Monaco, Consolas, monospace';
      ctx.fillText(stripDate, cw / 2, footTop + 68, cw - 30);
      ctx.globalAlpha = 1;
    }
  }, [
    mode,
    sourceImg,
    polFrame,
    polBorder,
    polChin,
    polCaption,
    polDate,
    polFont,
    polShadow,
    polTilt,
    polZoom,
    polPanX,
    polPanY,
    edCrop,
    edPanX,
    edPanY,
    edRotate,
    edStraighten,
    edFlipH,
    edFlipV,
    edBrightness,
    edContrast,
    edSaturation,
    edWarmth,
    edFilter,
    edGrain,
    edBw,
    sbPaper,
    sbItems,
    sbImageCache,
    sbSelectedId,
    sbTool,
    sbDoodles,
    stripLayout,
    stripFrame,
    stripGap,
    stripTitle,
    stripDate,
    stripFilter,
    stripPhotos,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (mode === 'polaroid' && sourceImg) {
      activeDragRef.current = {
        type: 'polaroid',
        startX: pt.x,
        startY: pt.y,
        origX: polPanX,
        origY: polPanY,
      };
      return;
    }

    if (mode !== 'scrapbook') return;

    if (sbTool === 'doodle') {
      activeDragRef.current = { type: 'doodle', startX: pt.x, startY: pt.y, origX: pt.x, origY: pt.y };
      setSbDoodles((prev) => [...prev, { color: sbDoodleColor, width: sbDoodleWidth, points: [pt] }]);
      return;
    }

    // Hit test top-most item
    for (let i = sbItems.length - 1; i >= 0; i -= 1) {
      const item = sbItems[i];
      const hw = (item.width * item.scale) / 2 + 12;
      const hh = (item.height * item.scale) / 2 + 12;
      if (Math.abs(pt.x - item.x) <= hw && Math.abs(pt.y - item.y) <= hh) {
        setSbSelectedId(item.id);
        activeDragRef.current = {
          type: 'item',
          id: item.id,
          startX: pt.x,
          startY: pt.y,
          origX: item.x,
          origY: item.y,
        };
        return;
      }
    }
    setSbSelectedId(null);
  };

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = activeDragRef.current;
    if (!drag) return;
    const pt = getCanvasPoint(e);

    if (drag.type === 'polaroid') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      setPolPanX(Math.max(-100, Math.min(100, Math.round(drag.origX + dx * 0.45))));
      setPolPanY(Math.max(-100, Math.min(100, Math.round(drag.origY + dy * 0.45))));
      return;
    }

    if (drag.type === 'doodle') {
      setSbDoodles((prev) => {
        if (prev.length === 0) return prev;
        const next = [...prev];
        const last = next[next.length - 1];
        next[next.length - 1] = { ...last, points: [...last.points, pt] };
        return next;
      });
      return;
    }

    if (drag.type === 'item' && drag.id) {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      setSbItems((prev) =>
        prev.map((item) =>
          item.id === drag.id ? { ...item, x: drag.origX + dx, y: drag.origY + dy } : item
        )
      );
    }
  };

  const onCanvasPointerUp = () => {
    activeDragRef.current = null;
  };

  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setStudioError(null);
    // Temporarily clear selection dashed box for scrapbook export
    if (mode === 'scrapbook' && sbSelectedId) {
      const prevSel = sbSelectedId;
      setSbSelectedId(null);
      window.requestAnimationFrame(() => {
        tryExport(canvas);
        setSbSelectedId(prevSel);
      });
      return;
    }
    tryExport(canvas);
  };

  const tryExport = (canvas: HTMLCanvasElement) => {
    try {
      const mime = exportFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
      const dataUrl =
        exportFormat === 'jpeg'
          ? canvas.toDataURL(mime, jpgQuality / 100)
          : canvas.toDataURL(mime);
      const link = document.createElement('a');
      link.download = `sugumwah-${mode}-${Date.now()}.${exportFormat === 'jpeg' ? 'jpg' : 'png'}`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      setStudioError(
        'Export was blocked by an external image host (CORS). Upload the image file directly from your device to export cleanly.'
      );
    }
  };

  const sendEditorToPolaroid = () => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImg) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      setSourceUrl(dataUrl);
      setMode('polaroid');
    } catch {
      setStudioError('Could not copy edited image (CORS). Upload the file directly from your device.');
    }
  };

  const resetEditor = () => {
    setEdCrop('orig');
    setEdPanX(0);
    setEdPanY(0);
    setEdRotate(0);
    setEdStraighten(0);
    setEdFlipH(false);
    setEdFlipV(false);
    setEdBrightness(100);
    setEdContrast(100);
    setEdSaturation(100);
    setEdWarmth(0);
    setEdFilter('none');
    setEdGrain(0);
    setEdBw(false);
  };

  const selectedSbItem = sbItems.find((i) => i.id === sbSelectedId) || null;

  const moveSbLayer = (dir: 1 | -1) => {
    if (!sbSelectedId) return;
    setSbItems((prev) => {
      const idx = prev.findIndex((i) => i.id === sbSelectedId);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  return (
    <div className="w-full space-y-5">
      {/* Header bar */}
      <div className="flex flex-col gap-3 border-b-2 border-[#023e8a] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs text-[#023e8a]/80 hover:text-[#023e8a] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to gallery
          </button>
          <h1 className="text-xl font-bold text-[#023e8a] sm:text-2xl">Photo Studio</h1>
          <p className="mt-1 text-xs text-[#023e8a]/75">
            processed in your browser, never overwrites original gallery photos
          </p>
        </div>

        {/* Export Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
            aria-label="Export format"
            className="border border-[#023e8a] bg-[#fff] px-2.5 py-1.5 text-xs text-[#023e8a]"
          >
            <option value="png">PNG</option>
            <option value="jpeg">JPG</option>
          </select>
          {exportFormat === 'jpeg' && (
            <label className="flex items-center gap-1.5 text-[11px] text-[#023e8a]/80">
              Q:{jpgQuality}%
              <input
                type="range"
                min={50}
                max={100}
                value={jpgQuality}
                onChange={(e) => setJpgQuality(Number(e.target.value))}
                className="studio-slider w-16"
              />
            </label>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 border-2 border-[#023e8a] bg-[#00b4d8] px-4 py-1.5 text-xs font-semibold text-[#023e8a] hover:bg-[#023e8a] hover:text-[#f2fbfe]"
          >
            <Download className="h-3.5 w-3.5" />
            Download {exportFormat.toUpperCase()}
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'polaroid', label: 'Polaroid Maker' },
            { id: 'editor', label: 'Photo Editor' },
            { id: 'scrapbook', label: 'Scrapbook Maker' },
            { id: 'strip', label: 'Photo Strips' },
          ] as Array<{ id: StudioMode; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMode(tab.id);
              setStudioError(null);
            }}
            className={`studio-tab ${mode === tab.id ? 'is-active' : ''}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {studioError && (
        <div className="border border-[#900] bg-[#fff5f5] p-3 text-xs text-[#900]">
          {studioError}
        </div>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={mainFileRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          handleMainFile(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={scrapbookFileRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          handleScrapbookFile(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="hidden"
      />
      {[0, 1, 2, 3].map((slot) => (
        <input
          key={slot}
          ref={(el) => {
            stripFileRefs.current[slot] = el;
          }}
          type="file"
          accept="image/*"
          onChange={(e) => {
            handleStripFile(slot, e.target.files?.[0]);
            e.target.value = '';
          }}
          className="hidden"
        />
      ))}

      {/* Main Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Live Canvas Stage */}
        <div className="lg:col-span-8">
          <div className="studio-stage">
            <canvas
              ref={canvasRef}
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={onCanvasPointerUp}
              onPointerLeave={onCanvasPointerUp}
              className="studio-canvas"
              style={{
                cursor:
                  mode === 'scrapbook'
                    ? sbTool === 'doodle'
                      ? 'crosshair'
                      : 'grab'
                    : mode === 'polaroid' && sourceImg
                      ? 'move'
                      : 'default',
              }}
            />
          </div>
          {(mode === 'polaroid' || mode === 'scrapbook') && (
            <p className="mt-2 text-[11px] text-[#023e8a]/75">
              {mode === 'polaroid'
                ? 'Tip: drag directly on the photo inside the frame to reposition it.'
                : sbTool === 'doodle'
                  ? 'Doodle mode active: draw freely on the scrapbook sheet.'
                  : 'Tip: drag photos, stickers, tape, or text notes directly on the page.'}
            </p>
          )}
        </div>

        {/* Right Controls Panel */}
        <aside className="space-y-4 lg:col-span-4">
          {/* POLAROID CONTROLS */}
          {mode === 'polaroid' && (
            <div className="studio-panel space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => mainFileRef.current?.click()}
                  className="studio-chip-btn inline-flex items-center gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload photo
                </button>
                {galleryPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowGalleryPicker('main')}
                    className="studio-chip-btn inline-flex items-center gap-1.5"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    From gallery
                  </button>
                )}
              </div>

              <div>
                <p className="mb-1.5 font-semibold">Frame color</p>
                <div className="flex flex-wrap gap-2">
                  {POLAROID_FRAMES.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPolFrame(f)}
                      title={f.label}
                      className={`studio-swatch ${polFrame.id === f.id ? 'is-active' : ''}`}
                      style={{ backgroundColor: f.bg }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold">Caption</label>
                <input
                  type="text"
                  value={polCaption}
                  onChange={(e) => setPolCaption(e.target.value)}
                  className="w-full border border-[#023e8a] px-2.5 py-1.5 text-xs text-[#023e8a]"
                />
                <div className="mt-2 flex gap-1.5">
                  {(['serif', 'mono', 'pixel'] as const).map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onClick={() => setPolFont(fn)}
                      className={`studio-chip-btn ${polFont === fn ? 'is-active' : ''}`}
                    >
                      {fn}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold">Date stamp</label>
                <input
                  type="text"
                  value={polDate}
                  onChange={(e) => setPolDate(e.target.value)}
                  className="w-full border border-[#023e8a] px-2.5 py-1.5 text-xs text-[#023e8a]"
                />
              </div>

              <div className="space-y-2.5 border-t border-[#ddd] pt-3">
                <label className="block">
                  <span className="flex justify-between">
                    <span>Border width</span>
                    <span className="tabular-nums">{polBorder}px</span>
                  </span>
                  <input
                    type="range"
                    min={18}
                    max={80}
                    value={polBorder}
                    onChange={(e) => setPolBorder(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="block">
                  <span className="flex justify-between">
                    <span>Bottom chin</span>
                    <span className="tabular-nums">{polChin}px</span>
                  </span>
                  <input
                    type="range"
                    min={76}
                    max={220}
                    value={polChin}
                    onChange={(e) => setPolChin(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="block">
                  <span className="flex justify-between">
                    <span>Shadow</span>
                    <span className="tabular-nums">{polShadow}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={55}
                    value={polShadow}
                    onChange={(e) => setPolShadow(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="block">
                  <span className="flex justify-between">
                    <span>Tilt</span>
                    <span className="tabular-nums">{polTilt}&deg;</span>
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    value={polTilt}
                    onChange={(e) => setPolTilt(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="block">
                  <span className="flex justify-between">
                    <span>Photo zoom</span>
                    <span className="tabular-nums">{polZoom.toFixed(2)}x</span>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={2.4}
                    step={0.05}
                    value={polZoom}
                    onChange={(e) => setPolZoom(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
              </div>
            </div>
          )}

          {/* EDITOR CONTROLS */}
          {mode === 'editor' && (
            <div className="studio-panel space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => mainFileRef.current?.click()}
                  className="studio-chip-btn inline-flex items-center gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload photo
                </button>
                {galleryPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowGalleryPicker('main')}
                    className="studio-chip-btn inline-flex items-center gap-1.5"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    From gallery
                  </button>
                )}
              </div>

              <div>
                <p className="mb-1.5 font-semibold">Crop ratio</p>
                <div className="flex flex-wrap gap-1.5">
                  {(['orig', '1:1', '4:3', '3:4', '4:5', '16:9'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setEdCrop(r)}
                      className={`studio-chip-btn ${edCrop === r ? 'is-active' : ''}`}
                    >
                      {r === 'orig' ? 'Original' : r}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-semibold">Rotate &amp; flip</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEdRotate((r) => (r - 90 + 360) % 360)}
                    className="studio-chip-btn inline-flex items-center gap-1"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    -90&deg;
                  </button>
                  <button
                    type="button"
                    onClick={() => setEdRotate((r) => (r + 90) % 360)}
                    className="studio-chip-btn inline-flex items-center gap-1"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    +90&deg;
                  </button>
                  <button
                    type="button"
                    onClick={() => setEdFlipH((v) => !v)}
                    className={`studio-chip-btn inline-flex items-center gap-1 ${edFlipH ? 'is-active' : ''}`}
                  >
                    <FlipHorizontal className="h-3.5 w-3.5" />
                    Flip H
                  </button>
                  <button
                    type="button"
                    onClick={() => setEdFlipV((v) => !v)}
                    className={`studio-chip-btn inline-flex items-center gap-1 ${edFlipV ? 'is-active' : ''}`}
                  >
                    <FlipVertical className="h-3.5 w-3.5" />
                    Flip V
                  </button>
                </div>
                <label className="mt-2 block">
                  <span className="flex justify-between">
                    <span>Straighten</span>
                    <span className="tabular-nums">{edStraighten}&deg;</span>
                  </span>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    value={edStraighten}
                    onChange={(e) => setEdStraighten(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
              </div>

              <div className="space-y-2 border-t border-[#ddd] pt-3">
                <label className="block">
                  <span className="flex justify-between">
                    <span>Brightness</span>
                    <span className="tabular-nums">{edBrightness}%</span>
                  </span>
                  <input
                    type="range"
                    min={40}
                    max={170}
                    value={edBrightness}
                    onChange={(e) => setEdBrightness(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="block">
                  <span className="flex justify-between">
                    <span>Contrast</span>
                    <span className="tabular-nums">{edContrast}%</span>
                  </span>
                  <input
                    type="range"
                    min={50}
                    max={180}
                    value={edContrast}
                    onChange={(e) => setEdContrast(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="block">
                  <span className="flex justify-between">
                    <span>Saturation</span>
                    <span className="tabular-nums">{edSaturation}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={edSaturation}
                    onChange={(e) => setEdSaturation(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="block">
                  <span className="flex justify-between">
                    <span>Warmth</span>
                    <span className="tabular-nums">{edWarmth}</span>
                  </span>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={edWarmth}
                    onChange={(e) => setEdWarmth(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="block">
                  <span className="flex justify-between">
                    <span>Film grain</span>
                    <span className="tabular-nums">{edGrain}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={edGrain}
                    onChange={(e) => setEdGrain(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEdBw((v) => !v)}
                    className={`studio-chip-btn ${edBw ? 'is-active' : ''}`}
                  >
                    Black &amp; White
                  </button>
                  <button type="button" onClick={resetEditor} className="studio-chip-btn">
                    Reset
                  </button>
                </div>
              </div>

              <div className="border-t border-[#ddd] pt-3">
                <p className="mb-1.5 font-semibold">Vintage filters</p>
                <div className="flex flex-wrap gap-1.5">
                  {VINTAGE_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setEdFilter(f.id)}
                      className={`studio-chip-btn ${edFilter === f.id ? 'is-active' : ''}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {sourceImg && (
                <button
                  type="button"
                  onClick={sendEditorToPolaroid}
                  className="w-full border-2 border-[#023e8a] bg-[#ade8f4]/50 px-3 py-2 text-xs font-semibold text-[#023e8a] hover:bg-[#023e8a] hover:text-[#f2fbfe]"
                >
                  Use edited photo in Polaroid Maker
                </button>
              )}
            </div>
          )}

          {/* SCRAPBOOK CONTROLS */}
          {mode === 'scrapbook' && (
            <div className="studio-panel space-y-4 text-xs">
              <div>
                <p className="mb-1.5 font-semibold">Paper backdrop</p>
                <div className="flex flex-wrap gap-1.5">
                  {SCRAPBOOK_PAPERS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSbPaper(p)}
                      className={`studio-chip-btn ${sbPaper.id === p.id ? 'is-active' : ''}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => scrapbookFileRef.current?.click()}
                  className="studio-chip-btn inline-flex items-center gap-1"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Add photo
                </button>
                {galleryPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowGalleryPicker('scrapbook')}
                    className="studio-chip-btn inline-flex items-center gap-1"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Gallery photo
                  </button>
                )}
              </div>

              <div>
                <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
                  <Sticker className="h-3.5 w-3.5" />
                  Stickers
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {STICKERS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => void addSticker(st)}
                      className="studio-chip-btn inline-flex items-center gap-1"
                      title={st.label}
                    >
                      {st.kind === 'image' ? (
                        <>
                          <img src={st.value} alt={st.label} className="pixelated h-4 w-4 object-contain" />
                          <span>{st.label}</span>
                        </>
                      ) : (
                        <span className="text-sm leading-none">{st.value}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-semibold">Decorative tape</p>
                <div className="flex flex-wrap gap-1.5">
                  {TAPE_STYLES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => addTape(t)}
                      className="studio-chip-btn"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#ddd] pt-3">
                <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
                  <Type className="h-3.5 w-3.5" />
                  Add text note
                </p>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={sbTextDraft}
                    onChange={(e) => setSbTextDraft(e.target.value)}
                    className="flex-1 border border-[#023e8a] px-2 py-1 text-xs text-[#023e8a]"
                  />
                  <button
                    type="button"
                    onClick={addTextItem}
                    className="border border-[#023e8a] bg-[#023e8a] px-2.5 py-1 text-xs text-[#f2fbfe]"
                  >
                    Add
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {(['serif', 'mono', 'pixel'] as const).map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onClick={() => setSbTextFont(fn)}
                      className={`studio-chip-btn ${sbTextFont === fn ? 'is-active' : ''}`}
                    >
                      {fn}
                    </button>
                  ))}
                  <input
                    type="color"
                    value={sbTextColor}
                    onChange={(e) => setSbTextColor(e.target.value)}
                    aria-label="Text color"
                    className="h-6 w-8 cursor-pointer border border-[#111]"
                  />
                </div>
              </div>

              <div className="border-t border-[#ddd] pt-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <PenTool className="h-3.5 w-3.5" />
                    Doodles
                  </p>
                  <button
                    type="button"
                    onClick={() => setSbTool((t) => (t === 'doodle' ? 'select' : 'doodle'))}
                    className={`studio-chip-btn ${sbTool === 'doodle' ? 'is-active' : ''}`}
                  >
                    {sbTool === 'doodle' ? 'Drawing ON' : 'Draw'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={sbDoodleColor}
                    onChange={(e) => setSbDoodleColor(e.target.value)}
                    aria-label="Doodle color"
                    className="h-6 w-8 cursor-pointer border border-[#111]"
                  />
                  <input
                    type="range"
                    min={2}
                    max={14}
                    value={sbDoodleWidth}
                    onChange={(e) => setSbDoodleWidth(Number(e.target.value))}
                    className="studio-slider w-20"
                  />
                  <button
                    type="button"
                    onClick={() => setSbDoodles((prev) => prev.slice(0, -1))}
                    disabled={sbDoodles.length === 0}
                    className="studio-chip-btn inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Undo2 className="h-3 w-3" />
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={() => setSbDoodles([])}
                    disabled={sbDoodles.length === 0}
                    className="studio-chip-btn disabled:opacity-40"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {selectedSbItem && (
                <div className="space-y-2 border-t border-[#111] pt-3">
                  <p className="font-semibold">Selected layer</p>
                  <label className="block">
                    <span className="flex justify-between">
                      <span>Scale</span>
                      <span className="tabular-nums">{selectedSbItem.scale.toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min={0.3}
                      max={2.4}
                      step={0.05}
                      value={selectedSbItem.scale}
                      onChange={(e) => {
                        const scale = Number(e.target.value);
                        setSbItems((prev) =>
                          prev.map((item) =>
                            item.id === selectedSbItem.id ? { ...item, scale } : item
                          )
                        );
                      }}
                      className="studio-slider"
                    />
                  </label>
                  <label className="block">
                    <span className="flex justify-between">
                      <span>Rotate</span>
                      <span className="tabular-nums">{selectedSbItem.rotation}&deg;</span>
                    </span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={selectedSbItem.rotation}
                      onChange={(e) => {
                        const rotation = Number(e.target.value);
                        setSbItems((prev) =>
                          prev.map((item) =>
                            item.id === selectedSbItem.id ? { ...item, rotation } : item
                          )
                        );
                      }}
                      className="studio-slider"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => moveSbLayer(1)}
                      className="studio-chip-btn inline-flex items-center gap-1"
                    >
                      <ArrowUp className="h-3 w-3" />
                      Forward
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSbLayer(-1)}
                      className="studio-chip-btn inline-flex items-center gap-1"
                    >
                      <ArrowDown className="h-3 w-3" />
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSbItems((prev) => prev.filter((i) => i.id !== selectedSbItem.id));
                        setSbSelectedId(null);
                      }}
                      className="studio-chip-btn inline-flex items-center gap-1 text-[#900]"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PHOTO STRIPS CONTROLS */}
          {mode === 'strip' && (
            <div className="studio-panel space-y-4 text-xs">
              <div>
                <p className="mb-1.5 font-semibold">Layout</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStripLayout('1x4')}
                    className={`studio-chip-btn ${stripLayout === '1x4' ? 'is-active' : ''}`}
                  >
                    1&times;4 Classic Strip
                  </button>
                  <button
                    type="button"
                    onClick={() => setStripLayout('2x2')}
                    className={`studio-chip-btn ${stripLayout === '2x2' ? 'is-active' : ''}`}
                  >
                    2&times;2 Booth Grid
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-semibold">Four photos</p>
                <div className="space-y-2">
                  {[0, 1, 2, 3].map((slot) => (
                    <div key={slot} className="flex items-center justify-between gap-2 border border-[#ddd] p-1.5">
                      <span className="font-mono text-[11px]">Slot {slot + 1}</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            activeStripSlotRef.current = slot;
                            stripFileRefs.current[slot]?.click();
                          }}
                          className="studio-chip-btn"
                        >
                          Upload
                        </button>
                        {galleryPhotos.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowGalleryPicker(slot as 0 | 1 | 2 | 3)}
                            className="studio-chip-btn"
                          >
                            Gallery
                          </button>
                        )}
                        {stripPhotos[slot] && (
                          <button
                            type="button"
                            onClick={() =>
                              setStripPhotos((prev) => {
                                const next = [...prev];
                                next[slot] = null;
                                return next;
                              })
                            }
                            className="studio-chip-btn text-[#900]"
                            aria-label={`Clear slot ${slot + 1}`}
                          >
                            &times;
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-semibold">Strip color</p>
                <div className="flex flex-wrap gap-2">
                  {STRIP_FRAMES.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStripFrame(f)}
                      title={f.label}
                      className={`studio-swatch ${stripFrame.id === f.id ? 'is-active' : ''}`}
                      style={{ backgroundColor: f.bg }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-semibold">Booth filter</p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'none', label: 'Color' },
                      { id: 'bw', label: 'B&W' },
                      { id: 'warm', label: 'Warm Film' },
                      { id: 'flash', label: 'Flash' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStripFilter(f.id)}
                      className={`studio-chip-btn ${stripFilter === f.id ? 'is-active' : ''}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="flex justify-between">
                  <span>Border &amp; gap</span>
                  <span className="tabular-nums">{stripGap}px</span>
                </span>
                <input
                  type="range"
                  min={10}
                  max={44}
                  value={stripGap}
                  onChange={(e) => setStripGap(Number(e.target.value))}
                  className="studio-slider"
                />
              </label>

              <div className="space-y-2 border-t border-[#ddd] pt-3">
                <input
                  type="text"
                  value={stripTitle}
                  onChange={(e) => setStripTitle(e.target.value)}
                  placeholder="Bottom label"
                  className="w-full border border-[#023e8a] px-2.5 py-1.5 text-xs text-[#023e8a]"
                />
                <input
                  type="text"
                  value={stripDate}
                  onChange={(e) => setStripDate(e.target.value)}
                  placeholder="Date stamp"
                  className="w-full border border-[#023e8a] px-2.5 py-1.5 text-xs text-[#023e8a]"
                />
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Gallery Photo Picker Modal */}
      {showGalleryPicker !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#023e8a]/60 p-4"
          onClick={() => setShowGalleryPicker(null)}
        >
          <div
            className="max-h-[82vh] w-full max-w-2xl overflow-y-auto border-2 border-[#023e8a] bg-[#f2fbfe] p-4 text-[#023e8a]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b-2 border-[#023e8a] pb-2">
              <p className="text-xs font-bold">Choose from gallery</p>
              <button
                type="button"
                onClick={() => setShowGalleryPicker(null)}
                className="border border-[#023e8a] bg-[#fff] px-2.5 py-1 text-xs hover:bg-[#ade8f4]"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {galleryPhotos.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    const target = showGalleryPicker;
                    setShowGalleryPicker(null);
                    if (target === 'main') {
                      setSourceUrl(p.imageUrl);
                    } else if (target === 'scrapbook') {
                      void addGalleryPhotoToScrapbook(p.imageUrl);
                    } else {
                      void setStripSlotFromUrl(target, p.imageUrl);
                    }
                  }}
                  className="overflow-hidden border border-[#023e8a] bg-[#fff] p-1 hover:bg-[#ade8f4]"
                >
                  <img
                    src={p.imageUrl}
                    alt={p.caption || p.category}
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
