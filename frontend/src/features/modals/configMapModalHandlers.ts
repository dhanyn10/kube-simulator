/**
 * Action handlers for ConfigMapModal (list navigation, component
 * attach/remove, import and save). Kept free of JSX so the modal component
 * stays a thin composition layer. Implementations live in cohesive sibling
 * modules; this entrypoint preserves the public API.
 */

export {
  type EditFromListDeps,
  editConfigMapFromList,
  type AddNewFromListDeps,
  addNewConfigMapFromList,
  type DeleteFromListDeps,
  deleteConfigMapFromList,
  type SaveConfigMapDeps,
  saveConfigMapModal,
} from './configMapModalListHandlers';

export {
  type ComponentActionBaseDeps,
  removeComponentFromConfigMap,
  attachComponentToConfigMap,
  type UseExistingConfigMapDeps,
  selectExistingConfigMap,
} from './configMapModalComponentHandlers';
