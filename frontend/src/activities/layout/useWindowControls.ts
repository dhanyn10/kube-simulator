import { getBackendGateway } from '@/gateway';

/**
 * Window chrome actions backed by the desktop gateway.
 *
 * @returns `handleMinimize`, `handleMaximize`, and `handleClose`, each forwarding
 * the action to the backend gateway.
 */
export function useWindowControls() {
  const handleMinimize = () => {
    void getBackendGateway().minimizeWindow();
  };

  const handleMaximize = () => {
    void getBackendGateway().maximizeWindow();
  };

  const handleClose = () => {
    void getBackendGateway().closeWindow();
  };

  return { handleMinimize, handleMaximize, handleClose };
}
