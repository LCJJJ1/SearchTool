// extension/entrypoints/content/index.ts
import { getValidSelection } from './selector';
import { showBubble, hideBubble, isBubbleTarget } from './bubble';
import { mountPanel, unmountPanel, isPanelTarget } from './panel';
import type { Message, ExplainResponse } from '@/shared/types';

export default defineContentScript({
    matches: ['<all_urls>'],
    main() {
        let debounceTimer: number | null = null;

        const requestExplain = (text: string): Promise<ExplainResponse> => {
            return new Promise((resolve, reject) => {
                const requestId = crypto.randomUUID();
                const msg: Message = {
                    type: 'EXPLAIN',
                    requestId,
                    payload: { text, target_lang: 'zh' },
                };

                // WXT browser.runtime.sendMessage 支持 Promise
                browser.runtime.sendMessage(msg).then((resp: any) => {
                    if (resp?.type === 'EXPLAIN_RESULT') resolve(resp.payload);
                    else if (resp?.type === 'EXPLAIN_ERROR') reject(new Error(resp.error));
                    else reject(new Error('未知响应'));
                }).catch(reject);
            });
        };

        document.addEventListener('mouseup', (e) => {
            if (e.button !== 0) return;
            if (isBubbleTarget(e.target) || isPanelTarget(e.target)) return;

            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = window.setTimeout(() => {
                const info = getValidSelection();
                if (info) {
                    showBubble(info.rect, () => {
                        hideBubble();
                        mountPanel({
                            rect: info.rect,
                            term: info.text,
                            request: () => requestExplain(info.text),
                        });
                    });
                } else {
                    hideBubble();
                }
            }, 150);
        });

        document.addEventListener('mousedown', (e) => {
            if (isBubbleTarget(e.target) || isPanelTarget(e.target)) return;
            hideBubble();
            unmountPanel();
        });

        document.addEventListener('scroll', () => {
            hideBubble();
            // 面板不立即关闭，用户可以滚动继续看
        }, { passive: true });

        console.log('SearcherTool Content Script Loaded! (Panel ready)');
    },
});