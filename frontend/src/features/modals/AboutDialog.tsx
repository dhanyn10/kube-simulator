import React, { Fragment } from 'react';
import { Dialog, DialogPanel, Transition, TransitionChild } from '@headlessui/react';
import { X as CloseIcon, ExternalLink } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { UpdateInfo } from './aboutDialogHelpers';
import { useAboutDialog } from './useAboutDialog';

interface AboutDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const UpdateStatus: React.FC<{
  isChecking: boolean;
  updateInfo: UpdateInfo | null;
  appVersion: string;
  colorMode: string;
  onRetry?: () => void;
}> = ({ isChecking, updateInfo, appVersion, colorMode, onRetry }) => {
  const containerClass = classNames(
    "mb-8 p-3 rounded border text-[12px]",
    colorMode === 'dark' ? "bg-[#1e1f22] border-[#393b40]" : "bg-gray-50 border-gray-200"
  );
  const textClass = colorMode === 'dark' ? "text-gray-400" : "text-gray-500";

  if (isChecking) {
    return (
      <div className={containerClass}>
        <p className={textClass}>Checking for updates...</p>
      </div>
    );
  }

  if (!updateInfo) {
    return (
      <output className={classNames(containerClass, "block")} aria-live="polite">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <p className={classNames(
              "font-medium",
              colorMode === 'dark' ? "text-amber-400" : "text-amber-600"
            )}>
              Update check skipped
            </p>
            <p className={textClass}>GitHub may be rate-limiting requests. Try again later.</p>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 text-blue-400 hover:underline text-[12px] font-medium"
            >
              Retry
            </button>
          )}
        </div>
      </output>
    );
  }

  if (updateInfo.updateAvailable && updateInfo.latestVersion) {
    return (
      <div className={containerClass}>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <p className="text-blue-500 font-medium">New version available: v{updateInfo.latestVersion}</p>
            {updateInfo.isPrerelease && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-500 text-[10px] font-bold uppercase tracking-wider border border-amber-500/30">
                Pre-release
              </span>
            )}
          </div>
          <a
            href={updateInfo.releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-blue-400 hover:underline"
          >
            View on GitHub <ExternalLink size={12} />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className={containerClass}>
      <p className={textClass}>You are up to date (v{appVersion})</p>
    </div>
  );
};

const AboutDialog: React.FC<AboutDialogProps> = ({ isOpen, onClose }) => {
  const {
    colorMode,
    appName,
    appCopyright,
    displayVersion,
    systemInfo,
    updateInfo,
    isCheckingUpdate,
    copied,
    handleCopy,
    handleRetry,
  } = useAboutDialog({ isOpen });

  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-[500]" onClose={onClose}>
        <TransitionChild
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-transparent" />
        </TransitionChild>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            <TransitionChild
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-150"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <DialogPanel className={classNames(
                "w-full max-w-[640px] transform overflow-hidden rounded-md text-left align-middle shadow-2xl transition-all border relative outline-none focus:outline-none",
                colorMode === 'dark' ? "bg-[#2b2d30] border-[#1e1f22]" : "bg-white border-gray-200"
              )}>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close About"
                  className={classNames(
                    "absolute top-4 right-4 transition-colors focus:outline-none",
                    colorMode === 'dark' ? "text-gray-500 hover:text-gray-300" : "text-gray-400 hover:text-gray-600"
                  )}
                >
                  <CloseIcon size={20} />
                </button>
                <div className="flex p-8">
                  {/* Left Column: Big Logo */}
                  <div className="flex-shrink-0 mr-8">
                    <div className="w-32 h-32 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl shadow-lg flex items-center justify-center text-white text-7xl font-bold">
                      K
                    </div>
                  </div>

                  {/* Right Column: Details */}
                  <div className={classNames(
                    "flex-1 text-[13px] leading-relaxed font-sans",
                    colorMode === 'dark' ? "text-[#dfdedd]" : "text-[#000000]"
                  )}>
                    <div className="mb-4 flex items-baseline">
                      <span className={classNames(
                        "text-2xl font-semibold tracking-tight mr-2",
                        colorMode === 'dark' ? "text-[#dfdedd]" : "text-gray-900"
                      )}>
                        {appName}
                      </span>
                      <span className={classNames(
                        "text-lg",
                        colorMode === 'dark' ? "text-[#a9a9a9]" : "text-gray-600"
                      )}>
                        {displayVersion || ""}
                      </span>
                    </div>

                    <div className="space-y-1 mb-6">
                      <p>
                        <span className={classNames(colorMode === 'dark' ? "text-[#808080]" : "text-gray-500")}>Build #KS-</span>{displayVersion || "Unknown"}
                        <span className={classNames(colorMode === 'dark' ? "text-[#808080]" : "text-gray-500")}>, built on </span>{new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                      </p>
                      <p>
                        <span className={classNames(colorMode === 'dark' ? "text-[#808080]" : "text-gray-500")}>Runtime version: </span>{systemInfo?.goVersion} {systemInfo?.arch}
                      </p>
                      <p>
                        <span className={classNames(colorMode === 'dark' ? "text-[#808080]" : "text-gray-500")}>VM: </span>Go by Google
                      </p>
                      <p>
                        <span className={classNames(colorMode === 'dark' ? "text-[#808080]" : "text-gray-500")}>Operating system: </span>{systemInfo?.os}
                      </p>
                      <p>
                        <span className={classNames(colorMode === 'dark' ? "text-[#808080]" : "text-gray-500")}>Architecture: </span>{systemInfo?.arch}
                      </p>
                    </div>

                    <p className={classNames("mb-6", colorMode === 'dark' ? "text-[#808080]" : "text-gray-500")}>
                      {appCopyright}
                    </p>

                    {/* Update Info */}
                    <UpdateStatus
                      isChecking={isCheckingUpdate}
                      updateInfo={updateInfo}
                      appVersion={displayVersion}
                      colorMode={colorMode}
                      onRetry={handleRetry}
                    />

                    {/* Actions */}
                    <div className="flex items-center mt-4">
                      <button
                        type="button"
                        onClick={handleCopy}
                        className={classNames(
                          "px-4 py-1.5 rounded-sm border text-[13px] font-sans transition-colors outline-none focus:ring-2 focus:ring-[#3574f0]",
                          colorMode === 'dark'
                            ? "bg-[#4b4d51] hover:bg-[#5a5d61] text-[#dfdedd] border-[#5a5d61]"
                            : "bg-gray-100 hover:bg-gray-200 text-gray-900 border-gray-300"
                        )}
                      >
                        {copied ? 'Copied!' : 'Copy to Clipboard'}
                      </button>
                    </div>
                  </div>
                </div>
              </DialogPanel>
            </TransitionChild>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
};

export default AboutDialog;
