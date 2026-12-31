export type BubblePosition = 'above' | 'below' | 'auto';
export type PanelPosition = 'follow' | 'right' | 'center' | 'custom';
export type PanelTheme = 'light' | 'dark' | 'custom';

export interface Settings {
    backendUrl: string;
    provider: string;          // 厂商 id：deepseek/openai/moonshot/qwen/zhipu/ollama
    model: string;             // 所选厂商的模型
    targetLang: string;        // 输出语言：zh/en/ja/...
    bubblePosition: BubblePosition;
    panelPosition: PanelPosition;
    panelOffset: { x: number; y: number }; // panelPosition=custom 时拖拽记忆的视口坐标
    panelTheme: PanelTheme;
    panelBg: string;           // 面板背景色（custom 主题生效，也用于覆盖 light/dark）
    panelText: string;         // 面板文字色（custom 主题生效）
}

const DEFAULT: Settings = {
    backendUrl: 'http://localhost:8080',
    provider: 'deepseek',
    model: 'deepseek-chat',
    targetLang: 'zh',
    bubblePosition: 'auto',
    panelPosition: 'right',
    panelOffset: { x: -1, y: -1 },
    panelTheme: 'light',
    panelBg: '#ffffff',
    panelText: '#111111',
};

const KEY = 'searchertool_settings';

export async function getSettings(): Promise<Settings> {
    const res = await browser.storage.local.get(KEY);
    const saved = (res[KEY] ?? {}) as Partial<Settings>;
    return {
        ...DEFAULT,
        ...saved,
        panelOffset: { ...DEFAULT.panelOffset, ...(saved.panelOffset ?? {}) },
    };
}

export async function saveSettings(s: Partial<Settings>): Promise<void> {
    const cur = await getSettings();
    const next: Settings = { ...cur, ...s };
    if (s.panelOffset) next.panelOffset = { ...cur.panelOffset, ...s.panelOffset };
    await browser.storage.local.set({ [KEY]: next });
}

export { DEFAULT as DEFAULT_SETTINGS };
