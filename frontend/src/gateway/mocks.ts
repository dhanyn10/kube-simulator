/** Browser fallback mocks for the Wails desktop runtime and Go backend. */

import { APP_VERSION } from '@/constants/config';

/** Detects whether the app is running inside a Wails desktop webview. */
export const isWailsDesktop = (): boolean => {
    if (typeof globalThis === 'undefined') return false;
    const g = globalThis as any;
    const win = g.window ?? g;
    return Boolean(
        g.chrome?.webview?.postMessage ||
        win.chrome?.webview?.postMessage ||
        g.webkit?.messageHandlers?.external?.postMessage ||
        win.webkit?.messageHandlers?.external?.postMessage ||
        g.wails?.invoke ||
        win.wails?.invoke ||
        (typeof location !== 'undefined' && location.origin.includes('wails.localhost'))
    );
};

/** Installs browser fallback implementations of the Wails runtime and Go backend. */
export const initWailsMocks = () => {
    if (typeof globalThis === 'undefined' || isWailsDesktop() || (globalThis as any).go) return;

    const safeLog = (globalThis as any)._originalConsoleLog || console.log;
    const safeWarn = (globalThis as any)._originalConsoleWarn || console.warn;
    const safeError = (globalThis as any)._originalConsoleError || console.error;

    safeLog('[Mocks] Real Wails backend not detected. Initializing browser mocks...');

    (globalThis as any).runtime = {
        EventsOnMultiple: (eventName: string, _callback: any, _maxCallbacks: number) => {
            safeLog(`[Mocks] EventsOnMultiple called for: ${eventName}`);
            return () => {};
        },
        EventsOn: (eventName: string, _callback: any) => {
            safeLog(`[Mocks] EventsOn called for: ${eventName}`);
            return () => {};
        },
        EventsOff: () => {},
        EventsEmit: () => {},
        LogPrint: (msg: string) => safeLog(msg),
        LogTrace: (msg: string) => safeLog(msg),
        LogDebug: (msg: string) => safeLog(msg),
        LogInfo: (msg: string) => safeLog(msg),
        LogWarning: (msg: string) => safeWarn(msg),
        LogError: (msg: string) => safeError(msg),
        LogFatal: (msg: string) => {
            safeError(`[FATAL] ${msg}`);
            // Explicitly handle fatal if needed, but safeError interceptor will catch it
        }
    };

    (globalThis as any).go = {
        main: {
            App: {
                GetProjects: () => Promise.resolve(JSON.parse(localStorage.getItem('mock_projects') || '[]')),
                SaveProject: (name: string, content: string) => {
                    const projects = JSON.parse(localStorage.getItem('mock_projects') || '[]');
                    const id = Date.now();
                    projects.push({ id, name, content, updatedAt: Date.now() / 1000 });
                    localStorage.setItem('mock_projects', JSON.stringify(projects));
                    return Promise.resolve(id);
                },
                LoadProject: (id: number) => {
                    const projects = JSON.parse(localStorage.getItem('mock_projects') || '[]');
                    return Promise.resolve(projects.find((p: any) => p.id === id));
                },
                DeleteProject: (id: number) => {
                    const projects = JSON.parse(localStorage.getItem('mock_projects') || '[]');
                    localStorage.setItem('mock_projects', JSON.stringify(projects.filter((p: any) => p.id !== id)));
                    return Promise.resolve(true);
                },
                UpdateProject: (id: number, content: string) => {
                    const projects = JSON.parse(localStorage.getItem('mock_projects') || '[]');
                    const idx = projects.findIndex((p: any) => p.id === id);
                    if (idx !== -1) {
                        projects[idx].content = content;
                        projects[idx].updatedAt = Date.now() / 1000;
                        localStorage.setItem('mock_projects', JSON.stringify(projects));
                        return Promise.resolve(true);
                    }
                    return Promise.resolve(false);
                },
                GetHistoryLogs: () => {
                    const history = JSON.parse(localStorage.getItem('mock_history') || '[]');
                    return Promise.resolve(history);
                },
                GetCurrentHistoryIndex: () => {
                    const history = JSON.parse(localStorage.getItem('mock_history') || '[]');
                    return Promise.resolve(history.length > 0 ? history.length - 1 : 0);
                },
                PushHistory: (state: string) => {
                    const history = JSON.parse(localStorage.getItem('mock_history') || '[]');
                    const data = JSON.parse(state);
                    const index = history.length;
                    history.push({
                        index,
                        actionName: data.actionName,
                        timestamp: data.timestamp || Date.now()
                    });
                    localStorage.setItem('mock_history', JSON.stringify(history));
                    return Promise.resolve();
                },
                JumpToHistory: (index: number) => {
                    const history = JSON.parse(localStorage.getItem('mock_history') || '[]');
                    return Promise.resolve(JSON.stringify(history[index]));
                },
                Undo: () => Promise.resolve(null),
                Redo: () => Promise.resolve(null),
                ExportProjectFile: () => Promise.resolve(true),
                ImportProjectFile: () => Promise.resolve(""),
                GetSystemResources: () => Promise.resolve({
                    cpuCores: 8,
                    cpuUsage: 25,
                    totalMemoryGB: 16,
                    freeMemoryGB: 12
                }),
                GetSystemInfo: () => Promise.resolve({
                    os: 'windows',
                    arch: 'amd64',
                    goVersion: 'go1.25.0',
                    version: APP_VERSION
                }),
                MinimizeWindow: () => {
                    safeLog('Minimize Window');
                    return Promise.resolve();
                },
                MaximizeWindow: () => {
                    safeLog('Maximize Window');
                    return Promise.resolve();
                },
                CloseWindow: () => {
                    safeLog('Close Window');
                    return Promise.resolve();
                },
                GetSetting: () => Promise.resolve(""),
                SaveSetting: () => Promise.resolve(true),
                OpenFileFolder: () => Promise.resolve(true),
                FileExists: () => Promise.resolve(true),
                GetAutosaveProfiles: () => Promise.resolve([]),
                ClearAllAutosaves: () => Promise.resolve(true),
                GetInternetProfiles: () => Promise.resolve(JSON.parse(localStorage.getItem('mock_internet_profiles') || '[]')),
                SaveInternetProfile: (name: string, profileJson: string) => {
                    const profiles = JSON.parse(localStorage.getItem('mock_internet_profiles') || '[]');
                    const parsed = JSON.parse(profileJson);
                    const idx = profiles.findIndex((p: any) => p.name === name);
                    if (idx !== -1) {
                        profiles[idx] = parsed;
                    } else {
                        profiles.push(parsed);
                    }
                    localStorage.setItem('mock_internet_profiles', JSON.stringify(profiles));
                    return Promise.resolve(true);
                },
                DeleteInternetProfile: (name: string) => {
                    const profiles = JSON.parse(localStorage.getItem('mock_internet_profiles') || '[]');
                    localStorage.setItem('mock_internet_profiles', JSON.stringify(profiles.filter((p: any) => p.name !== name)));
                    return Promise.resolve(true);
                },
                GetTrafficWeightProfiles: () => Promise.resolve(JSON.parse(localStorage.getItem('mock_traffic_weight_profiles') || '[]')),
                SaveTrafficWeightProfile: (name: string, profileJson: string) => {
                    const profiles = JSON.parse(localStorage.getItem('mock_traffic_weight_profiles') || '[]');
                    const parsed = JSON.parse(profileJson);
                    const idx = profiles.findIndex((p: any) => p.name === name);
                    if (idx !== -1) {
                        profiles[idx] = parsed;
                    } else {
                        profiles.push(parsed);
                    }
                    localStorage.setItem('mock_traffic_weight_profiles', JSON.stringify(profiles));
                    return Promise.resolve(true);
                },
                DeleteTrafficWeightProfile: (name: string) => {
                    const profiles = JSON.parse(localStorage.getItem('mock_traffic_weight_profiles') || '[]');
                    localStorage.setItem('mock_traffic_weight_profiles', JSON.stringify(profiles.filter((p: any) => p.name !== name)));
                    return Promise.resolve(true);
                },
                GetCombinedProfiles: () =>
                    Promise.resolve(JSON.parse(localStorage.getItem('mock_combined_profiles') || '[]')),
                SaveCombinedProfile: (name: string, profileJson: string) => {
                    const profiles = JSON.parse(localStorage.getItem('mock_combined_profiles') || '[]');
                    const parsed = JSON.parse(profileJson);
                    const idx = profiles.findIndex((p: any) => p.name === name);
                    if (idx !== -1) {
                        profiles[idx] = parsed;
                    } else {
                        profiles.push(parsed);
                    }
                    localStorage.setItem('mock_combined_profiles', JSON.stringify(profiles));
                    return Promise.resolve(true);
                },
                DeleteCombinedProfile: (name: string) => {
                    const profiles = JSON.parse(localStorage.getItem('mock_combined_profiles') || '[]');
                    localStorage.setItem('mock_combined_profiles', JSON.stringify(profiles.filter((p: any) => p.name !== name)));
                    return Promise.resolve(true);
                },
                WriteLog: (_category: string, _level: string, _message: string) => Promise.resolve(true),
                WriteLogFields: (_category: string, _level: string, _message: string, _id: string, _actor: string, _resourceId: string, _status: string) => Promise.resolve(true),
                OpenLogFile: () => Promise.resolve(true),
                GetLogStorageInfo: () => Promise.resolve({
                    retainedBytes: 0,
                    maxTotalBytes: 1024 * 1024 * 1024,
                    ceilingBytes: 1024 * 1024 * 1024,
                    retentionDays: 14,
                    logDirectory: '~/mock/kube-simulator'
                }),
                SetLogRetentionDays: (_days: number) => Promise.resolve(true),
                SetLogMaxTotalBytes: (_bytes: number) => Promise.resolve(true),
                PurgeAllLogs: () => Promise.resolve(0),
                CheckForUpdates: (currentVersion: string) => Promise.resolve({
                    updateAvailable: false,
                    currentVersion,
                    latestVersion: currentVersion,
                    releaseUrl: '',
                    releaseNotes: '',
                    publishedAt: '',
                    isPrerelease: false
                }),
                FetchDockerHubPopular: () => Promise.resolve(JSON.stringify({
                    results: [
                        { name: 'nginx', description: 'Official build of Nginx.' },
                        { name: 'redis', description: 'In-memory data structure store' },
                        { name: 'postgres', description: 'The PostgreSQL database' }
                    ]
                })),
                FetchDockerHubTags: (_imageName: string) => Promise.resolve(JSON.stringify({
                    results: [
                        { name: 'latest' },
                        { name: 'alpine' },
                        { name: '1.25' }
                    ]
                })),
                SearchDockerHub: (query: string) => Promise.resolve(JSON.stringify({
                    results: [
                        { repo_name: query, short_description: `Search results for ${query}` }
                    ]
                })),
                Greet: (name: string) => Promise.resolve(`Hello ${name}!`),
                CalculateAppHeight: (screenHeight: number) => Promise.resolve(Math.round(screenHeight * 0.8)),
                GetTargetScreenHeight: () => Promise.resolve(1080),
                GetTargetScreen: () => Promise.resolve(false),
                SetInitialFile: () => Promise.resolve(),
                RecordSimulationMetricBatch: () => Promise.resolve(true),
                FlushSimulationMetricHistory: () => Promise.resolve(true),
                GetSimulationMetricHistory: () => Promise.resolve('[]'),
                QuerySimulationMetricHistory: () => Promise.resolve('{"runId":"","mode":"raw","points":[],"buckets":[],"total":0,"limit":0,"offset":0,"hasMore":false}'),
                ClearSimulationMetricHistory: () => Promise.resolve(true)
            }
        }
    };
};
