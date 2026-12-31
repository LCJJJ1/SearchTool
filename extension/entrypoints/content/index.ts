// extension/entrypoints/content/index.ts
import { getValidSelection } from './selector';
import { showBubble, hideBubble, isBubbleTarget } from './bubble';
import { mountPanel, unmountPanel, isPanelTarget } from './panel';
import { getSettings } from '@/shared/settings';
import type { Message } from '@/shared/types';

export default defineContentScript({
    matches: ['<all_urls>'],
    main() {
        let debounceTimer: number | null = null;

        // 监听 background 推来的流式消息，转发给当前面板
        browser.runtime.onMessage.addListener((msg: Message) => {
            if (msg.type.startsWith('EXPLAIN_')) {
                // 由 panel 内部通过事件总线接收
                window.dispatchEvent(new CustomEvent('searchertool:msg', { detail: msg }));
            }
        });

        document.addEventListener('mouseup', (e) => {
            if (e.button !== 0) return;
            if (isBubbleTarget(e.target) || isPanelTarget(e.target)) return;

            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = window.setTimeout(async () => {
                const info = getValidSelection();
                if (!info) {
                    hideBubble();
                    return;
                }
                const settings = await getSettings();
                showBubble(info.rect, settings.bubblePosition, () => {
                    hideBubble();
                    mountPanel({ rect: info.rect, term: info.text, settings });
                });
            }, 150);
        });

        document.addEventListener('mousedown', (e) => {
            if (isBubbleTarget(e.target) || isPanelTarget(e.target)) return;
            hideBubble();
            unmountPanel();
        });

        document.addEventListener('scroll', () => {
            hideBubble();
        }, { passive: true });
    },
});