import { ChangeEvent, CSSProperties, useEffect, useId, useRef, useState } from 'react';
import { Cake, Camera, Trash2 } from 'lucide-react';
import { processProfilePhotoFile } from '../utils/imageUpload';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
};

const FIREWORK_BURSTS: {
  id: string;
  positionClass: string;
  delay: string;
  dist: string;
  colors: [string, string];
}[] = [
  {
    id: 'tl',
    positionClass: '-left-2 -top-2',
    delay: '0s',
    dist: '13px',
    colors: ['#fbbf24', '#fb7185'],
  },
  {
    id: 'tr',
    positionClass: '-right-2 -top-2',
    delay: '0.65s',
    dist: '14px',
    colors: ['#38bdf8', '#c084fc'],
  },
  {
    id: 'bl',
    positionClass: '-bottom-2 -left-2',
    delay: '1.3s',
    dist: '13px',
    colors: ['#34d399', '#fbbf24'],
  },
  {
    id: 'tc',
    positionClass: '-top-3 left-1/2',
    delay: '1.95s',
    dist: '12px',
    colors: ['#fb7185', '#f59e0b'],
  },
];

const SPARK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

function computeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ProfileAvatarProps {
  name: string;
  photoUrl?: string | null;
  fallbackImage?: string;
  size?: AvatarSize;
  variant?: 'neutral' | 'emerald' | 'dark';
  isBirthday?: boolean;
  className?: string;
}

export function ProfileAvatar({
  name,
  photoUrl,
  fallbackImage,
  size = 'md',
  variant = 'emerald',
  isBirthday = false,
  className = '',
}: ProfileAvatarProps) {
  const resolvedSrc =
    (typeof photoUrl === 'string' && photoUrl.trim() ? photoUrl.trim() : '') ||
    fallbackImage ||
    '';
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [resolvedSrc]);

  const showImage = Boolean(resolvedSrc) && failedSrc !== resolvedSrc;

  const bgClasses =
    variant === 'dark'
      ? 'bg-[#1F1F1F] text-[#E5E5E5] border-[#262626]'
      : variant === 'neutral'
        ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:border-[#262626]'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80] dark:border-[#4ADE80]/30';

  const avatarNode = showImage ? (
    <img
      src={resolvedSrc}
      alt={`Photo de profil de ${name}`}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(resolvedSrc)}
      className={`${SIZE_CLASSES[size]} shrink-0 rounded-[10px] ${
        isBirthday
          ? 'border-0'
          : 'border border-slate-200 dark:border-[#262626]'
      } object-cover ${className}`}
    />
  ) : (
    <div
      aria-label={name}
      className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center rounded-[10px] ${
        isBirthday ? 'border-0' : 'border'
      } font-display font-bold select-none ${bgClasses} ${className}`}
    >
      {computeInitials(name)}
    </div>
  );

  if (!isBirthday) {
    return avatarNode;
  }

  return (
    <div
      className="relative inline-flex shrink-0"
      title="Joyeux anniversaire !"
    >
      {/* Surrounding Firework Bursts */}
      {FIREWORK_BURSTS.map((burst) => (
        <span
          key={burst.id}
          aria-hidden="true"
          className={`pointer-events-none absolute z-20 h-1 w-1 ${burst.positionClass}`}
        >
          <span
            className="birthday-fw-core"
            style={{ '--fw-delay': burst.delay } as CSSProperties}
          />
          {SPARK_ANGLES.map((angle, idx) => (
            <span
              key={angle}
              className="birthday-fw-spark"
              style={
                {
                  '--fw-angle': `${angle}deg`,
                  '--fw-dist': burst.dist,
                  '--fw-delay': burst.delay,
                  '--fw-color': burst.colors[idx % 2],
                } as CSSProperties
              }
            />
          ))}
        </span>
      ))}

      {/* Special Birthday Gradient Frame */}
      <div className="birthday-avatar-frame relative z-10 rounded-[14px] p-[3px]">
        <div className="rounded-[11px] bg-white p-[1.5px] dark:bg-[#161616]">
          {avatarNode}
        </div>
      </div>

      {/* Birthday Cake Badge */}
      <span
        aria-label="Joyeux anniversaire !"
        className="pointer-events-none absolute -bottom-1.5 -right-1.5 z-20 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-amber-400 via-rose-500 to-amber-500 text-white shadow-sm dark:border-[#161616]"
      >
        <Cake className="h-2.5 w-2.5" aria-hidden="true" />
      </span>
    </div>
  );
}

interface PhotoUploadFieldProps {
  label: string;
  name: string;
  photoUrl: string;
  onChange: (nextPhotoUrl: string) => void;
  helperText?: string;
  stacked?: boolean;
}

export function PhotoUploadField({
  label,
  name,
  photoUrl,
  onChange,
  helperText = 'Format JPG, PNG ou WebP · Recadrage carré automatique.',
  stacked = false,
}: PhotoUploadFieldProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setProcessing(true);
    try {
      const dataUrl = await processProfilePhotoFile(file);
      onChange(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger cette photo de profil.'
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="rounded-[12px] border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#262626] dark:bg-[#1F1F1F]">
      <div
        className={
          stacked
            ? 'flex flex-col gap-3'
            : 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'
        }
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <ProfileAvatar name={name || 'Profil'} photoUrl={photoUrl} size="lg" />
          <div className="min-w-0">
            <label
              htmlFor={inputId}
              className="block text-xs font-semibold text-slate-800 dark:text-[#E5E5E5]"
            >
              {label}
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#8E8E8E]">{helperText}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
          <button
            type="button"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:hover:bg-[#262626] disabled:opacity-60 cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            {processing
              ? 'Traitement...'
              : photoUrl
                ? 'Changer la photo'
                : 'Ajouter une photo'}
          </button>

          {photoUrl && (
            <button
              type="button"
              disabled={processing}
              onClick={() => {
                setError(null);
                onChange('');
              }}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-[10px] border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 hover:border-rose-200 dark:border-[#262626] dark:bg-[#161616] dark:text-rose-400 dark:hover:bg-rose-950/40 dark:hover:border-rose-800 disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Retirer
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-2 rounded-[8px] border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </p>
      )}
    </div>
  );
}
