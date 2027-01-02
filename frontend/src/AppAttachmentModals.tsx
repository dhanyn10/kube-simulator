import type { AttachmentHandlers } from '@/hooks/useAttachmentHandlers';
import { RoleModal } from '@/features/iam';
import {
  ConfigMapModal,
  SecretModal,
  HPAModal,
  VPAModal,
  ResourceLimitModal,
} from '@/features/modals';

interface AppAttachmentModalsProps {
  attachments: AttachmentHandlers;
}

export function AppAttachmentModals({ attachments }: Readonly<AppAttachmentModalsProps>) {
  const {
    roleModalTargetNode,
    setRoleModalTargetNode,
    configMapModalTargetNode,
    setConfigMapModalTargetNode,
    secretModalTargetNode,
    setSecretModalTargetNode,
    hpaModalTargetNode,
    setHpaModalTargetNode,
    vpaModalTargetNode,
    setVpaModalTargetNode,
    resourceLimitModalTargetNode,
    setResourceLimitModalTargetNode,
    handleRoleSave,
    handleConfigMapSave,
    handleSecretSave,
    handleHpaSave,
    handleVpaSave,
    handleResourceLimitSave,
  } = attachments;

  return (
    <>
      <RoleModal
        isOpen={roleModalTargetNode !== null}
        onClose={() => setRoleModalTargetNode(null)}
        targetNodeId={roleModalTargetNode?.id || null}
        targetNodeLabel={roleModalTargetNode?.label}
        initialRole={roleModalTargetNode?.initialItem}
        initialViewMode={roleModalTargetNode?.initialViewMode}
        onSave={handleRoleSave}
      />

      <ConfigMapModal
        isOpen={configMapModalTargetNode !== null}
        onClose={() => setConfigMapModalTargetNode(null)}
        targetNodeId={configMapModalTargetNode?.id || null}
        targetNodeLabel={configMapModalTargetNode?.label}
        initialConfigMap={configMapModalTargetNode?.initialItem}
        initialViewMode={configMapModalTargetNode?.initialViewMode}
        onSave={handleConfigMapSave}
      />

      <SecretModal
        isOpen={secretModalTargetNode !== null}
        onClose={() => setSecretModalTargetNode(null)}
        targetNodeId={secretModalTargetNode?.id || null}
        targetNodeLabel={secretModalTargetNode?.label}
        initialSecret={secretModalTargetNode?.initialItem}
        initialViewMode={secretModalTargetNode?.initialViewMode}
        onSave={handleSecretSave}
      />

      <HPAModal
        isOpen={hpaModalTargetNode !== null}
        onClose={() => setHpaModalTargetNode(null)}
        targetNodeId={hpaModalTargetNode?.id || null}
        targetNodeLabel={hpaModalTargetNode?.label}
        initialHpa={hpaModalTargetNode?.initialItem}
        initialViewMode={hpaModalTargetNode?.initialViewMode}
        onSave={handleHpaSave}
      />

      <VPAModal
        isOpen={vpaModalTargetNode !== null}
        onClose={() => setVpaModalTargetNode(null)}
        targetNodeId={vpaModalTargetNode?.id || null}
        targetNodeLabel={vpaModalTargetNode?.label}
        initialVpa={vpaModalTargetNode?.initialItem}
        initialViewMode={vpaModalTargetNode?.initialViewMode}
        onSave={handleVpaSave}
      />

      <ResourceLimitModal
        isOpen={resourceLimitModalTargetNode !== null}
        onClose={() => setResourceLimitModalTargetNode(null)}
        targetNodeId={resourceLimitModalTargetNode?.id || null}
        targetNodeLabel={resourceLimitModalTargetNode?.label}
        initialResourceLimit={resourceLimitModalTargetNode?.initialItem}
        initialViewMode={resourceLimitModalTargetNode?.initialViewMode}
        onSave={handleResourceLimitSave}
      />
    </>
  );
}
