function classNames(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Calm Nord water-vessel mark aligned with the PixiJS focus timer aesthetic. */
export function AppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={classNames("shrink-0", className)}
      fill="none"
    >
      <defs>
        <clipPath id="nord-vessel-clip">
          <circle cx="24" cy="24" r="18" />
        </clipPath>
        <linearGradient id="nord-water-fill" x1="24" y1="22" x2="24" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#88C0D0" />
          <stop offset="1" stopColor="#5E81AC" />
        </linearGradient>
      </defs>

      {/* Polar Night outer vessel */}
      <circle cx="24" cy="24" r="21" fill="#2B303B" />
      <circle cx="24" cy="24" r="20" stroke="#88C0D0" strokeOpacity="0.35" strokeWidth="1.5" />

      {/* Water surface & calm wave inside the circular vessel */}
      <g clipPath="url(#nord-vessel-clip)">
        <rect x="6" y="6" width="36" height="36" fill="#353C49" />
        <path
          d="M4 27C10 24.5 16 24.5 22 27C28 29.5 34 29.5 44 26.5V44H4V27Z"
          fill="url(#nord-water-fill)"
        />
        <path
          d="M4 27C10 24.5 16 24.5 22 27C28 29.5 34 29.5 44 26.5"
          stroke="#ECEFF4"
          strokeOpacity="0.7"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>

      {/* Crisp minimal note lines floating above the waterline */}
      <rect x="15" y="13.5" width="18" height="2.4" rx="1.2" fill="#ECEFF4" />
      <rect x="15" y="18.5" width="11.5" height="2.2" rx="1.1" fill="#D8DEE9" fillOpacity="0.7" />
    </svg>
  );
}
