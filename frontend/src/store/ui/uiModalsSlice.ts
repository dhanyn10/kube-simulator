/** Modal, saved-resource, and canvas-helper UI state for the flow store. */

import type { StateCreator } from 'zustand';
import type { FlowState } from '@/store/types';
import type { UiSlice } from './uiSliceTypes';
import type { K8sNodeData } from '@/types';
import {
  clearResourceLimitPatch,
  getResourceLimitPatch,
  normalizeResourceLimitItem,
} from '@/domain/k8s/resourceLimitItems';
import { saveSettingIfAvailable } from './uiSliceShared';

type ModalPick = Pick<UiSlice,
  'minimapPosition'|'setMinimapPosition'|
  'roleModalTargetNode'|'setRoleModalTargetNode'|
  'configMapModalTargetNode'|'setConfigMapModalTargetNode'|
  'secretModalTargetNode'|'setSecretModalTargetNode'|
  'hpaModalTargetNode'|'setHpaModalTargetNode'|
  'vpaModalTargetNode'|'setVpaModalTargetNode'|
  'resourceLimitModalTargetNode'|'setResourceLimitModalTargetNode'|
  'activeOverviewModal'|'setActiveOverviewModal'|
  'savedConfigMaps'|'setSavedConfigMaps'|'addOrUpdateSavedConfigMap'|'deleteSavedConfigMap'|
  'savedSecrets'|'setSavedSecrets'|'addOrUpdateSavedSecret'|'deleteSavedSecret'|
  'savedRoles'|'setSavedRoles'|'addOrUpdateSavedRole'|'deleteSavedRole'|
  'savedHpas'|'setSavedHpas'|'addOrUpdateSavedHpa'|'deleteSavedHpa'|
  'savedVpas'|'setSavedVpas'|'addOrUpdateSavedVpa'|'deleteSavedVpa'|
  'savedResourceLimits'|'setSavedResourceLimits'|'addOrUpdateSavedResourceLimit'|'deleteSavedResourceLimit'|
  'isInternetProfileModalOpen'|'setInternetProfileModalOpen'|
  'isInternetProfileModalDetached'|'setInternetProfileModalDetached'|
  'internetProfileTargetId'|'setInternetProfileTargetId'|
  'isTerminalCommandTreeModalOpen'|'setTerminalCommandTreeModalOpen'|
  'isResourceManagerOpen'|'resourceManagerTargetImage'|'setResourceManagerOpen'|
  'alignmentGuideLines'|'setAlignmentGuideLines'
>;

/** Creates modal target, saved-resource, and canvas helper state for the flow store. */
export const createUiModalsSlice: StateCreator<FlowState, [], [], ModalPick> = (set) => ({
  minimapPosition: 'bottom-right',
  setMinimapPosition: (position) => { set({ minimapPosition: position }); saveSettingIfAvailable('minimap_position', position); },
  roleModalTargetNode: null, setRoleModalTargetNode: (target) => set({ roleModalTargetNode: target }),
  configMapModalTargetNode: null, setConfigMapModalTargetNode: (target) => set({ configMapModalTargetNode: target }),
  secretModalTargetNode: null, setSecretModalTargetNode: (target) => set({ secretModalTargetNode: target }),
  hpaModalTargetNode: null, setHpaModalTargetNode: (target) => set({ hpaModalTargetNode: target }),
  vpaModalTargetNode: null, setVpaModalTargetNode: (target) => set({ vpaModalTargetNode: target }),
  resourceLimitModalTargetNode: null, setResourceLimitModalTargetNode: (target) => set({ resourceLimitModalTargetNode: target }),
  activeOverviewModal: null, setActiveOverviewModal: (type) => set({ activeOverviewModal: type }),
  savedConfigMaps: [], setSavedConfigMaps: (configMaps) => set({ savedConfigMaps: configMaps }),
  addOrUpdateSavedConfigMap: (cm) => set((state) => {
    const existing = state.savedConfigMaps || [];
    const idx = existing.findIndex((c) => c.id === cm.id || c.name === cm.name);
    return { savedConfigMaps: idx >= 0 ? existing.map((c, i) => (i === idx ? cm : c)) : [...existing, cm] };
  }),
  deleteSavedConfigMap: (cmId) => set((state) => ({ savedConfigMaps: (state.savedConfigMaps || []).filter((c) => c.id !== cmId && c.name !== cmId) })),
  savedSecrets: [], setSavedSecrets: (secrets) => set({ savedSecrets: secrets }),
  addOrUpdateSavedSecret: (sec) => set((state) => {
    const existing = state.savedSecrets || [];
    const idx = existing.findIndex((s) => s.id === sec.id || s.name === sec.name);
    return { savedSecrets: idx >= 0 ? existing.map((s, i) => (i === idx ? sec : s)) : [...existing, sec] };
  }),
  deleteSavedSecret: (secId) => set((state) => ({ savedSecrets: (state.savedSecrets || []).filter((s) => s.id !== secId && s.name !== secId) })),
  savedRoles: [], setSavedRoles: (roles) => set({ savedRoles: roles }),
  addOrUpdateSavedRole: (role) => set((state) => {
    const updated = { ...role, updatedAt: Date.now() };
    const existing = state.savedRoles || [];
    const idx = existing.findIndex((r) => r.id === role.id || r.name === role.name);
    const targetId = idx >= 0 ? existing[idx].id : updated.id;
    const normalized = { ...updated, id: targetId };
    const savedRoles = idx >= 0
      ? existing.map((r, i) => (i === idx ? normalized : r))
      : [...existing, normalized];
    return {
      savedRoles,
      nodes: state.nodes.map((node) => {
        const data = node.data as K8sNodeData;
        const roles = data?.roles;
        if (!Array.isArray(roles) || !roles.some((r) => r?.id === targetId)) return node;
        return {
          ...node,
          data: {
            ...data,
            roles: roles.map((r) => (r?.id === targetId ? normalized : r)),
          },
        };
      }),
    };
  }),
  deleteSavedRole: (roleId) => set((state) => ({
    savedRoles: (state.savedRoles || []).filter((r) => r.id !== roleId && r.name !== roleId),
    nodes: state.nodes.map((node) => {
      const data = node.data as K8sNodeData;
      const roles = data?.roles;
      if (!Array.isArray(roles) || !roles.some((r) => r?.id === roleId)) return node;
      return { ...node, data: { ...data, roles: roles.filter((r) => r?.id !== roleId) } };
    }),
  })),
  savedHpas: [], setSavedHpas: (hpas) => set({ savedHpas: hpas }),
  addOrUpdateSavedHpa: (hpa) => set((state) => {
    const updated = { ...hpa, updatedAt: Date.now() };
    const existing = state.savedHpas || [];
    const idx = existing.findIndex((h) => h.id === hpa.id || h.name === hpa.name);
    const targetId = idx >= 0 ? existing[idx].id : updated.id;
    const normalized = { ...updated, id: targetId };
    const savedHpas = idx >= 0
      ? existing.map((h, i) => (i === idx ? normalized : h))
      : [...existing, normalized];
    return {
      savedHpas,
      nodes: state.nodes.map((node) => {
        const data = node.data as K8sNodeData;
        const hpas = data?.hpas;
        if (!Array.isArray(hpas) || !hpas.some((h) => h?.id === targetId)) return node;
        return {
          ...node,
          data: {
            ...data,
            hpas: hpas.map((h) => (h?.id === targetId ? normalized : h)),
          },
        };
      }),
    };
  }),
  deleteSavedHpa: (hpaId) => set((state) => ({
    savedHpas: (state.savedHpas || []).filter((h) => h.id !== hpaId && h.name !== hpaId),
    nodes: state.nodes.map((node) => {
      const data = node.data as K8sNodeData;
      const hpas = data?.hpas;
      if (!Array.isArray(hpas) || !hpas.some((h) => h?.id === hpaId)) return node;
      return { ...node, data: { ...data, hpas: hpas.filter((h) => h?.id !== hpaId) } };
    }),
  })),
  savedVpas: [], setSavedVpas: (vpas) => set({ savedVpas: vpas }),
  addOrUpdateSavedVpa: (vpa) => set((state) => {
    const updated = { ...vpa, updatedAt: Date.now() };
    const existing = state.savedVpas || [];
    const idx = existing.findIndex((v) => v.id === vpa.id || v.name === vpa.name);
    const targetId = idx >= 0 ? existing[idx].id : updated.id;
    const normalized = { ...updated, id: targetId };
    const savedVpas = idx >= 0
      ? existing.map((v, i) => (i === idx ? normalized : v))
      : [...existing, normalized];
    return {
      savedVpas,
      nodes: state.nodes.map((node) => {
        const data = node.data as K8sNodeData;
        const vpas = data?.vpas;
        if (!Array.isArray(vpas) || !vpas.some((v) => v?.id === targetId)) return node;
        return {
          ...node,
          data: {
            ...data,
            vpas: vpas.map((v) => (v?.id === targetId ? normalized : v)),
          },
        };
      }),
    };
  }),
  deleteSavedVpa: (vpaId) => set((state) => ({
    savedVpas: (state.savedVpas || []).filter((v) => v.id !== vpaId && v.name !== vpaId),
    nodes: state.nodes.map((node) => {
      const data = node.data as K8sNodeData;
      const vpas = data?.vpas;
      if (!Array.isArray(vpas) || !vpas.some((v) => v?.id === vpaId)) return node;
      return { ...node, data: { ...data, vpas: vpas.filter((v) => v?.id !== vpaId) } };
    }),
  })),
  savedResourceLimits: [], setSavedResourceLimits: (limits) => set({
    savedResourceLimits: limits.map(normalizeResourceLimitItem),
  }),
  addOrUpdateSavedResourceLimit: (limit) => set((state) => {
    const updated = normalizeResourceLimitItem({ ...limit, updatedAt: Date.now() });
    const existing = state.savedResourceLimits || [];
    const idx = existing.findIndex((r) => r.id === updated.id || r.name === updated.name);
    const savedResourceLimits = idx >= 0
      ? existing.map((r, i) => (i === idx ? { ...updated, id: r.id } : r))
      : [...existing, updated];
    const targetId = idx >= 0 ? existing[idx].id : updated.id;
    return {
      savedResourceLimits,
      nodes: state.nodes.map((node) => {
        const data = node.data as K8sNodeData;
        const isReferenced = data?.resourceLimitItemId === targetId ||
          (Array.isArray(data?.resourceLimits) && data.resourceLimits.some((r) => r?.id === targetId));
        if (!isReferenced) return node;
        return { ...node, data: { ...data, ...getResourceLimitPatch(data, { ...updated, id: targetId }) } };
      }),
    };
  }),
  deleteSavedResourceLimit: (limitId) => set((state) => ({
    savedResourceLimits: (state.savedResourceLimits || []).filter((r) => r.id !== limitId && r.name !== limitId),
    nodes: state.nodes.map((node) => {
      const data = node.data as K8sNodeData;
      const patch = clearResourceLimitPatch(data, limitId);
      return Object.keys(patch).length > 0 ? { ...node, data: { ...data, ...patch } } : node;
    }),
  })),
  isInternetProfileModalOpen: false, setInternetProfileModalOpen: (open) => set({ isInternetProfileModalOpen: open }),
  isInternetProfileModalDetached: false, setInternetProfileModalDetached: (detached) => set({ isInternetProfileModalDetached: detached }),
  internetProfileTargetId: null, setInternetProfileTargetId: (id) => set({ internetProfileTargetId: id }),
  isTerminalCommandTreeModalOpen: false, setTerminalCommandTreeModalOpen: (open) => set({ isTerminalCommandTreeModalOpen: open }),
  isResourceManagerOpen: false, resourceManagerTargetImage: null,
  setResourceManagerOpen: (open, targetImage = null) => set({ isResourceManagerOpen: open, resourceManagerTargetImage: open ? targetImage : null }),
  alignmentGuideLines: null, setAlignmentGuideLines: (lines) => set({ alignmentGuideLines: lines }),
});
