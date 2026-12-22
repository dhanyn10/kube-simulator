import React from 'react';
import { Folder } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { formatDateModified, getHeaderProfileName } from './fileBackstageHelpers';
import { ResourceBadgeList, DetectedResource } from '@/features/scenarios/scenarioDetector';

interface SaveModalHeaderProps {
  readonly currentProject: { id: number; name: string } | null;
  readonly newProjectName: string;
  readonly activeLocation: string;
  readonly currentCanvasResources: DetectedResource[];
  readonly colorMode: string;
}

export const SaveModalHeader: React.FC<SaveModalHeaderProps> = ({
  currentProject,
  newProjectName,
  activeLocation,
  currentCanvasResources,
  colorMode,
}) => {
  const isDark = colorMode === 'dark';
  return (
    <div className={classNames(
      "p-3.5 rounded-xl border flex items-center justify-between",
      isDark ? "bg-slate-900/90 border-slate-800" : "bg-slate-50 border-slate-200"
    )}>
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
          <Folder size={18} />
        </div>
        <div>
          <div className={classNames("text-xs font-bold tracking-tight font-mono", isDark ? "text-slate-200" : "text-slate-800")}>
            {getHeaderProfileName(currentProject, newProjectName)}
          </div>
          <p
            title={activeLocation}
            className={classNames("text-[11px] font-mono flex items-center gap-1.5 mt-0.5 cursor-help", isDark ? "text-slate-400" : "text-slate-600")}
          >
            <span>Location:</span>
            <span className="text-blue-500 font-bold truncate max-w-[360px]">{activeLocation}</span>
          </p>
          <ResourceBadgeList
            resources={currentCanvasResources}
            colorMode={colorMode}
            testId="current-profile-badges"
            prefixKey="current-profile"
            className="mt-1.5"
          />
        </div>
      </div>
      <div className="text-right">
        <span className={classNames("text-[10px] uppercase font-bold tracking-wider block", isDark ? "text-slate-400" : "text-slate-500")}>Date Modified</span>
        <span className={classNames("text-[11px] font-mono font-medium", isDark ? "text-slate-300" : "text-slate-600")}>{formatDateModified(Date.now())}</span>
      </div>
    </div>
  );
};
