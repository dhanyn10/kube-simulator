import React from 'react';
import { classNames } from '@/lib/utils';

interface NodeMetricRowProps {
  readonly label: React.ReactNode;
  readonly children: React.ReactNode;
  readonly labelClassName?: string;
  readonly valueClassName?: string;
  readonly valueTitle?: string;
  readonly className?: string;
}

/** Shared key/value metric row used inside canvas node cards. */
export const NodeMetricRow = ({
  label,
  children,
  labelClassName,
  valueClassName,
  valueTitle,
  className,
}: NodeMetricRowProps) => (
  <div className={classNames('node-metric-row', className)}>
    <span className={labelClassName}>{label}</span>
    <span className={valueClassName} title={valueTitle}>{children}</span>
  </div>
);
