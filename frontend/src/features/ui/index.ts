/**
 * UI feature — shared primitives (dropdowns, context menus, charts, validation).
 */


export type { InternetProfileItem } from './kubechart';
export { PROFILE_INTERVAL_OPTIONS, HOURS_OF_DAY, resolvePadding, formatMinuteToHHMM, hasSubHourlyKeys, detectProfileInterval, calculateMinutePoint, getInterpolatedValueForMinute, resampleProfileHourly, resampleProfileToInterval, convertProfileToTimeSeries, computeYAxisTicks, computeChartLayout, generateProfileIntervalPoints, calculateProfileChartData, calculateDynamicLabelStep, calculateHourIndexFromX, calculateMinuteIndexFromX, calculateYValueFromPointer, calculateProfileHoverData } from './kubechart';
export { initMainLogger } from './mainLogger';
export { useGlobalContextMenu } from './useGlobalContextMenu';
export { ContextMenu } from './ContextMenu';
export { SidebarContextMenu } from './SidebarContextMenu';
