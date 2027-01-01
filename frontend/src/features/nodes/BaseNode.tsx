import React, { memo } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AttachedResourcesFooter } from './AttachedResourcesFooter';
import { K8sNodeData } from '@/types';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import { QuickConnectArrows } from './QuickConnectArrows';
import { NodeHandles } from './NodeHandles';
import { NodeActionButtons } from './NodeActionButtons';
import { NodeRenameInput } from './NodeRenameInput';
import { NodePodBadges } from './NodePodBadges';
import { ForbiddenOverlay } from './ForbiddenOverlay';
import { useBaseNodeHandler } from './useBaseNode';
import { NodeStatusIndicator, ReplicaProgress } from './BaseNodeIndicators';
import { NodeHeader } from './NodeHeader';

/**
 * Generic canvas node wrapper: renders title + icon + settings button, handles hover/detaching
 * visual states and context menu; delegates settings/details to children.
 */
export const BaseNode = memo(({
  children,
  data,
  selected,
  title,
  icon: Icon,
  color,
  id,
  type,
  hideSettings,
  statusOverride,
  bottomSourceClassName,
  rightSourceClassName,
  hideDefaultHandles,
  variant = 'default',
  copies,
  headerActions,
  resizer,
  renameInputClassName,
  renameButtonClassName,
}: {
  children?: React.ReactNode;
  data: K8sNodeData;
  selected?: boolean;
  title: React.ReactNode;
  icon: any;
  color: string;
  id: string;
  type: string;
  hideSettings?: boolean;
  statusOverride?: 'pending' | 'ready' | 'crashing';
  bottomSourceClassName?: string;
  rightSourceClassName?: string;
  hideDefaultHandles?: boolean;
  /** `workload` swaps in the dashed p-6 container used by Deployment/StatefulSet cards. */
  variant?: 'default' | 'workload';
  /** Explicit replica copy count for workload cards (drives stacked badge/progress). */
  copies?: number;
  /** Extra controls rendered in the header action row before the default actions. */
  headerActions?: React.ReactNode;
  /** Optional React Flow resizer rendered inside the card container. */
  resizer?: React.ReactNode;
  /** Styling for the inline rename input on the workload overlay header. */
  renameInputClassName?: string;
  /** Styling for the inline rename button text on the workload overlay header. */
  renameButtonClassName?: string;
}) => {
  const {
    colorMode,
    transitionClasses,
    isEditing,
    setIsEditing,
    editValue,
    setEditValue,
    inputRef,
    handleRename,
    onKeyDown,
    errorMessage,
    isPending,
    isReady,
    isCrashing,
    statusIconColor,
    statusTextColor,
    statusDotColor,
    containerClasses,
    progressEmptyBgClass,
    replicas,
    showDashedProgress,
    isStackedCard,
    isAutocompleteHovered,
    hoveredPodIndex,
    borderColorHex,
    displayLabel,
  } = useBaseNodeHandler({ id, data, selected, color, statusOverride, nodeType: type, variant });

  const isChildPod = Boolean(data.parentId);
  const isQuickConnectTarget = useFlowStore((state) => state.quickConnectTargetNodeId === id);
  const resolvedType = data.type || type;
  const isWorkloadVariant = variant === 'workload';
  const effectiveReplicas = copies ?? replicas;
  // Replica stacked borders and progress bars belong to Pod cards only; workload
  // container cards must not duplicate them for their replica count.
  const showCopiesStack = !isWorkloadVariant && isStackedCard;
  const showProgress = !isWorkloadVariant && showDashedProgress;
  const renameInput = (
    <NodeRenameInput
      isEditing={isEditing} setIsEditing={setIsEditing} editValue={editValue} setEditValue={setEditValue}
      inputRef={inputRef} handleRename={handleRename} onKeyDown={onKeyDown} colorMode={colorMode}
      label={displayLabel}
      className={isWorkloadVariant ? 'text-sm' : 'w-full min-w-0 max-w-full'}
      inputClassName={isWorkloadVariant ? renameInputClassName : undefined}
      buttonClassName={isWorkloadVariant ? renameButtonClassName : undefined}
      errorMessage={errorMessage}
    />
  );
  const statusIcons = (
    <>
      {isPending && <AlertCircle size={10} className="text-red-500" />}
      {isReady && <CheckCircle2 size={10} className="text-emerald-500" />}
    </>
  );

  return (
    <div className={classNames(
      containerClasses,
      transitionClasses,
      "transition-[border-color,background-color,box-shadow] duration-200 relative",
      isQuickConnectTarget && "ring-4 ring-emerald-400/80 shadow-[0_0_24px_rgba(52,211,153,0.6)] animate-pulse"
    )}>
      <ForbiddenOverlay nodeType={resolvedType || (typeof title === 'string' ? title : undefined)} data={data} />
      {isAutocompleteHovered && (
        <svg
          aria-hidden="true"
          className="traffic-line absolute inset-0 w-full h-full pointer-events-none z-30 overflow-visible"
        >
          <rect
            x="0" y="0"
            width="100%"
            height="100%"
            rx="8"
            fill="none"
            stroke={borderColorHex}
            strokeWidth="2.5"
            strokeDasharray="6 4"
            className="traffic-line"
          />
        </svg>
      )}
      {showCopiesStack && (
        <div className={classNames("absolute -right-1.5 -top-1.5 w-full h-full border-2 rounded-lg -z-10", colorMode === 'dark' ? "bg-slate-800/50 border-slate-700" : "bg-slate-50 border-slate-300")} />
      )}

      {resizer}
      {!isChildPod && <QuickConnectArrows nodeId={id} color={color} />}

      {isWorkloadVariant ? (
        <>
          {/* Namespace-style overlay header: badge/tag and rename title on the top border. */}
          <div className="absolute -top-3 left-8 flex items-center gap-2 z-10 min-w-0">
            {isCrashing ? 'Crashing' : (title || data.type)}
            {renameInput}
          </div>
          <div className="absolute top-2 right-2 z-10 flex items-center gap-0.5">
            <NodeStatusIndicator type={resolvedType} statusDotColor={statusDotColor} />
            {headerActions}
            {statusIcons}
            <NodeActionButtons id={id} onDelete={data.onDelete} colorMode={colorMode} hideSettings={hideSettings} />
          </div>
        </>
      ) : (
        <NodeHeader
          className="mb-2"
          icon={Icon}
          iconClassName={statusIconColor}
          title={isCrashing ? 'Crashing' : (title || data.type)}
          titleClassName={statusTextColor}
          actions={(
            <>
              {headerActions}
              {statusIcons}
              <NodeActionButtons id={id} onDelete={data.onDelete} colorMode={colorMode} hideSettings={hideSettings} />
            </>
          )}
        >
          <NodeStatusIndicator type={resolvedType} statusDotColor={statusDotColor} />
          {showCopiesStack && (
            <span className={classNames("text-[8px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0", colorMode === 'dark' ? "bg-blue-500/20 text-blue-400" : "bg-blue-500 text-white")}>
              x{effectiveReplicas}
            </span>
          )}
        </NodeHeader>
      )}

      <div className="flex-1 flex flex-col gap-2 min-h-0 min-w-0">
        <div className="flex flex-col gap-1.5 min-w-0">
          {!isWorkloadVariant && renameInput}

          {!isWorkloadVariant && (
            <ReplicaProgress id={id} replicas={effectiveReplicas} parentReplicas={data.parentReplicas} showDashedProgress={showProgress} colorMode={colorMode} progressEmptyBgClass={progressEmptyBgClass} isAutocompleteHovered={isAutocompleteHovered} hoveredPodIndex={hoveredPodIndex} isPending={isPending} isCrashing={isCrashing} isReady={isReady} />
          )}
          <NodePodBadges data={data} nodeId={id} />
        </div>
        <div className="flex-1 flex flex-col gap-1.5 shrink-0 min-w-0">{children}</div>

        <AttachedResourcesFooter data={data} nodeId={id} />
      </div>

      {!isChildPod && !hideDefaultHandles && (
        <NodeHandles
          color={color}
          bottomSourceClassName={bottomSourceClassName}
          rightSourceClassName={rightSourceClassName}
        />
      )}
    </div>
  );
});
