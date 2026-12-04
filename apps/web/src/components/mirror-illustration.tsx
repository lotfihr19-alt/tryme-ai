/**
 * Brand illustration (not an AI output): the arched fitting-room mirror,
 * split into the customer's photo (left) and the try-on (right).
 */
export function MirrorIllustration({ className }: { className?: string }) {
  const body = "M118 214 Q124 190 160 184 L200 196 L240 184 Q276 190 282 214 L300 380 L270 384 L262 270 L260 520 L140 520 L138 270 L130 384 L100 380 Z";
  return (
    <svg viewBox="0 0 400 520" className={className} role="img" aria-label="Illustration: a customer photo on the left and the same person wearing the selected jacket on the right">
      <defs>
        <clipPath id="arch"><path d="M0 520V200a200 200 0 0 1 400 0v320Z" /></clipPath>
        <clipPath id="left"><rect width="200" height="520" /></clipPath>
        <clipPath id="right"><rect x="200" width="200" height="520" /></clipPath>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--blush)" />
          <stop offset="1" stopColor="var(--muted)" />
        </linearGradient>
      </defs>
      <g clipPath="url(#arch)">
        <rect width="400" height="520" fill="url(#sky)" />
        <rect x="200" width="200" height="520" fill="var(--signal)" opacity=".08" />
        <ellipse cx="200" cy="512" rx="150" ry="16" fill="var(--foreground)" opacity=".08" />
        {/* head + neck */}
        <rect x="184" y="150" width="32" height="44" rx="10" fill="#c99376" />
        <path d="M200 70c-30 0-46 22-44 52 2 26 18 44 44 44s42-18 44-44c2-30-14-52-44-52Z" fill="#d8a487" />
        <path d="M154 118c-6-44 26-64 52-62 34 2 48 30 40 60-8-18-22-28-46-28-22 0-38 10-46 30Z" fill="#2a1d17" />
        {/* before: plain tee */}
        <g clipPath="url(#left)">
          <path d={body} fill="#cfc7c1" />
        </g>
        {/* after: jacket */}
        <g clipPath="url(#right)">
          <path d={body} fill="#1d2130" />
          <path d="M184 186 L200 300 L216 186 L230 190 L208 330 L200 520 L192 330 L170 190 Z" fill="#f4f0ec" opacity=".92" />
          <path d="M216 186 L200 300 L236 250 Z" fill="#0d0f17" />
          <circle cx="212" cy="360" r="4" fill="#d6b77a" /><circle cx="212" cy="410" r="4" fill="#d6b77a" />
        </g>
        {/* split line */}
        <rect x="198" y="0" width="4" height="520" fill="var(--signal)" />
        <circle cx="200" cy="300" r="15" fill="var(--signal)" />
        <path d="M193 300l-4 0m4 -5-5 5 5 5M207 295l5 5-5 5" stroke="var(--signal-foreground)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </g>
      <path d="M4 516V200a196 196 0 0 1 392 0v316Z" fill="none" stroke="var(--foreground)" strokeWidth="8" />
    </svg>
  );
}
