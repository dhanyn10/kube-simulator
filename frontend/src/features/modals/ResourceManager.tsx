import { useState, useRef, useEffect } from 'react';
import { Box, Search } from 'lucide-react';
import { useFlowStore } from '@/store';
import { classNames } from '@/lib/utils';
import { Modal } from '@/features/ui/Modal';
import { DEFAULT_REGISTRY_IMAGES } from '@/constants/config';
import { getImageCharacteristics } from '@/constants/imageCharacteristics';
import type { K8sNodeData } from '@/types';
import { SetupImageItem } from './resourceManagerItem';

/** Props interface for the ResourceManager modal component. */
export interface ResourceManagerProps {
  /** Controls modal visibility state. */
  readonly isOpen: boolean;
  /** Callback fired when the modal is closed. */
  readonly onClose: () => void;
  /** Optional target image name to auto-focus and highlight. */
  readonly targetImage?: string | null;
}

/**
 * Registers the image and applies it to the active configuring node when one exists.
 */
export const applyImageToSelectedNode = (
  imageName: string,
  selectedNodeId: string | null | undefined,
  updateNodeData: (nodeId: string, newData: Partial<K8sNodeData>) => void,
  addCustomImage: (imageName: string) => void
): void => {
  addCustomImage(imageName);
  if (selectedNodeId) {
    updateNodeData(selectedNodeId, { image: imageName, status: 'ready' });
  }
};

/**
 * ResourceManager is the modal component for displaying all container runtime setup images
 * with their exact simulator engine variables and allowing direct image selection for workloads.
 *
 * @param props - Modal visibility and callback props.
 * @returns Renderable React modal element or null if closed.
 */
export const ResourceManager = ({ isOpen, onClose, targetImage }: ResourceManagerProps) => {
  const [search, setSearch] = useState('');
  const [copiedImage, setCopiedImage] = useState<string | null>(null);
  const targetItemRef = useRef<HTMLDivElement | null>(null);
  const targetButtonRef = useRef<HTMLButtonElement | null>(null);

  const colorMode = useFlowStore((state) => state.colorMode);
  const customImages = useFlowStore((state) => state.customImages);
  const addCustomImage = useFlowStore((state) => state.addCustomImage);
  const selectedNodeId = useFlowStore((state) => state.configuringNodeId);
  const updateNodeData = useFlowStore((state) => state.updateNodeData);
  const storeTargetImage = useFlowStore((state) => state.resourceManagerTargetImage);

  const activeTargetImage = targetImage ?? storeTargetImage;

  useEffect(() => {
    if (!isOpen) {
      setSearch('');
      setCopiedImage(null);
      return;
    }
    if (activeTargetImage) {
      setSearch('');
      const timer = setTimeout(() => {
        const targetItem = targetItemRef.current;
        if (typeof targetItem?.scrollIntoView === 'function') {
          targetItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        targetButtonRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen, activeTargetImage]);

  // Combine default registry setup images and custom images into a single setup list
  const allImages = [
    ...DEFAULT_REGISTRY_IMAGES,
    ...customImages
      .filter((img) => !DEFAULT_REGISTRY_IMAGES.some((def) => def.name === img))
      .map((img) => ({
        name: img,
        desc: 'Custom registered container image',
        characteristics: getImageCharacteristics(img),
      })),
  ];

  const filteredImages = allImages.filter(
    (img) =>
      img.name.toLowerCase().includes(search.toLowerCase()) ||
      img.desc.toLowerCase().includes(search.toLowerCase())
  );

  const handleSelectImage = (imageName: string) => {
    applyImageToSelectedNode(imageName, selectedNodeId, updateNodeData, addCustomImage);
    onClose();
  };

  const handleCopyImage = (imageName: string) => {
    void navigator.clipboard?.writeText(imageName);
    setCopiedImage(imageName);
    setTimeout(() => {
      setCopiedImage((prev) => (prev === imageName ? null : prev));
    }, 1500);
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Resource Manager"
      icon={Box}
      widthClass="w-[720px]"
      disableScroll={true}
      compactHeader={true}
      footer={
        <div className="flex justify-between items-center w-full px-1 text-[10px] text-slate-500 font-medium font-mono">
          <span>Container Runtime Simulation Setup</span>
          <span>{filteredImages.length} Images Available</span>
        </div>
      }
    >
      <div className="flex flex-col h-full space-y-3 p-1">
        {/* Header Search */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 relative">
            <Search
              size={13}
              className={classNames(
                "absolute left-3 top-1/2 -translate-y-1/2",
                colorMode === 'dark' ? "text-slate-500" : "text-slate-400"
              )}
            />
            <input
              type="text"
              placeholder="Filter runtime setup images (e.g., node, golang, java, postgres)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={classNames(
                "w-full pl-9 pr-3 py-1.5 text-xs outline-none rounded-xl border font-mono transition-all",
                colorMode === 'dark'
                  ? "bg-slate-900 border-slate-800 text-slate-200 placeholder:text-slate-600 focus:border-blue-500/50"
                  : "bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-blue-400"
              )}
            />
          </div>
        </div>

        {/* Setup Images Grid */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[50vh]">
          {filteredImages.map((item) => (
            <SetupImageItem
              key={item.name}
              item={item}
              isTarget={activeTargetImage === item.name}
              isTargetNodeSelected={Boolean(selectedNodeId)}
              copiedImage={copiedImage}
              colorMode={colorMode}
              itemRef={targetItemRef}
              applyButtonRef={targetButtonRef}
              onSelectImage={handleSelectImage}
              onCopyImage={handleCopyImage}
            />
          ))}

          {filteredImages.length === 0 && (
            <div className="text-center py-12 text-slate-500 text-xs">
              No runtime images matched "{search}"
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
