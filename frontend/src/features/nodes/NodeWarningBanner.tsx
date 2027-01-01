import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { classNames } from '@/lib/utils';

interface NodeWarningBannerProps {
  readonly children: React.ReactNode;
  readonly icon?: React.ReactNode;
  readonly className?: string;
}

/** Shared amber warning banner rendered above a canvas node card. */
export const NodeWarningBanner = ({
  children,
  icon = <AlertTriangle size={10} className="shrink-0" />,
  className,
}: NodeWarningBannerProps) => (
  <div className={classNames('absolute -top-10 left-0 right-0 flex justify-center z-[1]', className)}>
    <div className="bg-amber-500 text-white text-[8px] font-bold px-2 py-1 rounded shadow-lg flex items-center gap-1 whitespace-nowrap">
      <span className="shrink-0">{icon}</span>
      <span>{children}</span>
    </div>
  </div>
);
