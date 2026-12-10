import React from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/**
 * Custom "arrows from axis" icons (not yet in the installed lucide-react
 * version). Rendered with the same conventions as lucide icons so they can be
 * used anywhere a `LucideIcon` is expected.
 *
 * Lives under `lib` (not `components`) so both presentation components and
 * feature hooks in `activities` may import it without crossing layer boundaries.
 */
const createAxisArrowsIcon = (paths: React.ReactNode, displayName: string): LucideIcon => {
  const Icon = React.forwardRef<SVGSVGElement, LucideProps>(
    ({ size = 24, strokeWidth = 2, ...rest }, ref) => (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...rest}
      >
        {paths}
      </svg>
    )
  );
  Icon.displayName = displayName;
  return Icon as unknown as LucideIcon;
};

/** Arrows pointing horizontally (left/right) — used for HPA (horizontal scaling). */
export const ArrowsFromAxisHorizontalIcon = createAxisArrowsIcon(
  <>
    <path d="M12 10V8" />
    <path d="M12 16v-2" />
    <path d="M12 22v-2" />
    <path d="M12 4V2" />
    <path d="m19 15 3-3-3-3" />
    <path d="M22 12h-6" />
    <path d="m5 15-3-3 3-3" />
    <path d="M8 12H2" />
  </>,
  'ArrowsFromAxisHorizontal'
);

/** Arrows pointing vertically (up/down) — used for VPA (vertical scaling). */
export const ArrowsFromAxisVerticalIcon = createAxisArrowsIcon(
  <>
    <path d="M10 12H8" />
    <path d="M12 16v6" />
    <path d="M12 2v6" />
    <path d="M16 12h-2" />
    <path d="M22 12h-2" />
    <path d="M4 12H2" />
    <path d="m9 19 3 3 3-3" />
    <path d="m9 5 3-3 3 3" />
  </>,
  'ArrowsFromAxisVertical'
);
