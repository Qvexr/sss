interface DecorProps {
  className?: string;
}

/** Chubby sitting cream bunny inspired by the reference illustration */
export function SittingBunny({ className = 'w-16 h-16' }: DecorProps) {
  return (
    <svg
      viewBox="0 0 100 104"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Fluffy tail */}
      <circle cx="23" cy="79" r="9.5" fill="#fffaf0" stroke="#c8b8d8" strokeWidth="2" />
      {/* Left ear */}
      <ellipse cx="38" cy="28" rx="9" ry="22" transform="rotate(-12 38 28)" fill="#fffaf0" stroke="#d9c6e8" strokeWidth="2" />
      <ellipse cx="38" cy="29" rx="4.6" ry="14" transform="rotate(-12 38 29)" fill="#ffd8e8" />
      {/* Right ear */}
      <ellipse cx="62" cy="28" rx="9" ry="22" transform="rotate(12 62 28)" fill="#fffaf0" stroke="#d9c6e8" strokeWidth="2" />
      <ellipse cx="62" cy="29" rx="4.6" ry="14" transform="rotate(12 62 29)" fill="#ffd8e8" />
      {/* Plump body/head */}
      <path
        d="M24 72C24 50 35 41 50 41C65 41 76 50 76 72C76 89 65 96 50 96C35 96 24 89 24 72Z"
        fill="#fffaf3"
        stroke="#d6c4e6"
        strokeWidth="2.2"
      />
      {/* Blush cheeks */}
      <ellipse cx="36" cy="69" rx="5.5" ry="3.2" fill="#ffc4dc" opacity="0.85" />
      <ellipse cx="64" cy="69" rx="5.5" ry="3.2" fill="#ffc4dc" opacity="0.85" />
      {/* Eyes */}
      <circle cx="42" cy="63" r="2.1" fill="#5e4b8a" />
      <circle cx="58" cy="63" r="2.1" fill="#5e4b8a" />
      {/* Little x nose */}
      <path d="M48 66.5L52 70.5M52 66.5L48 70.5" stroke="#5e4b8a" strokeWidth="1.7" strokeLinecap="round" />
      {/* Tiny paws */}
      <ellipse cx="42" cy="92" rx="6" ry="3.5" fill="#fffaf3" stroke="#d6c4e6" strokeWidth="1.8" />
      <ellipse cx="58" cy="92" rx="6" ry="3.5" fill="#fffaf3" stroke="#d6c4e6" strokeWidth="1.8" />
    </svg>
  );
}

/** Peeking bunny head (for label banners like RULES/ABOUT) */
export function PeekingBunny({ className = 'w-11 h-11' }: DecorProps) {
  return (
    <svg
      viewBox="0 0 80 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left ear */}
      <ellipse cx="26" cy="24" rx="8.5" ry="20" transform="rotate(-10 26 24)" fill="#fffaf3" stroke="#d6c4e6" strokeWidth="2.2" />
      <ellipse cx="26" cy="25" rx="4.2" ry="12.5" transform="rotate(-10 26 25)" fill="#ffd8e8" />
      {/* Right ear */}
      <ellipse cx="54" cy="24" rx="8.5" ry="20" transform="rotate(10 54 24)" fill="#fffaf3" stroke="#d6c4e6" strokeWidth="2.2" />
      <ellipse cx="54" cy="25" rx="4.2" ry="12.5" transform="rotate(10 54 25)" fill="#ffd8e8" />
      {/* Head dome */}
      <path
        d="M14 70C14 48 25 36 40 36C55 36 66 48 66 70Z"
        fill="#fffaf3"
        stroke="#d6c4e6"
        strokeWidth="2.2"
      />
      {/* Blush */}
      <ellipse cx="25" cy="59" rx="5" ry="2.8" fill="#ffc4dc" opacity="0.85" />
      <ellipse cx="55" cy="59" rx="5" ry="2.8" fill="#ffc4dc" opacity="0.85" />
      {/* Eyes */}
      <circle cx="32" cy="54" r="2.2" fill="#5e4b8a" />
      <circle cx="48" cy="54" r="2.2" fill="#5e4b8a" />
      {/* Little x nose */}
      <path d="M38 57L42 61M42 57L38 61" stroke="#5e4b8a" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

/** Cute purple daisy + tulip duo */
export function TulipDuo({ className = 'w-12 h-11' }: DecorProps) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Daisy stem */}
      <path d="M20 55V33" stroke="#7d6dc4" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M20 45L13 41" stroke="#7d6dc4" strokeWidth="2" strokeLinecap="round" />
      {/* Daisy petals */}
      <g fill="#c97ce2" stroke="#9e5bc0" strokeWidth="1">
        <circle cx="20" cy="22" r="4.5" />
        <circle cx="28" cy="27" r="4.5" />
        <circle cx="25" cy="36" r="4.5" />
        <circle cx="15" cy="36" r="4.5" />
        <circle cx="12" cy="27" r="4.5" />
      </g>
      <circle cx="20" cy="30" r="3.8" fill="#ffd9ec" />

      {/* Tulip stem */}
      <path d="M44 55V29" stroke="#7d6dc4" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M44 46L52 40" stroke="#7d6dc4" strokeWidth="2.2" strokeLinecap="round" />
      {/* Tulip head */}
      <path
        d="M34 22C34 31 38 35 44 35C50 35 54 31 54 22L49 26L44 16L39 26L34 22Z"
        fill="#d184e8"
        stroke="#8d55b8"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M40 28C40 31 42 33 44 33" stroke="#f5d5ff" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Cute lilac-orchid carrot for the music player box */
export function LavenderCarrot({ className = 'w-12 h-10' }: DecorProps) {
  return (
    <svg
      viewBox="0 0 64 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Leafy crown */}
      <path d="M45 18C49 9 56 8 58 11C55 15 51 17 47 20" fill="#8b7ad6" stroke="#6855b0" strokeWidth="1.5" />
      <path d="M48 22C55 17 61 19 61 23C57 26 52 25 48 24" fill="#9c8be0" stroke="#6855b0" strokeWidth="1.5" />
      <path d="M42 15C44 8 47 5 50 7C50 11 47 14 44 18" fill="#a898e8" stroke="#6855b0" strokeWidth="1.5" />
      {/* Carrot body */}
      <path
        d="M9 39C7 37 16 25 32 16C40 12 47 17 44 25C36 37 13 43 9 39Z"
        fill="#c97be4"
        stroke="#7d6dc4"
        strokeWidth="2"
      />
      {/* Cute stripe ticks */}
      <path d="M23 26L28 32" stroke="#f4d8ff" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M31 21L35 26" stroke="#f4d8ff" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M16 33L19 37" stroke="#f4d8ff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Soft white cloud silhouette for behind headings */
export function SoftCloud({ className = 'w-24 h-12' }: DecorProps) {
  return (
    <svg
      viewBox="0 0 120 60"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18 48H102C111 48 117 42 117 34C117 27 111 21 103 21C101 12 93 6 84 6C77 6 70 10 66 16C62 12 56 10 49 10C37 10 27 19 26 30C19 30 13 35 13 41C13 45 15 48 18 48Z"
        fill="#ffffff"
        opacity="0.92"
      />
    </svg>
  );
}
