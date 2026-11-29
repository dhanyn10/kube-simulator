import { Globe } from 'lucide-react';
import { Modal } from '@/components/Modals/Modal';
import {
  IngressBackendSection,
  IngressClassSection,
  IngressEnvironmentSection,
  IngressHostSection,
  IngressPathSection,
  IngressTlsSection,
  type IngressSectionProps,
} from '@/components/Config/IngressConfigSections';

interface IngressSettingsModalProps extends IngressSectionProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/**
 * Full Ingress configuration dialog: environment, host, TLS, backend, class, and paths.
 */
export const IngressSettingsModal = ({
  isOpen,
  onClose,
  ...sectionProps
}: IngressSettingsModalProps) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title="Ingress Settings"
    subtitle="Full configuration for this Ingress resource"
    icon={Globe}
    iconColorClass="text-rose-400"
    widthClass="w-full max-w-2xl"
    maxHeightClass="max-h-[85vh]"
    footer={
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-mono hover:bg-rose-500/20"
        >
          Done
        </button>
      </div>
    }
  >
    <div className="space-y-4" data-testid="ingress-settings-modal-content">
      <IngressEnvironmentSection {...sectionProps} forceVisible />
      <IngressHostSection {...sectionProps} forceVisible />
      <IngressTlsSection {...sectionProps} forceVisible />
      <IngressBackendSection {...sectionProps} forceVisible />
      <IngressClassSection {...sectionProps} forceVisible />
      <IngressPathSection {...sectionProps} forceVisible />
    </div>
  </Modal>
);
