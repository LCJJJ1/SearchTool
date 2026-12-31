import { render } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';
import { getSettings } from '@/shared/settings';
import type { Settings } from '@/shared/settings';
import { providerName } from '@/shared/providers';
import './style.css';

type Health = 'checking' | 'ok' | 'fail';

function App() {
    const [settings, setSettings] = useState<Settings | null>(null);
    const [health, setHealth] = useState<Health>('checking');
    const [errMsg, setErrMsg] = useState('');

    const check = useCallback(async (s: Settings) => {
        setHealth('checking');
        setErrMsg('');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
            const resp = await fetch(`${s.backendUrl.replace(/\/$/, '')}/health`, { signal: controller.signal });
            if (resp.ok) {
                setHealth('ok');
            } else {
                setHealth('fail');
                setErrMsg(`HTTP ${resp.status}`);
            }
        } catch (e: any) {
            setHealth('fail');
            setErrMsg(e?.name === 'AbortError' ? '连接超时' : (e?.message ?? '连接失败'));
        } finally {
            clearTimeout(timer);
        }
    }, []);

    useEffect(() => {
        getSettings().then((s) => { setSettings(s); check(s); });
    }, [check]);

    const openOptions = () => browser.runtime.openOptionsPage();

    if (!settings) return <div class="loading">加载中…</div>;

    return (
        <div class="wrap">
            <div class="title">SearcherTool</div>

            <div class="row status">
                <span class="label">后端状态</span>
                <span class={`badge ${health}`}>
                    {health === 'checking' ? '检测中…' : health === 'ok' ? '在线' : '离线'}
                </span>
                <button class="link" onClick={() => check(settings)}>重测</button>
            </div>
            {health === 'fail' && <div class="err">{errMsg}<div class="url">{settings.backendUrl}</div></div>}
            {health === 'ok' && <div class="ok-url">{settings.backendUrl}</div>}

            <div class="summary">
                <div class="item"><span>厂商</span><b>{providerName(settings.provider)}</b></div>
                <div class="item"><span>模型</span><b>{settings.model || '默认'}</b></div>
                <div class="item"><span>输出语言</span><b>{settings.targetLang}</b></div>
            </div>

            <button class="primary" onClick={openOptions}>打开设置</button>
        </div>
    );
}

render(<App />, document.getElementById('app')!);
