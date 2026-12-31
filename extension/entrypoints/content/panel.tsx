// extension/entrypoints/content/panel.tsx
import { render } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { ExplanationCard } from '@/components/ExplanationCard';
import type { Message, ExplainResponse } from '@/shared/types';
import type { Settings, PanelPosition } from '@/shared/settings';
import { saveSettings } from '@/shared/settings';

interface PanelProps {
    term: string;
    settings: Settings;
    onClose: () => void;
}

function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

function Panel({ term, settings, onClose }: PanelProps) {
    const [loading, setLoading] = useState(true);
    const [streamingText, setStreamingText] = useState('');
    const [result, setResult] = useState<ExplainResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const reqIdRef = useRef<string>('');

    const start = () => {
        setLoading(true);
        setStreamingText('');
        setResult(null);
        setError(null);

        // crypto.randomUUID 仅在安全上下文（https）可用，http 页面会报错
        const requestId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        reqIdRef.current = requestId;

        browser.runtime.sendMessage({
            type: 'EXPLAIN',
            requestId,
            payload: {
                text: term,
                target_lang: settings.targetLang,
                provider: settings.provider,
                model: settings.model,
            },
        }).catch((e: any) => setError(e?.message ?? '请求失败'));

        // 超时兜底
        setTimeout(() => {
            if (reqIdRef.current === requestId && loading) {
                setLoading(false);
                setError('请求超时');
            }
        }, 30000);
    };

    useEffect(() => { start(); }, [term]);

    useEffect(() => {
        const handler = (e: Event) => {
            const msg = (e as CustomEvent<Message>).detail;
            if (!('requestId' in msg) || msg.requestId !== reqIdRef.current) return;

            switch (msg.type) {
                case 'EXPLAIN_META':
                    setLoading(true);
                    break;
                case 'EXPLAIN_DELTA':
                    setStreamingText((t) => t + msg.payload.content);
                    break;
                case 'EXPLAIN_RESULT':
                    setResult(msg.payload);
                    setLoading(false);
                    break;
                case 'EXPLAIN_DONE':
                    setLoading(false);
                    break;
                case 'EXPLAIN_ERROR':
                    setError(msg.error);
                    setLoading(false);
                    break;
            }
        };
        window.addEventListener('searchertool:msg', handler);
        return () => window.removeEventListener('searchertool:msg', handler);
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    // 拖拽面板：header 作为手柄，结束后把视口坐标记回设置
    const onHeaderMouseDown = (e: MouseEvent) => {
        if ((e.target as HTMLElement).closest('button')) return;
        const root = (e.currentTarget as HTMLElement).getRootNode() as ShadowRoot;
        const host = root.host as HTMLElement;
        if (!host) return;

        host.style.transform = 'none';
        host.style.right = 'auto';
        const r = host.getBoundingClientRect();
        const startX = e.clientX, startY = e.clientY;
        const origLeft = r.left, origTop = r.top;

        const move = (ev: MouseEvent) => {
            host.style.left = `${Math.max(0, origLeft + ev.clientX - startX)}px`;
            host.style.top = `${Math.max(0, origTop + ev.clientY - startY)}px`;
        };
        const up = (ev: MouseEvent) => {
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', up);
            const rr = host.getBoundingClientRect();
            saveSettings({ panelPosition: 'custom', panelOffset: { x: Math.round(rr.left), y: Math.round(rr.top) } });
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
        e.preventDefault();
    };

    return (
        <div class="panel">
            <div class="header" onMouseDown={onHeaderMouseDown}>
                <span class="term">{term}</span>
                <div class="actions">
                    <button onClick={() => navigator.clipboard.writeText(
                        result?.data.definition_zh ?? streamingText ?? term
                    )}>复制</button>
                    <button onClick={start} disabled={loading}>重试</button>
                    <button onClick={onClose}>✕</button>
                </div>
            </div>

            {loading && !streamingText && <div class="loading">解释生成中...</div>}
            {error && <div class="error">⚠️ {error}</div>}

            {/* 流式阶段：显示原始累积文本 */}
            {!result && streamingText && (
                <div class="stream">{streamingText}</div>
            )}

            {/* 完成阶段：结构化卡片 */}
            {result && <ExplanationCard data={result} />}
        </div>
    );
}

// ---- 挂载 API ----
let host: HTMLElement | null = null;

const PANEL_STYLES = `
  :host { all: initial; }
  .panel {
    width: 360px; max-height: 480px; overflow: auto;
    background: var(--st-bg, #fff); color: var(--st-fg, #111);
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,.18);
    font-family: system-ui, sans-serif;
    font-size: 14px; line-height: 1.5; padding: 14px;
    box-sizing: border-box;
  }
  .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; cursor: move; user-select: none; }
  .term { font-weight: 600; font-size: 15px; }
  .actions button {
    margin-left: 6px; border: none; background: var(--st-btn-bg, #f3f4f6); color: var(--st-fg, #111);
    cursor: pointer; padding: 4px 8px; border-radius: 6px; font-size: 12px;
  }
  .actions button:hover { background: var(--st-btn-bg-hover, #e5e7eb); }
  .actions button:disabled { opacity: .5; cursor: not-allowed; }
  .loading { color: var(--st-fg-2, #6b7280); }
  .error { color: #dc2626; }
  .stream { white-space: pre-wrap; color: var(--st-fg-2, #374151); }
  .zh { font-weight: 600; margin-bottom: 6px; }
  .en { color: var(--st-fg-2, #4b5563); margin-bottom: 8px; }
  .tags { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
  .tag { background: var(--st-tag-bg, #eef2ff); color: var(--st-tag-fg, #4338ca); border-radius: 999px; padding: 2px 8px; font-size: 12px; }
  .example { background: var(--st-bg-2, #f9fafb); padding: 6px 8px; border-radius: 6px; margin-bottom: 6px; font-size: 13px; }
  .related { font-size: 13px; color: var(--st-fg-2, #374151); }
  .rel { margin-right: 6px; color: var(--st-rel, #2563eb); }
  .meta { margin-top: 8px; font-size: 11px; color: var(--st-fg-3, #9ca3af); }
`;

function themeVars(settings: Settings): string {
    switch (settings.panelTheme) {
        case 'dark':
            return `:host{--st-bg:#1f2937;--st-fg:#e5e7eb;--st-fg-2:#9ca3af;--st-fg-3:#6b7280;--st-bg-2:#374151;--st-btn-bg:#374151;--st-btn-bg-hover:#4b5563;--st-tag-bg:#374151;--st-tag-fg:#93c5fd;--st-rel:#93c5fd;}`;
        case 'custom':
            return `:host{--st-bg:${settings.panelBg};--st-fg:${settings.panelText};}`;
        default:
            return `:host{--st-bg:#ffffff;--st-fg:#111111;--st-fg-2:#4b5563;--st-fg-3:#9ca3af;--st-bg-2:#f9fafb;--st-btn-bg:#f3f4f6;--st-btn-bg-hover:#e5e7eb;--st-tag-bg:#eef2ff;--st-tag-fg:#4338ca;--st-rel:#2563eb;}`;
    }
}

function panelInitialPosition(opts: { rect: DOMRect; settings: Settings }): {
    left?: number; top?: number; right?: number; center?: boolean;
} {
    const s = opts.settings;
    const W = 388, H = 520; // 面板宽 + 阴影留白估算
    const vw = window.innerWidth, vh = window.innerHeight;

    switch (s.panelPosition) {
        case 'follow':
            return {
                left: clamp(opts.rect.left, 8, vw - W),
                top: clamp(opts.rect.bottom + 8, 8, vh - 120),
            };
        case 'center':
            return { center: true };
        case 'custom':
            if (s.panelOffset.x >= 0 && s.panelOffset.y >= 0) {
                return {
                    left: clamp(s.panelOffset.x, 0, vw - 40),
                    top: clamp(s.panelOffset.y, 0, vh - 60),
                };
            }
            return { right: 24, top: 80 };
        case 'right':
        default:
            return { right: 24, top: 80 };
    }
}

export function mountPanel(opts: { rect: DOMRect; term: string; settings: Settings }) {
    unmountPanel();

    const pos = panelInitialPosition(opts);
    host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.zIndex = '2147483647';
    if (pos.center) {
        host.style.left = '50%';
        host.style.top = '45%';
        host.style.transform = 'translate(-50%, -50%)';
    } else {
        if (pos.left != null) host.style.left = `${pos.left}px`;
        if (pos.top != null) host.style.top = `${pos.top}px`;
        if (pos.right != null) host.style.right = `${pos.right}px`;
    }

    const shadow = host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = PANEL_STYLES + themeVars(opts.settings);
    shadow.appendChild(styleEl);
    const container = document.createElement('div');
    shadow.appendChild(container);

    const onClose = () => unmountPanel();
    render(<Panel term={opts.term} settings={opts.settings} onClose={onClose} />, container);
    document.body.appendChild(host);
}

export function unmountPanel() {
    if (host) {
        const c = host.shadowRoot?.querySelector('div');
        if (c) render(null, c);
        host.remove();
        host = null;
    }
}

export function isPanelTarget(target: EventTarget | null): boolean {
    return !!(host && target instanceof Node && host.contains(target));
}
