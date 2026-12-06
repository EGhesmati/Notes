import { useId } from "react";

function classNames(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Open Pond Stamp: airy Nord Fjord circle framing a warm koi arc and glacial wave. */
export function AppIcon({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const koiGrad = `flux-koi-${uid}`;
  const waveGrad = `flux-wave-${uid}`;

  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={classNames("shrink-0", className)}
      fill="none"
    >
      <defs>
        <linearGradient id={koiGrad} x1="12" y1="13" x2="35" y2="25" gradientUnits="userSpaceOnUse">
          <stop stopColor="#eba27e" />
          <stop offset="1" stopColor="#c8684b" />
        </linearGradient>
        <linearGradient id={waveGrad} x1="12" y1="32" x2="36" y2="28" gradientUnits="userSpaceOnUse">
          <stop style={{ stopColor: "var(--primary)" }} />
          <stop offset="1" stopColor="#88c0d0" />
        </linearGradient>
      </defs>

      {/* Crisp theme-adaptive Open Pond Stamp ring */}
      <circle
        cx="24"
        cy="24"
        r="20.5"
        className="fill-card stroke-foreground/22 dark:stroke-primary/45"
        strokeWidth="1.6"
      />

      {/* Lower glacial wave sweep */}
      <path
        d="M12.5 29.8 C16.8 36.2, 29 37.4, 35.6 30 C36.5 29, 35.3 27.6, 33.9 28.5 C28.8 32, 19.6 32, 14.4 28.1 C13.2 27.2, 11.7 28.5, 12.5 29.8 Z"
        fill={`url(#${waveGrad})`}
      />

      {/* Flowing twin-lobe koi tail fin */}
      <path
        d="M16.2 21.8 C12.8 20.6, 10.6 22.8, 10.6 26.2 C12.5 24.8, 14.3 24.4, 16.5 24.7 C15.2 25.8, 14.5 27.2, 14.6 28.8 C16.8 27.4, 18.2 25.5, 18.7 23.2 Z"
        fill="#c8684b"
      />

      {/* Sculpted curved koi body */}
      <path
        d="M16 22.4 C18.5 13.8, 29.4 12.2, 34.8 18.4 C36.6 20.4, 36.2 23.4, 33.4 23.8 C29.8 24.3, 27.8 21.4, 24.4 21.3 C21.2 21.2, 18.9 22.8, 17 24.6 C16 24.2, 15.6 23.4, 16 22.4 Z"
        fill={`url(#${koiGrad})`}
      />

      {/* Soft cream dorsal sheen */}
      <path
        d="M21 16.4 C24.8 14.8, 29.4 15.2, 32.4 17.8"
        stroke="#faf0dc"
        strokeOpacity="0.55"
        strokeWidth="1.25"
        strokeLinecap="round"
      />

      {/* Calm eye */}
      <circle cx="32.4" cy="20.4" r="1.15" fill="#1a2430" />
    </svg>
  );
}
