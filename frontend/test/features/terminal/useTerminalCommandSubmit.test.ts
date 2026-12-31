import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { executeKubectlCommand } from '@/features/terminal/commands/dispatchCommand';
import { executeTerminalCommandFromStore } from '@/features/terminal/commands/commandHistoryRecord';
import { useTerminalCommandSubmit } from '@/features/terminal/useTerminalCommandSubmit';
import { useFlowStore } from '@/store';
import type { CommandContext } from '@/features/terminal/commandContext';

describe('useTerminalCommandSubmit', () => {
  const setTerminalSelectedResourceId = vi.fn();
  const setTerminalActiveTab = vi.fn();
  const clearTerminalLogs = vi.fn();
  const setIsDropdownOpen = vi.fn();
  const setIsNavigatingHistory = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [
        { id: 'pod-1', type: 'Pod', data: { label: 'web-pod', status: 'ready' }, position: { x: 0, y: 0 } },
        { id: 'dep-1', type: 'Deployment', data: { label: 'web-dep', replicas: 2 }, position: { x: 0, y: 0 } },
        { id: 'role-1', type: 'Role', data: { label: 'web-role', roles: [{ name: 'reader' }] }, position: { x: 0, y: 0 } },
      ] as any,
      activityLogs: [],
      terminalCommandHistory: [],
      addActivityLog: vi.fn(),
      isAdminAuthenticated: false,
      isAwaitingAdminPassword: false,
      activeIdentity: 'system:admin',
    });
    delete (globalThis as any).go;
  });

  describe('executeKubectlCommand', () => {
    it('handles help command', () => {
      const addActivityLog = vi.fn();
      const ctx: CommandContext = {
        nodes: [],
        isSimulating: true,
        addActivityLog,
        getStoreState: () => useFlowStore.getState(),
        setStoreState: (p) => useFlowStore.setState(p),
        updateNodeData: vi.fn(),
      };

      executeKubectlCommand('help', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('Available educational Kubernetes commands:'));
    });

    it('handles history command', () => {
      const addActivityLog = vi.fn();
      const ctx: CommandContext = {
        nodes: [],
        isSimulating: true,
        addActivityLog,
        getStoreState: () => useFlowStore.getState(),
        setStoreState: (p) => useFlowStore.setState(p),
        updateNodeData: vi.fn(),
      };

      executeKubectlCommand('history', ctx, setTerminalSelectedResourceId, setTerminalActiveTab, [
        { id: '1', command: 'kubectl get pods', timestamp: '2026-03-30 10:00:00' },
      ]);
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('kubectl get pods'));
    });

    it('handles kubectl config command', () => {
      const addActivityLog = vi.fn();
      const ctx: CommandContext = {
        nodes: [],
        isSimulating: true,
        addActivityLog,
        getStoreState: () => useFlowStore.getState(),
        setStoreState: (p) => useFlowStore.setState(p),
        updateNodeData: vi.fn(),
      };

      executeKubectlCommand('kubectl config current-context', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalledWith('system:admin');
    });

    it('handles admin command', () => {
      const addActivityLog = vi.fn();
      const ctx: CommandContext = {
        nodes: [],
        isSimulating: true,
        addActivityLog,
        getStoreState: () => useFlowStore.getState(),
        setStoreState: (p) => useFlowStore.setState(p),
        updateNodeData: vi.fn(),
      };

      executeKubectlCommand('kubesim admin', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalledWith('[Admin Authentication] Please enter admin password:');
    });

    it('masks the echoed password when executing a command from a detached window', () => {
      const addActivityLog = vi.fn();
      useFlowStore.setState({
        addActivityLog,
        isAdminAuthenticated: false,
        isAwaitingAdminPassword: true,
      });

      executeTerminalCommandFromStore('admin123');

      expect(addActivityLog).toHaveBeenCalledWith('$ ********');
      expect(addActivityLog).not.toHaveBeenCalledWith('$ admin123');
      expect(addActivityLog).toHaveBeenCalledWith('[Secret Mode Unlocked!] Admin privileges authenticated.');
    });

    it('handles RBAC check failure for restricted user', () => {
      useFlowStore.setState({ activeIdentity: 'dev-user-restricted' });
      const addActivityLog = vi.fn();
      const ctx: CommandContext = {
        nodes: useFlowStore.getState().nodes,
        isSimulating: true,
        addActivityLog,
        getStoreState: () => useFlowStore.getState(),
        setStoreState: (p) => useFlowStore.setState(p),
        updateNodeData: vi.fn(),
      };

      executeKubectlCommand('kubectl delete pod web-pod', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalledWith(
        expect.stringContaining('Error from server (Forbidden): pods is forbidden: User "dev-user-restricted"')
      );
    });

    it('handles operational command handlers (e.g. rollout status, get roles, describe role, get configmaps)', () => {
      const addActivityLog = vi.fn();
      const ctx: CommandContext = {
        nodes: useFlowStore.getState().nodes,
        isSimulating: true,
        addActivityLog,
        getStoreState: () => useFlowStore.getState(),
        setStoreState: (p) => useFlowStore.setState(p),
        updateNodeData: vi.fn(),
      };

      // 1. Rollout status
      executeKubectlCommand('kubectl rollout status deployment/web-dep', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('successfully rolled out'));

      // 2. Get roles
      addActivityLog.mockClear();
      executeKubectlCommand('kubectl get roles', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalled();

      // 3. Describe role
      addActivityLog.mockClear();
      executeKubectlCommand('kubectl describe role web-role', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalled();
    });

    it('handles kubectl get, kubectl logs, and kubectl describe commands', () => {
      const addActivityLog = vi.fn();
      const ctx: CommandContext = {
        nodes: useFlowStore.getState().nodes,
        isSimulating: true,
        addActivityLog,
        getStoreState: () => useFlowStore.getState(),
        setStoreState: (p) => useFlowStore.setState(p),
        updateNodeData: vi.fn(),
      };

      // 1. Get pods
      executeKubectlCommand('kubectl get pods', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('web-pod'));

      // 2. Logs
      executeKubectlCommand('kubectl logs web-pod', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(setTerminalSelectedResourceId).toHaveBeenCalledWith('pod-1');
      expect(setTerminalActiveTab).toHaveBeenCalledWith('logs');

      // 3. Describe pod
      addActivityLog.mockClear();
      executeKubectlCommand('kubectl describe pod web-pod', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('Name:         web-pod'));
    });

    it('handles unknown command and adds error message', () => {
      const addActivityLog = vi.fn();
      const ctx: CommandContext = {
        nodes: [],
        isSimulating: true,
        addActivityLog,
        getStoreState: () => useFlowStore.getState(),
        setStoreState: (p) => useFlowStore.setState(p),
        updateNodeData: vi.fn(),
      };

      executeKubectlCommand('kubectl nonexistentcommand', ctx, setTerminalSelectedResourceId, setTerminalActiveTab);
      expect(addActivityLog).toHaveBeenCalledWith(
        expect.stringContaining('kubectl-mock: command not found: "kubectl nonexistentcommand"')
      );
    });
  });

  describe('executeTerminalCommandFromStore', () => {
    it('shares command history so the history command works for detached commands', () => {
      const addActivityLog = vi.fn();
      useFlowStore.setState({
        addActivityLog,
        activityLogs: [],
        isAwaitingAdminPassword: false,
        terminalCommandHistory: [],
      });

      executeTerminalCommandFromStore('kubectl get pods');
      expect(useFlowStore.getState().terminalCommandHistory).toEqual([
        expect.objectContaining({ command: 'kubectl get pods', status: 'success' }),
      ]);

      addActivityLog.mockClear();
      executeTerminalCommandFromStore('history');
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('kubectl get pods'));
      expect(useFlowStore.getState().terminalCommandHistory).toHaveLength(2);
    });

    it('does not record password attempts in the shared history', () => {
      useFlowStore.setState({
        isAdminAuthenticated: false,
        isAwaitingAdminPassword: true,
        terminalCommandHistory: [],
      });

      executeTerminalCommandFromStore('admin123');
      expect(useFlowStore.getState().terminalCommandHistory).toEqual([]);
    });

    it('records a failure outcome when the command output contains an error', () => {
      const addActivityLog = vi.fn((line: string) => useFlowStore.setState((state) => ({
        activityLogs: [...state.activityLogs, line],
      })));
      useFlowStore.setState({
        addActivityLog,
        activityLogs: [],
        activeIdentity: 'dev-user-restricted',
        isAwaitingAdminPassword: false,
        terminalCommandHistory: [],
      });

      executeTerminalCommandFromStore('kubectl delete pod web-pod');
      expect(useFlowStore.getState().terminalCommandHistory[0].status).toBe('failure');
    });

    it('skips empty input, handles clear, and forwards selection callbacks from the store', () => {
      const addActivityLog = vi.fn((line: string) => useFlowStore.setState((state) => ({
        activityLogs: [...state.activityLogs, line],
      })));
      const clearTerminalLogs = vi.fn();
      const setTerminalSelectedResourceId = vi.fn();
      const setTerminalActiveTab = vi.fn();
      useFlowStore.setState({
        addActivityLog,
        activityLogs: [],
        clearTerminalLogs,
        setTerminalSelectedResourceId,
        setTerminalActiveTab,
        isAwaitingAdminPassword: false,
        terminalCommandHistory: [],
        nodes: [
          { id: 'pod-1', type: 'Pod', data: { label: 'web-pod', status: 'ready' }, position: { x: 0, y: 0 } },
          { id: 'svc-1', type: 'Service', data: { label: 'web-svc' }, position: { x: 0, y: 0 } },
        ] as any,
      });

      executeTerminalCommandFromStore('   ');
      expect(addActivityLog).not.toHaveBeenCalled();

      executeTerminalCommandFromStore('clear');
      expect(clearTerminalLogs).toHaveBeenCalledTimes(1);

      executeTerminalCommandFromStore('kubectl logs web-pod');
      expect(setTerminalSelectedResourceId).toHaveBeenCalledWith('pod-1');
      expect(setTerminalActiveTab).toHaveBeenCalledWith('logs');
    });
  });

  describe('useTerminalCommandSubmit hook', () => {
    it('processCommandSubmit returns early on empty command', () => {
      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('   ', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(setIsDropdownOpen).toHaveBeenCalledWith(false);
      expect(setIsNavigatingHistory).toHaveBeenCalledWith(false);
      expect(clearTerminalLogs).not.toHaveBeenCalled();
    });

    it('processCommandSubmit executes kubectl command via processCommandSubmit and logs output', () => {
      const addActivityLog = vi.fn();
      useFlowStore.setState({ addActivityLog });

      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('kubectl get pods', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(addActivityLog).toHaveBeenCalledWith('$ kubectl get pods');
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('web-pod'));
    });

    it('masks admin password entry in the detached terminal and forwards the raw command', () => {
      const addActivityLog = vi.fn();
      const executeCommand = vi.fn();
      useFlowStore.setState({ addActivityLog, isAdminAuthenticated: false, isAwaitingAdminPassword: false });
      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(
          nodes,
          true,
          clearTerminalLogs,
          setTerminalSelectedResourceId,
          setTerminalActiveTab,
          executeCommand
        )
      );

      act(() => {
        result.current.processCommandSubmit('kubesim admin', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(executeCommand).toHaveBeenCalledWith('kubesim admin');
      expect(useFlowStore.getState().isAwaitingAdminPassword).toBe(true);

      act(() => {
        result.current.processCommandSubmit('admin123', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(executeCommand).toHaveBeenLastCalledWith('admin123');
      expect(addActivityLog).not.toHaveBeenCalledWith('$ admin123');
      expect(result.current.commandHistory).not.toContain('admin123');
      expect(result.current.commandHistoryEntries.every((entry) => entry.command !== 'admin123')).toBe(true);
    });

    it('leaves history recording to the main window when forwarding from a detached terminal', () => {
      const addActivityLog = vi.fn();
      const executeCommand = vi.fn();
      useFlowStore.setState({
        addActivityLog,
        isAwaitingAdminPassword: false,
        terminalCommandHistory: [],
      });
      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(
          nodes,
          true,
          clearTerminalLogs,
          setTerminalSelectedResourceId,
          setTerminalActiveTab,
          executeCommand
        )
      );

      act(() => {
        result.current.processCommandSubmit('kubectl get pods', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(executeCommand).toHaveBeenCalledWith('kubectl get pods');
      expect(useFlowStore.getState().terminalCommandHistory).toEqual([]);
    });

    it('processCommandSubmit handles "clear" command and resets state', () => {
      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('clear', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(clearTerminalLogs).toHaveBeenCalled();
      expect(result.current.commandHistory).toEqual(['clear']);
      expect(result.current.commandHistoryEntries).toHaveLength(1);
    });

    it('processCommandSubmit invokes Wails App.WriteLog when available (resolving and rejecting)', async () => {
      const writeLogMock = vi.fn().mockResolvedValue(undefined);
      (globalThis as any).go = {
        main: {
          App: {
            WriteLog: writeLogMock,
          },
        },
      };

      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('kubectl get pods', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(writeLogMock).toHaveBeenCalledWith('kubeconsole', 'info', expect.stringContaining('$ kubectl get pods'));

      // Test WriteLog rejection handling
      writeLogMock.mockRejectedValue(new Error('WriteLog error'));
      act(() => {
        result.current.processCommandSubmit('kubectl get services', setIsDropdownOpen, setIsNavigatingHistory);
      });
      expect(writeLogMock).toHaveBeenCalledWith('kubeconsole', 'info', expect.stringContaining('$ kubectl get services'));
    });

    it('writes command failure status to JSONL with error level', () => {
      const writeLogMock = vi.fn().mockResolvedValue(undefined);
      (globalThis as any).go = {
        main: {
          App: {
            WriteLog: writeLogMock,
          },
        },
      };
      const addActivityLog = vi.fn((line: string) => useFlowStore.setState((state) => ({
        activityLogs: [...state.activityLogs, line],
      })));
      useFlowStore.setState({ activeIdentity: 'dev-user-restricted', addActivityLog });
      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('kubectl delete pod web-pod', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(useFlowStore.getState().terminalCommandHistory[0].status).toBe('failure');
      expect(writeLogMock).toHaveBeenCalledWith(
        'kubeconsole',
        'error',
        expect.stringContaining('[FAILURE] $ kubectl delete pod web-pod')
      );
    });

    it('processCommandSubmit dedupes consecutive identical commands in history', () => {
      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('kubectl get pods', setIsDropdownOpen, setIsNavigatingHistory);
      });

      act(() => {
        result.current.processCommandSubmit('kubectl get pods', setIsDropdownOpen, setIsNavigatingHistory);
      });

      expect(result.current.commandHistory).toEqual(['kubectl get pods']);
      expect(result.current.commandHistoryEntries).toHaveLength(2);
    });

    it('allows updating input and history index via state setters', () => {
      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.setCommandInput('hello');
        result.current.setHistoryIndex(0);
      });

      expect(result.current.commandInput).toBe('hello');
      expect(result.current.historyIndex).toBe(0);
    });

    it('masks password in terminal output and backend log and excludes it from command history when isAwaitingAdminPassword is true', async () => {
      const writeLogMock = vi.fn().mockResolvedValue(undefined);
      (globalThis as any).go = {
        main: {
          App: {
            WriteLog: writeLogMock,
          },
        },
      };

      const addActivityLog = vi.fn();
      useFlowStore.setState({
        addActivityLog,
        isAwaitingAdminPassword: true,
        isAdminAuthenticated: false,
      });

      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('admin123', setIsDropdownOpen, setIsNavigatingHistory);
      });

      // Terminal activity log MUST display masked asterisks, NEVER the raw password
      expect(addActivityLog).toHaveBeenCalledWith('$ ********');
      expect(addActivityLog).not.toHaveBeenCalledWith('$ admin123');
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('[Secret Mode Unlocked!]'));

      // Backend disk logger MUST receive masked asterisks
      expect(writeLogMock).toHaveBeenCalledWith('kubeconsole', 'info', expect.stringContaining('$ ********'));
      expect(writeLogMock).not.toHaveBeenCalledWith('kubeconsole', 'info', expect.stringContaining('admin123'));

      // Command history MUST NOT contain the password
      expect(result.current.commandHistory).not.toContain('admin123');
      expect(result.current.commandHistoryEntries).toHaveLength(0);

      // Admin mode should be successfully unlocked
      expect(useFlowStore.getState().isAdminAuthenticated).toBe(true);
      expect(useFlowStore.getState().isAwaitingAdminPassword).toBe(false);
    });

    it('masks invalid password in terminal output when isAwaitingAdminPassword is true', () => {
      const addActivityLog = vi.fn();
      useFlowStore.setState({
        addActivityLog,
        isAwaitingAdminPassword: true,
        isAdminAuthenticated: false,
      });

      const nodes = useFlowStore.getState().nodes;
      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('wrongpass', setIsDropdownOpen, setIsNavigatingHistory);
      });

      // Masked output (9 asterisks for 'wrongpass')
      expect(addActivityLog).toHaveBeenCalledWith('$ *********');
      expect(addActivityLog).not.toHaveBeenCalledWith('$ wrongpass');
      expect(addActivityLog).toHaveBeenCalledWith(expect.stringContaining('[Access Denied] Incorrect password.'));

      expect(useFlowStore.getState().isAdminAuthenticated).toBe(false);
      expect(useFlowStore.getState().isAwaitingAdminPassword).toBe(false);
      expect(result.current.commandHistory).toEqual([]);
    });

    it('invokes deleteNodes and updateNodeData callbacks via kubectl delete and kubectl scale', () => {
      const deleteNodesSpy = vi.fn();
      const updateNodeDataSpy = vi.fn();
      const nodes = [
        { id: 'pod-1', type: 'Pod', position: { x: 0, y: 0 }, data: { label: 'web-pod' } },
        { id: 'dep-1', type: 'Deployment', position: { x: 0, y: 0 }, data: { label: 'api-dep', replicas: 1 } },
      ] as any;
      useFlowStore.setState({
        nodes,
        deleteNodes: deleteNodesSpy,
        updateNodeData: updateNodeDataSpy,
      });

      const { result } = renderHook(() =>
        useTerminalCommandSubmit(nodes, true, clearTerminalLogs, setTerminalSelectedResourceId, setTerminalActiveTab)
      );

      act(() => {
        result.current.processCommandSubmit('kubectl scale deployment/api-dep --replicas=3', setIsDropdownOpen, setIsNavigatingHistory);
      });
      expect(updateNodeDataSpy).toHaveBeenCalledWith('dep-1', expect.objectContaining({ replicas: 3 }));

      act(() => {
        result.current.processCommandSubmit('kubectl delete pod web-pod', setIsDropdownOpen, setIsNavigatingHistory);
      });
      expect(deleteNodesSpy).toHaveBeenCalledWith([expect.objectContaining({ id: 'pod-1' })]);
    });
  });
});
