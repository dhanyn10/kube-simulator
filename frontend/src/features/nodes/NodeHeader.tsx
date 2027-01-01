import React from 'react';
import { classNames } from '@/lib/utils';

interface NodeHeaderProps {
  readonly icon?: React.ComponentType<{ size?: number; className?: string }>;
  readonly iconSize?: number;
  readonly iconClassName?: string;
  readonly title?: React.ReactNode;
  readonly titleClassName?: string;
  readonly children?: React.ReactNode;
  readonly actions?: React.ReactNode;
  readonly className?: string;
}

/** Shared header row for canvas node cards (icon, title, status slots, actions). */
export const NodeHeader = ({
  icon: Icon,
  iconSize = 12,
  iconClassName,
  title,
  titleClassName,
  children,
  actions,
  className,
}: NodeHeaderProps) => (
  <div className={classNames('flex items-center justify-between gap-2 shrink-0 min-w-0', className)}>
    <div className="flex items-center gap-1.5 min-w-0 flex-1">
      {Icon && <Icon size={iconSize} className={iconClassName} />}
      {title !== undefined && title !== null && (
        typeof title === 'string' || typeof title === 'number'
          ? (
            <span className={classNames('text-[8px] font-bold tracking-widest uppercase shrink-0', titleClassName)}>
              {title}
            </span>
          )
          : title
      )}
      {children}
    </div>
    {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
  </div>
);
