import { useFlowStore } from '@/store';
import { Settings, Type, Lock, Shield } from 'lucide-react';
import { getSecretNodeItems, getSecretNodeWritePatch } from '@/lib/secretNodeData';
import { sanitizeConfigKey } from '@/lib/configKey';
import { KeyValueConfig } from './KeyValueConfig';

interface DataResourceConfigProps {
  selectedNode: any;
  performUpdate: (updates: any) => void;
  toggleVisibility: (field: string) => void;
  toggleYaml: (field: string) => void;
}

/**
 * A unified component for configuring data-centric Kubernetes resources
 * like ConfigMaps and Secrets.
 *
 * @param props - Component properties including selected node and update handlers
 */
export const DataResourceConfig = ({
  selectedNode,
  performUpdate,
  toggleVisibility,
  toggleYaml
}: DataResourceConfigProps) => {
  const colorMode = useFlowStore((state) => state.colorMode);
  const data = selectedNode.data;
  const isSecret = selectedNode.type === 'Secret';
  const rawConfigData = isSecret ? getSecretNodeItems(data) : (data.configData || []);
  const configData = rawConfigData.map((item) => ({
    ...item,
    key: sanitizeConfigKey(item.key),
  }));
  const handleUpdate = (updates: any) => {
    if (!isSecret || !updates || !('configData' in updates)) {
      performUpdate(updates);
      return;
    }
    const { configData: nextEntries, ...rest } = updates;
    performUpdate({ ...rest, ...getSecretNodeWritePatch(nextEntries) });
  };

  // Resource-specific configuration
  const config = {
    title: isSecret ? "Secrets (Key-Value)" : "Data (Key-Value)",
    titleIcon: isSecret ? <Lock size={10} /> : <Settings size={10} />,
    valueIcon: isSecret ? <Shield size={10} /> : <Type size={10} />,
    accentColor: isSecret ? "rose" : "teal",
    emptyText: isSecret ? "No secret data yet" : "No configuration data yet",
    inputType: "text",
    valuePlaceholder: isSecret ? "Secret Value" : "Value"
  } as const;

  return (
    <KeyValueConfig
      title={config.title}
      titleIcon={config.titleIcon}
      valueIcon={config.valueIcon}
      configData={configData}
      performUpdate={handleUpdate}
      colorMode={colorMode}
      addButtonText="Add Item"
      emptyText={config.emptyText}
      accentColor={config.accentColor}
      inputType={config.inputType}
      valuePlaceholder={config.valuePlaceholder}
      isVisible={data.displaySettings?.data}
      onToggle={() => toggleVisibility('data')}
      isYamlEnabled={data.yamlSettings?.data}
      onYamlToggle={() => toggleYaml('data')}
    />
  );
};
