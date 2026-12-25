import type {Message, ExplainResponse} from '@/shared/types';

export default defineBackground(() => {
    browser.runtime.onMessage.addListener(async (msg: Message) => {
        if(msg.type === 'EXPLAIN') {
            // 模拟网络延迟
            await new Promise((r) => setTimeout(r,300));
            const mock: ExplainResponse = {
                cache: false,
                source: 'llm',
                latency_ms: 300,
                data: {
                    term: msg.payload.text,
                    definition_zh:`【Mock】这是 "${msg.payload.text}" 的中文解释。`,
                    definition_en:`[Mock] This is the English explanation for "${msg.payload.text}".`,
                    domain: ['计算机科学', '机器学习'],
                    example: `In this paper, we use ${msg.payload.text} to improve performance.`,
                    related: ['self-attention', 'Transformer'],
                },
            };
            // 直接把结果回传给 content（也可以选择用 sendMessage 回传）
            return {type:'EXPLAIN_RESULT', requestId:msg.requestId, payload: mock} as Message;
        }
        return undefined
    });
});