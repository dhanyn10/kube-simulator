import { useState } from 'react';
import { sanitizeConfigKey } from '@/lib/configKey';
import type { KeyValueItem } from '@/types/formTypes';

/**
 * Hook that tracks an editable list of key/value rows for key-value modals
 * (for example ConfigMaps and Secrets).
 *
 * @param prefix - String prefix used to build stable, unique row ids.
 * @param initialDefaults - Initial key/value pairs used to seed the rows.
 * @returns An object with the current `dataItems`, a setter, and handlers to add,
 * remove, or update rows plus `getValidData`, which returns only rows with a non-blank key.
 * @remarks Row ids are derived from the prefix plus an index or random suffix so
 * React keys stay unique across add/remove operations.
 */
export function useKeyValueModalState(prefix: string, initialDefaults: Array<{ key: string; value: string }>) {
  const [dataItems, setDataItems] = useState<KeyValueItem[]>(() =>
    initialDefaults.map((item, idx) => ({
      id: `${prefix}-kv-${idx + 1}`,
      key: item.key,
      value: item.value,
    }))
  );

  const handleAddField = () => {
    setDataItems((prev) => [
      ...prev,
      { id: `${prefix}-kv-${crypto.randomUUID().split('-')[0]}`, key: '', value: '' },
    ]);
  };

  const handleRemoveField = (id: string) => {
    setDataItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateField = (id: string, field: 'key' | 'value', value: string) => {
    const normalizedValue = field === 'key' ? sanitizeConfigKey(value) : value;
    setDataItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: normalizedValue } : item))
    );
  };

  const getValidData = () => {
    return dataItems
      .map(({ key, value }) => ({ key: sanitizeConfigKey(key), value }))
      .filter((item) => item.key !== '');
  };

  return {
    dataItems,
    setDataItems,
    handleAddField,
    handleRemoveField,
    handleUpdateField,
    getValidData,
  };
}
