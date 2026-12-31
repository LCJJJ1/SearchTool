import type {Message, ExplainResponse} from '@/shared/types';
import {getSettings} from "@/shared/settings.ts";

export default defineBackground(() => {
    browser.runtime.onMessage.addListener(async (msg: Message, sender: { tab?: { id?: number } }) => {

        if (msg.type !== 'EXPLAIN') return;

        const settings = await getSettings();
        const url = `${settings.backendUrl.replace(/\/$/, '')}/api/v1/explain`;
        const tabId = sender.tab?.id;

        try {
            await callExplainStream(url, msg, tabId);
        } catch (e: any) {
            if (tabId != null) {
                browser.tabs.sendMessage(tabId, {
                    type: 'EXPLAIN_ERROR', requestId: msg.requestId,
                    error: e?.message ?? 'network error',
                }).catch(() => {
                });
            }
        }
    });
});

async function callExplainStream(url: string, msg: Extract<Message, {
    type: 'EXPLAIN' }>, tabId?: number) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    const resp = await fetch(`${url}?stream=1`, {
        method: 'post',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
        },
        body: JSON.stringify(msg.payload),
        signal: controller.signal,
    });

    if(!resp.ok || !resp.body) {
        clearTimeout(timeout)
        throw new Error(`后端错误${resp.status}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';//积累完整文本，用于最后解析JSON

    const send = (m: Message) => {
        if(tabId != null) browser.tabs.sendMessage(tabId, m).catch(() => {});
    };

    try {
        while(1) {
            const {value, done} = await reader.read();
            if(done) break;
            buffer += decoder.decode(value, {stream: true});

            // 按 SSE 事件边界（空行）切分
            let idx: number;
            while((idx = buffer.indexOf('\n\n')) !== -1) {
                const rawEvent = buffer.slice(0, idx);
                buffer = buffer.slice(idx + 2);
                handleSSEEvent(rawEvent, msg.requestId, send, (delta) => {
                    accumulated += delta;
                });
            }
        }
    } finally {
        clearTimeout(timeout);
    }

    // 流结束，解析 accumulated 为 ExplainData 并推 EXPLAIN_RESULT
    const data = tryParseAccumulated(accumulated, msg.payload.text);
    send({
        type: 'EXPLAIN_RESULT',
        requestId: msg.requestId,
        payload: {cache: false, source: 'llm', data, latency_ms: 0},
    });
    send({type: 'EXPLAIN_DONE', requestId: msg.requestId});
}

function handleSSEEvent(
    raw: string,
    requestId: string,
    send: (m: Message) => void,
    onDelta: (d: string) => void,
) {
    let event = 'message';
    let dataStr = '';
    for(const line of raw.split('\n')) {
        if(line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
    }
    if(!dataStr) return;
    let data: any;
    try {data = JSON.parse(dataStr);} catch {return;}

    if(event === 'meta') {
        send({type: 'EXPLAIN_META', requestId, payload: data});
    } else if(event === 'delta') {
        const content = data?.content ?? '';
        if(content) {
            onDelta(content);
            send({type: 'EXPLAIN_DELTA', requestId, payload: {content}});
        }
    } else if(event === 'error') {
        send({type: 'EXPLAIN_ERROR', requestId, error: data?.error ?? 'stream error'});
    }
}

function tryParseAccumulated(text: string, term: string) {
    let raw = text.trim();
    raw = raw.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```\s*$/, '').trim();
    try {
        const obj = JSON.parse(raw);
        return {
            term,
            definition_zh: obj.definition_zh ?? '',
            definition_en: obj.definition_en ?? '',
            domain: Array.isArray(obj.domain) ? obj.domain : [],
            example: obj.example ?? '',
            related: Array.isArray(obj.related) ? obj.related : [],
        };
    } catch {
        return {
            term,
            definition_zh: text,
            definition_en: '',
            domain: [],
            example: '',
            related: [],
        };
    }
}


