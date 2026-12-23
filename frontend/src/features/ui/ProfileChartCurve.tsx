import { memo, useId } from 'react';

interface ProfileChartCurveProps {
  readonly areaD: string;
  readonly pathD: string;
  readonly idPrefix: string;
}

/**
 * Shared gradient area + curve rendering for compact traffic profile charts.
 */
export const ProfileChartCurve = memo(function ProfileChartCurve({
  areaD,
  pathD,
  idPrefix
}: ProfileChartCurveProps) {
  const rawGradientId = useId();
  const gradientId = `${idPrefix}-${rawGradientId.replaceAll(':', '')}`;

  return (
    <>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradientId})`} />
      <path d={pathD} fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" />
    </>
  );
});
