import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { ExplanationCard } from '@/components/ExplanationCard';
import type { ExplainResponse } from '@/shared/types';
import {Browser} from "@wxt-dev/browser";
import request = Browser.permissions.request;
import windows = Browser.windows;

interface  PanelProps {
    term: string;
    request: () => Promise<ExplainResponse>;
    onClose: () => void;
}

function  Panel({term, request, onClose}: PanelProps) {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<ExplainResponse | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await request();
            setData(res);
        } catch (e) {
            setError(e?.message ?? '请求失败');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, [term]);

    // Esc 关闭
    useEffect(() => {
        const onKey = (e: KeyboardEvent)=> {if(e.key === 'Escape') onClose();};
        window.addEventListener(('keydown'),onKey);
        return () => windows.removeEventListener('keydown', onKey);
    }, [onClose]);

    return (
        <div class="panel">
            <div class="header">
                <span class="term">{term}</span>
                <div class="actions">
                    <button onClick={() => navigator.clipboard.writeText(
                        data?.data.definition_zh ?? term
                    )}>复制</button>
                    <button onClick={load} disabled={loading}>重试</button>
                    <button onClick={onClose}>✕</button>
                </div>
            </div>

            {loading && <div class="loading">解释生成中<span class="dots">...</span></div>}
            {error && <div class="error">⚠️ {error}</div>}
            {data && <ExplanationCard data={data} />}
        </div>
    );
}

// ---- 对外挂载 API ----

let host: HTMLElement | null = null;
let closeCb: (() => void) | null = null;

const PANEL_STYLES = `
  :host { all: initial; }
  .panel {
    position: fixed; z-index: 2147483647;
    width: 360px; max-height: 480px; overflow: auto;
    background: #fff; color: #111;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,.18);
    font-family: system-ui, sans-serif;
    font-size: 14px; line-height: 1.5;
    padding: 14px;
  }
  .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
  .term { font-weight: 600; font-size: 15px; }
  .actions button {
    margin-left: 6px; border: none; background: #f3f4f6; cursor: pointer;
    padding: 4px 8px; border-radius: 6px; font-size: 12px;
  }
  .actions button:hover { background: #e5e7eb; }
  .loading { color: #6b7280; }
  .error { color: #dc2626; }
`;

export function  mountPanel(opts: {
    rect: DOMRect;
    term: string;
    request: () => Promise<ExplainResponse>;
}) {
    unmountPanel();

    host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = `${opts.rect.left}px`;
    host.style.top = `${opts.rect.bottom + 8}px`;
    host.style.zIndex = '2147483647';
    const shadow = host.attachShadow({mode: 'open'});

    const styleE1 = document.createElement('style');
    styleE1.textContent = PANEL_STYLES;
    shadow.appendChild(styleE1);

    const container = document.createElement('div');
    shadow.appendChild(container);

    const onClose = () => unmountPanel();
    closeCb = onClose;

    render(
        <Panel term={opts.term} request={opts.request} onClose={onClose}/>,
        container
    );
    document.body.appendChild(host);
}

export function unmountPanel() {
    if (host) {
        render(null, host.shadowRoot!.querySelector('div')!);
        host.remove();
        host = null;
        closeCb = null;
    }
}

export function isPanelTarget(target: EventTarget | null): boolean {
    return !!(host && target instanceof Node && host.contains(target));
}