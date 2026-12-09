import React, { useEffect, useState } from 'react';
import { ArrowsFromAxisVerticalIcon } from '@/components/UI/icons/ArrowsFromAxisIcons';
import { Modal } from './Modal';
import { SelectorGroup } from '@/components/UI/SelectorGroup';
import { K8sVpaItem, VpaUpdateMode } from '@/types';
import { useFlowStore } from '@/store';
import { cn, sanitizeSlug } from '@/lib/utils';
import { createVpaItemId } from '@/activities/config/vpaItemActions';

interface VPAModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly targetNodeId: string | null;
  readonly targetNodeLabel?: string;
  readonly initialVpa?: K8sVpaItem | null;
  readonly onSave: (vpaItem: K8sVpaItem) => void;
}

const UPDATE_MODE_OPTIONS: Array<{ label: string; value: VpaUpdateMode }> = [
  { label: 'Off', value: 'Off' },
  { label: 'Initial', value: 'Initial' },
  { label: 'Recreate', value: 'Recreate' },
  { label: 'Auto', value: 'Auto' },
];

const MODE_HINTS: Record<VpaUpdateMode, string> = {
  Off: 'Only produces recommendations; it never changes requests automatically.',
  Initial: 'Applies recommendations only when pods are first created.',
  Recreate: 'Applies recommendations by recreating pods when needed.',
  Auto: 'Applies recommendations continuously, recreating pods as required.',
};

/**
 * Modal for creating/editing a VerticalPodAutoscaler attached to a workload.
 * Captures the VPA name and `updateMode`; the manifest generator emits
 * `autoscaling.k8s.io/v1` (requires the VPA CRDs on the target cluster).
 */
export const VPAModal: React.FC<VPAModalProps> = ({
  isOpen,
  onClose,
  targetNodeId,
  targetNodeLabel,
  initialVpa,
  onSave,
}) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const [name, setName] = useState('app-vpa');
  const [updateMode, setUpdateMode] = useState<VpaUpdateMode>('Off');

  useEffect(() => {
    if (!isOpen) return;
    setName(initialVpa?.name || 'app-vpa');
    setUpdateMode(initialVpa?.updateMode || 'Off');
  }, [isOpen, initialVpa, targetNodeId]);

  if (!isOpen) return null;

  const inputClass = cn(
    'w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all',
    colorMode === 'dark'
      ? 'bg-slate-950 border-slate-800 text-slate-100'
      : 'bg-slate-50 border-slate-300 text-slate-900'
  );

  const cancelClass = cn(
    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border',
    colorMode === 'dark'
      ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
      : 'border-slate-300 hover:bg-slate-100 text-slate-700'
  );

  const handleSave = () => {
    const vpaItem: K8sVpaItem = {
      id: initialVpa?.id || createVpaItemId(),
      name: sanitizeSlug(name) || 'unnamed-vpa',
      updateMode,
    };
    onSave(vpaItem);
    onClose();
  };

  const title = initialVpa ? 'Edit Vertical Pod Autoscaler' : 'Attach Vertical Pod Autoscaler';
  const subtitle = targetNodeLabel ? `Target card: ${targetNodeLabel}` : 'Configure VerticalPodAutoscaler';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      icon={ArrowsFromAxisVerticalIcon}
      iconColorClass="text-emerald-400"
      widthClass="w-full max-w-xl"
      maxHeightClass="h-[70vh]"
      footer={(
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={cancelClass}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all cursor-pointer"
          >
            {initialVpa ? 'Update VPA' : 'Attach VPA'}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="vpa-name-input" className="form-label">
            VPA Name
          </label>
          <input
            id="vpa-name-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. app-vpa"
            maxLength={63}
            className={inputClass}
          />
        </div>

        <div>
          <span className="form-label">Update Mode</span>
          <div className="mt-2">
            <SelectorGroup
              options={UPDATE_MODE_OPTIONS.map((opt) => ({ label: opt.label, value: opt.value }))}
              currentValue={updateMode}
              onSelect={(val) => setUpdateMode(val as VpaUpdateMode)}
              colorMode={colorMode}
              activeColorClass="bg-emerald-600 border-emerald-600 text-white"
            />
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
            {MODE_HINTS[updateMode]}
          </p>
        </div>
      </div>
    </Modal>
  );
};
