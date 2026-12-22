import { logger } from '@/features/logging/logger';
import React from 'react';
import {
  FileCode2,
  Sparkles,
} from 'lucide-react';
import { classNames, beautifyYaml } from '@/lib/utils';
import { parseYamlSearchLines, getNextMatchIndex } from './yamlSearchHelpers';
import { buildYamlRunbook, getStepsByStage } from './yamlRunbookBuilder';
import type { YamlStage } from './yamlRunbookModel';
import { Modal } from '@/features/ui/Modal';
import { YamlRunbook } from './YamlRunbook';
import { YamlModalStepper } from './YamlModalStepper';
import { YamlManifestSidebar } from './YamlManifestSidebar';
import { YamlModalFooter } from './YamlModalFooter';
import { YamlManifestViewer } from './YamlManifestViewer';

interface YamlModalProps {
  content: string;
  colorMode: 'dark' | 'light';
  onClose: () => void;
}

/**
 * Read-only YAML viewer modal (with copy + search + 3-stage deployment workflow).
 * Matches unified modal styling across Kube Simulator.
 */
export function YamlModal({ content, colorMode, onClose }: Readonly<YamlModalProps>) {
  const [copied, setCopied] = React.useState(false);
  const [copiedCommandId, setCopiedCommandId] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeMatchIndex, setActiveMatchIndex] = React.useState(0);
  const [stage, setStage] = React.useState<YamlStage>('prerequisites');
  const viewerRef = React.useRef<HTMLDivElement>(null);

  const formattedContent = React.useMemo(() => beautifyYaml(content), [content]);
  const runbook = React.useMemo(() => buildYamlRunbook(formattedContent), [formattedContent]);
  const activeStage = runbook.length > 0 ? stage : 'manifest';
  const prereqSteps = React.useMemo(() => getStepsByStage(runbook, 'prerequisites'), [runbook]);
  const deploySteps = React.useMemo(() => getStepsByStage(runbook, 'deploy'), [runbook]);
  const cleanupSteps = React.useMemo(() => getStepsByStage(runbook, 'cleanup'), [runbook]);
  const browserWarnings = React.useMemo(
    () => runbook.find((step) => step.id === 'browser-test-warnings')?.notes || [],
    [runbook]
  );

  const searchResult = React.useMemo(
    () => parseYamlSearchLines(formattedContent, searchQuery),
    [formattedContent, searchQuery]
  );

  const isDark = colorMode === 'dark';
  const totalMatches = searchResult.totalMatches;

  React.useEffect(() => {
    setActiveMatchIndex(0);
  }, [searchQuery]);

  React.useEffect(() => {
    if (totalMatches === 0) return;
    const activeEl = viewerRef.current?.querySelector(`[data-match-index="${activeMatchIndex}"]`);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeMatchIndex, totalMatches]);

  const handleCopy = () => {
    navigator.clipboard.writeText(formattedContent).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch((err) => {
      logger.error('Failed to copy text: ', err);
    });
  };

  const handleDownloadYaml = () => {
    try {
      const blob = new Blob([formattedContent], { type: 'text/yaml;charset=utf-8' });
      if (typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'infra.yaml';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      logger.error('Failed to download YAML file: ', err);
    }
  };

  const handleCopyPrereq = (id: string, command: string) => {
    navigator.clipboard.writeText(command).then(() => {
      setCopiedCommandId(id);
      setTimeout(() => setCopiedCommandId((prev) => (prev === id ? null : prev)), 2000);
    }).catch((err) => {
      logger.error('Failed to copy deployment command: ', err);
    });
  };

  const handleNextMatch = () => {
    setActiveMatchIndex((prev) => getNextMatchIndex(prev, totalMatches, 1));
  };

  const handlePrevMatch = () => {
    setActiveMatchIndex((prev) => getNextMatchIndex(prev, totalMatches, -1));
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setActiveMatchIndex(0);
  };

  const headerExtra = (
    <span
      data-testid="auto-beautified-badge"
      className={classNames(
        'px-2 py-0.5 text-[10px] font-semibold rounded-full border flex items-center gap-1 shrink-0',
        isDark
          ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/50'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
      )}
    >
      <Sparkles size={11} />
      Auto-Beautified
    </span>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Kubernetes Manifest Output"
      subtitle="Preview, customize add-ons, and deploy to your local cluster"
      icon={FileCode2}
      iconColorClass="text-emerald-500"
      headerExtra={headerExtra}
      closeLabel="Close YAML"
      widthClass="w-full max-w-3xl"
      maxHeightClass="h-[80vh]"
      disableScroll
      disablePadding
      footer={
        <YamlModalFooter
          stage={activeStage}
          hasRunbook={runbook.length > 0}
          isDark={isDark}
          onClose={onClose}
          onSelectStage={setStage}
        />
      }
    >
      {runbook.length > 0 && (
        <YamlModalStepper stage={activeStage} onSelectStage={setStage} isDark={isDark} />
      )}

      {activeStage === 'prerequisites' && runbook.length > 0 && (
        <YamlRunbook
          steps={prereqSteps}
          colorMode={colorMode}
          copiedCommandId={copiedCommandId}
          onCopyCommand={handleCopyPrereq}
          title="1. Cluster Prerequisites"
          description="Follow these steps in your terminal before applying the manifest. If you use Docker Desktop, make sure 'Enable Kubernetes' is checked in Settings."
        />
      )}

      {(activeStage === 'deploy' || activeStage === 'localhost') && runbook.length > 0 && (
        <YamlRunbook
          steps={deploySteps}
          colorMode={colorMode}
          copiedCommandId={copiedCommandId}
          onCopyCommand={handleCopyPrereq}
          title="3. Deploy & Test"
          description="Apply your infra.yaml manifest, verify that pods and services are running, and test the application at localhost."
        />
      )}

      {activeStage === 'cleanup' && runbook.length > 0 && (
        <YamlRunbook
          steps={cleanupSteps}
          colorMode={colorMode}
          copiedCommandId={copiedCommandId}
          onCopyCommand={handleCopyPrereq}
          title="4. Cleanup & Teardown"
          description="Delete deployed application resources, stop active port-forwards, and revert cluster add-ons when you are done."
        />
      )}

      {activeStage === 'manifest' && (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
          {/* Main YAML Viewer */}
          <YamlManifestViewer
            formattedContent={formattedContent}
            searchQuery={searchQuery}
            searchResult={searchResult}
            activeMatchIndex={activeMatchIndex}
            isDark={isDark}
            copied={copied}
            onCopy={handleCopy}
            viewerRef={viewerRef}
          />

          {/* Right Sidebar */}
          <YamlManifestSidebar
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            totalMatches={totalMatches}
            activeMatchIndex={activeMatchIndex}
            onNextMatch={handleNextMatch}
            onPrevMatch={handlePrevMatch}
            onClearSearch={handleClearSearch}
            colorMode={colorMode}
            browserWarnings={browserWarnings}
            copiedCommandId={copiedCommandId}
            onCopyCommand={handleCopyPrereq}
            onDownloadYaml={handleDownloadYaml}
            onGoToLocalhost={() => setStage('deploy')}
          />
        </div>
      )}
    </Modal>
  );
}
