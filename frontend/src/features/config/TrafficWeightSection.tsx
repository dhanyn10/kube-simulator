import { useCallback, useState } from 'react';
import { Gauge, SlidersHorizontal } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { calculateExpectedTrafficWeight } from '@/domain/k8s/trafficWeight';
import { ConfigSection } from '@/features/ui/ConfigSectionControls';
import { useFlowStore } from '@/store/useFlowStore';
import { TrafficWeightModal } from './TrafficWeightModal';

interface TrafficWeightSectionProps {
  readonly selectedNode: any;
  readonly performUpdate: (updates: any) => void;
}

/**
 * Internet configuration section showing the active weight/mix profile and
 * opening the profile manager modal.
 */
export const TrafficWeightSection = ({ selectedNode, performUpdate }: TrafficWeightSectionProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const isDark = colorMode === 'dark';
  const [isModalOpen, setIsModalOpen] = useState(false);
  const profile = selectedNode?.data?.trafficWeightProfile;
  const expectedWeight = calculateExpectedTrafficWeight(profile);

  const handleOpen = useCallback(() => setIsModalOpen(true), []);
  const handleClose = useCallback(() => setIsModalOpen(false), []);

  return (
    <>
      <ConfigSection title="Weight Profile" icon={Gauge}>
        <div className={classNames(
          'rounded-lg border p-2.5 space-y-2',
          isDark ? 'bg-slate-900/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'
        )}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className={classNames('text-xs font-bold truncate', isDark ? 'text-slate-200' : 'text-slate-800')}>
                {profile?.name || 'Uniform (1×)'}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {profile
                  ? `${profile.entries.length} connection load types · expected ×${Number(expectedWeight.toFixed(2))}`
                  : 'Connection load uses uniform weight ×1 after traffic volume.'}
              </div>
            </div>
            {profile && (
              <span className="shrink-0 text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-blue-500/40 bg-blue-500/10 text-blue-400">
                ×{Number(expectedWeight.toFixed(2))}
              </span>
            )}
          </div>

          {profile && (
            <div className="flex flex-wrap gap-1">
              {profile.entries.map((entry: any, index: number) => (
                <span
                  key={`${entry.id || entry.label}-${index}`}
                  className={classNames(
                    'text-[9px] font-mono px-1.5 py-0.5 rounded border',
                    isDark ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-white border-slate-200 text-slate-600'
                  )}
                >
                  {entry.label} {Math.round(entry.probability * 100)}% ×{entry.weight}
                </span>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleOpen}
            data-testid="open-traffic-weight-modal-btn"
            className={classNames(
              'w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[10px] font-bold border transition-colors',
              'border-blue-500/40 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20'
            )}
          >
            <SlidersHorizontal size={12} />
            <span>{profile ? 'Configure Weight Profile' : 'Set Weight Profile'}</span>
          </button>
        </div>
      </ConfigSection>

      <TrafficWeightModal
        isOpen={isModalOpen}
        onClose={handleClose}
        selectedNode={selectedNode}
        performUpdate={performUpdate}
      />
    </>
  );
};
