type IconProps = { className?: string };

const strokeProps = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function IconLogo({ className }: IconProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <ellipse
        cx="24"
        cy="24"
        rx="20"
        ry="7.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        transform="rotate(-28 24 24)"
        opacity="0.55"
      />
      <ellipse
        cx="24"
        cy="24"
        rx="14"
        ry="4.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        transform="rotate(34 24 24)"
        opacity="0.28"
      />
      <circle cx="24" cy="24" r="5.2" fill="currentColor" />
      <circle cx="39.6" cy="16.3" r="2.1" fill="currentColor" />
      <circle cx="11.4" cy="30.2" r="1.3" fill="currentColor" opacity="0.7" />
    </svg>
  );
}

export function IconOrrery({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <circle cx="12" cy="12" r="2.1" />
      <ellipse cx="12" cy="12" rx="9.2" ry="4.1" transform="rotate(-24 12 12)" />
      <ellipse cx="12" cy="12" rx="5.8" ry="2.6" transform="rotate(38 12 12)" opacity="0.55" />
      <circle cx="19" cy="7.9" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconProbe({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M4.2 11.2a7.8 7.8 0 0 1 15.6 0Z" />
      <path d="M12 11.2V6.4" />
      <circle cx="12" cy="5.4" r="1" />
      <path d="M8.7 11.2 4 19.2M15.3 11.2l4.7 8" />
      <path d="M8.7 11.2h6.6" />
      <circle cx="12" cy="11.2" r="1.15" fill="currentColor" stroke="none" />
      <path d="M6.8 17.2h10.4" opacity="0.5" />
    </svg>
  );
}

export function IconSliders({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h2M10 12h10" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="7" cy="17" r="2" />
    </svg>
  );
}

export function IconX({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function IconPlay({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M8.2 5.2v13.6a.7.7 0 0 0 1.07.6l10.4-6.8a.7.7 0 0 0 0-1.2L9.27 4.6a.7.7 0 0 0-1.07.6Z" />
    </svg>
  );
}

export function IconPause({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <rect x="6.2" y="5" width="3.8" height="14" rx="1.1" />
      <rect x="14" y="5" width="3.8" height="14" rx="1.1" />
    </svg>
  );
}

export function IconArrowLeft({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function IconArrowRight({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function IconChevronLeft({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />
    </svg>
  );
}

export function IconChevronRight({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
    </svg>
  );
}

export function IconChevronDown({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="m6 9.5 6 6 6-6" />
    </svg>
  );
}

export function IconCamera({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M4 8.6h3l1.4-2.1h7.2L17 8.6h3v9.2a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 17.8Z" />
      <circle cx="12" cy="13" r="3.2" />
      <path d="M8.2 5.2h7.6" opacity="0.5" />
    </svg>
  );
}

export function IconRotate({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M19.4 12a7.4 7.4 0 1 1-2.2-5.3" />
      <path d="M19.6 4.6v4.2h-4.2" />
      <path d="M12 8.6v6.8l3-1.8" opacity="0.65" />
    </svg>
  );
}

export function IconHotspots({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <circle cx="12" cy="12" r="8.2" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <path d="M12 3.8v2.1M20.2 12h-2.1M12 20.2v-2.1M3.8 12h2.1" />
    </svg>
  );
}

export function IconClock({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.4V12l3.1 1.9" />
    </svg>
  );
}

export function IconSparkle({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M12 3.6c.7 4.6 2.3 6.2 6.9 6.9-4.6.7-6.2 2.3-6.9 6.9-.7-4.6-2.3-6.2-6.9-6.9 4.6-.7 6.2-2.3 6.9-6.9Z" />
      <path d="M18.6 16.4c.25 1.6.8 2.15 2.4 2.4-1.6.25-2.15.8-2.4 2.4-.25-1.6-.8-2.15-2.4-2.4 1.6-.25 2.15-.8 2.4-2.4Z" opacity="0.65" />
    </svg>
  );
}

export function IconExpand({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <path d="M9 4.8H4.8V9M15 4.8h4.2V9M9 19.2H4.8V15M15 19.2h4.2V15" />
    </svg>
  );
}

export function IconInfo({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...strokeProps}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 10.8v5.2" />
      <circle cx="12" cy="7.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}
