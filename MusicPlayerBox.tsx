import { useState } from 'react';
import { Disc3, Pause, Play } from 'lucide-react';
import type { SiteSettings } from './archiveTypes';
import { parseMusicEmbed } from './siteContent';
import { ArchiveImage } from './ArchiveImage';
import { LavenderCarrot } from './BunnyDecor';

interface MusicPlayerBoxProps {
  settings: SiteSettings;
  fallbackCoverUrl?: string;
  onOpenAdmin: () => void;
}

export function MusicPlayerBox({
  settings,
  fallbackCoverUrl,
  onOpenAdmin,
}: MusicPlayerBoxProps) {
  const embed = parseMusicEmbed(settings.musicUrl);
  const [isSpinning, setIsSpinning] = useState(true);
  const labelImage = settings.vinylCoverUrl || fallbackCoverUrl || '/cover_sunday_mornings_1797699900420.jpg';

  return (
    <div className="bunny-music-shell w-full max-w-[380px] relative">
      <div className="bunny-music-inner p-4 sm:p-5 relative overflow-hidden">
        {/* Top row: spinning vinyl deck + title + spin toggle */}
        <div className="flex items-center gap-4">
          {/* Interactive turntable platter */}
          <button
            type="button"
            onClick={() => setIsSpinning((prev) => !prev)}
            aria-label={isSpinning ? 'Pause spinning vinyl' : 'Spin vinyl'}
            className="relative shrink-0 w-[108px] h-[108px] rounded-2xl bg-[#efe2fc] border-2 border-[#7d6dc4] p-2 shadow-inner flex items-center justify-center group"
          >
            {/* Vinyl disc */}
            <div
              className={`vinyl-disc w-[86px] h-[86px] flex items-center justify-center ${
                isSpinning ? 'vinyl-disc-spinning' : ''
              }`}
            >
              {/* Center label with album photo */}
              <div className="relative z-10 w-[36px] h-[36px] rounded-full border-2 border-[#f4dcfb] overflow-hidden bg-[#f9b8d4] shrink-0">
                <ArchiveImage
                  src={labelImage}
                  alt="Vinyl center label"
                  className="w-full h-full object-cover"
                />
                <span
                  className="absolute inset-0 m-auto w-2.5 h-2.5 rounded-full bg-[#fffaff] border border-[#5c498c]"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Tonearm */}
            <svg
              viewBox="0 0 60 80"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className={`vinyl-tonearm pointer-events-none absolute -top-1 -right-1 w-12 h-16 ${
                isSpinning ? 'vinyl-tonearm-playing' : 'vinyl-tonearm-resting'
              }`}
            >
              {/* Pivot base */}
              <circle cx="49" cy="13" r="6.5" fill="#d8c3f7" stroke="#5c498c" strokeWidth="2.2" />
              <circle cx="49" cy="13" r="2.2" fill="#b45ec9" />
              {/* Arm shaft */}
              <path
                d="M47 18L36 47L26 57"
                stroke="#f5ebff"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M47 18L36 47L26 57"
                stroke="#6b56a6"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Headshell */}
              <rect
                x="20"
                y="54"
                width="9"
                height="13"
                rx="2.5"
                transform="rotate(38 24.5 60.5)"
                fill="#b96ad6"
                stroke="#5c498c"
                strokeWidth="1.8"
              />
            </svg>
          </button>

          {/* Label + controls */}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-1">
              <p className="font-display text-[17px] leading-snug text-[#6c54a3] whitespace-pre-line">
                {settings.musicLabel || 'spinning our playlist'}
              </p>
              <LavenderCarrot className="w-9 h-8 shrink-0 -mt-1 -mr-1 pointer-events-none" />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsSpinning((prev) => !prev)}
                className="bunny-pill-plain px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {isSpinning ? (
                  <>
                    <Pause className="w-3 h-3 text-[#b45ec9]" aria-hidden="true" />
                    <span>pause spin</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 text-[#b45ec9]" aria-hidden="true" />
                    <span>spin vinyl</span>
                  </>
                )}
              </button>
              {settings.musicUrl && (
                <a
                  href={settings.musicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8a6fb8] hover:text-[#b45ec9] underline decoration-dotted underline-offset-2"
                >
                  <Disc3 className="w-3 h-3" aria-hidden="true" />
                  <span>spotify</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Live Spotify (or YouTube/SoundCloud/MP3) player */}
        {embed.kind === 'iframe' && (
          <div className="mt-3.5 rounded-xl overflow-hidden border-2 border-[#7d6dc4] bg-[#1a112b]">
            <iframe
              src={embed.src}
              title={embed.title}
              width="100%"
              height={embed.height}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
              className="block w-full border-0"
            />
          </div>
        )}

        {embed.kind === 'audio' && (
          <div className="mt-3.5">
            <audio
              controls
              preload="none"
              src={embed.src}
              onPlay={() => setIsSpinning(true)}
              onPause={() => setIsSpinning(false)}
              className="w-full h-9"
            >
              Your browser does not support audio playback.
            </audio>
          </div>
        )}

        {embed.kind === 'none' && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="mt-3 text-xs font-bold text-[#8a6fb8] underline decoration-dotted underline-offset-4 hover:text-[#b96ad6]"
          >
            add playlist link in admin
          </button>
        )}
      </div>
    </div>
  );
}
