import type { SVGProps } from 'react';

export function TricycleIcon({
  className = 'w-4 h-4',
  ...props
}: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      {/* Covered passenger sidecar canopy */}
      <path d="M3.5 9.5C3.5 7.3 4.8 6.5 6.8 6.5H11C12 6.5 12.5 7.4 12.5 9.5H3.5Z" />
      {/* Sidecar back, front pillar, and lower frame */}
      <path d="M3.5 9.5V15.5H4" />
      <path d="M12.5 9.5V15.5" />
      <path d="M9 15.5H16" />
      {/* Motorcycle seat/midframe & handlebar/front fork */}
      <path d="M12.5 13H16" />
      <path d="M14.5 7.5H16.5" />
      <path d="M15.5 7.5L18.5 17.5" />
      <path d="M17.2 11.5H18.8" />
      {/* Rear and front wheels */}
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="18.5" cy="17.5" r="2.5" />
    </svg>
  );
}
