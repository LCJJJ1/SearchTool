// extension/entrypoints/options/main.tsx
import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { getSettings, saveSettings, DEFAULT_SETTINGS } from '@/shared/settings';
import type { Settings, BubblePosition, PanelPosition, PanelTheme } from '@/shared/settings';
import { BUILTIN_PROVIDERS, fetchProviders } from '@/shared/providers';
import type { ProviderInfo } from '@/shared/providers';
import './style.css';

const LANGS: Array<[string, string]> = [
    ['zh', '中文'],
    ['en', 'English'],
    ['ja', '日本語'],
    ['ko', '한국어'],
    ['fr', 'Français'],
    ['de', 'Deutsch'],
    ['es', 'Español'],
];

const BUBBLE_POS: Array<[BubblePosition, string]> = [
    ['auto', '自动（放不下时翻到上方）'],
    ['below', '选区下方'],
    ['above', '选区上方'],
];

const PANEL_POS: Array<[PanelPosition, string]> = [
    ['right', '屏幕右侧'],
    ['follow', '跟随选区（下方）'],
    ['center', '屏幕居中'],
    ['custom', '自定义（拖拽记忆）'],
];

const THEMES: Array<[PanelTheme, string]> = [
    ['light', '浅色'],
    ['dark', '深色'],
    ['custom', '自定义'],
];

function Options() {
    const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
    const [providers, setProviders] = useState<ProviderInfo[]>(BUILTIN_PROVIDERS);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        getSettings().then(async (s) => {
            setSettings(s);
            const ps = await fetchProviders(s.backendUrl);
            setProviders(ps);
        });
    }, []);

    const cur = providers.find((p) => p.id === settings.provider);
    const models = cur?.models ?? [];
    const modelIsPreset = models.includes(settings.model);

    const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

    const onProviderChange = (id: string) => {
        const p = providers.find((x) => x.id === id);
        set({ provider: id, model: p?.default_model ?? '' });
    };

    // 改颜色时自动切到「自定义」主题，让所选颜色立即生效
    const onBgChange = (v: string) => set({ panelBg: v, panelTheme: 'custom' });
    const onTextChange = (v: string) => set({ panelText: v, panelTheme: 'custom' });

    const onSave = async () => {
        await saveSettings(settings);
        setSaved(true);
        setTimeout(() => setSaved(false), 1500);
    };

    return (
        <div class="page">
            <h2>SearcherTool 设置</h2>

            <div class="field">
                <label>后端地址</label>
                <input class="input" value={settings.backendUrl}
                       onInput={(e) => set({ backendUrl: (e.target as HTMLInputElement).value })} />
            </div>

            <div class="field">
                <label>LLM 厂商</label>
                <select class="input" value={settings.provider}
                        onChange={(e) => onProviderChange((e.target as HTMLSelectElement).value)}>
                    {providers.map((p) => (
                        <option value={p.id}>{p.name}{p.needs_key && !p.configured ? '（未配置 Key）' : ''}</option>
                    ))}
                </select>
            </div>

            <div class="field">
                <label>模型</label>
                <select class="input" value={modelIsPreset ? settings.model : '__custom'}
                        onChange={(e) => {
                            const v = (e.target as HTMLSelectElement).value;
                            if (v !== '__custom') set({ model: v });
                        }}>
                    {models.map((m) => <option value={m}>{m}</option>)}
                    <option value="__custom">自定义…</option>
                </select>
                {!modelIsPreset && (
                    <input class="input mt" value={settings.model}
                           onInput={(e) => set({ model: (e.target as HTMLInputElement).value })}
                           placeholder="输入模型名" />
                )}
            </div>

            <div class="field">
                <label>输出语言</label>
                <select class="input" value={settings.targetLang}
                        onChange={(e) => set({ targetLang: (e.target as HTMLSelectElement).value })}>
                    {LANGS.map(([v, n]) => <option value={v}>{n}</option>)}
                </select>
            </div>

            <hr />

            <div class="field">
                <label>气泡位置（划词后）</label>
                <select class="input" value={settings.bubblePosition}
                        onChange={(e) => set({ bubblePosition: (e.target as HTMLSelectElement).value as BubblePosition })}>
                    {BUBBLE_POS.map(([v, n]) => <option value={v}>{n}</option>)}
                </select>
            </div>

            <div class="field">
                <label>解释面板位置</label>
                <select class="input" value={settings.panelPosition}
                        onChange={(e) => set({ panelPosition: (e.target as HTMLSelectElement).value as PanelPosition })}>
                    {PANEL_POS.map(([v, n]) => <option value={v}>{n}</option>)}
                </select>
                <p class="hint">选择「自定义」后，可直接用鼠标拖动面板标题栏调整位置，松开即记住。</p>
            </div>

            <div class="field">
                <label>面板主题</label>
                <select class="input" value={settings.panelTheme}
                        onChange={(e) => set({ panelTheme: (e.target as HTMLSelectElement).value as PanelTheme })}>
                    {THEMES.map(([v, n]) => <option value={v}>{n}</option>)}
                </select>
            </div>

            <div class="field colors">
                <div class="color">
                    <label>面板背景色</label>
                    <input type="color" value={settings.panelBg}
                           onInput={(e) => onBgChange((e.target as HTMLInputElement).value)} />
                    <span class="hex">{settings.panelBg}</span>
                </div>
                <div class="color">
                    <label>面板文字色</label>
                    <input type="color" value={settings.panelText}
                           onInput={(e) => onTextChange((e.target as HTMLInputElement).value)} />
                    <span class="hex">{settings.panelText}</span>
                </div>
            </div>

            <button class="save" onClick={onSave}>保存设置</button>
            {saved && <span class="saved">已保存 ✓</span>}
        </div>
    );
}

render(<Options />, document.getElementById('app')!);
