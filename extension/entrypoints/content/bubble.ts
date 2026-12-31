// extension/entrypoints/content/bubble.ts
import type { BubblePosition } from '@/shared/settings';

let bubbleHost: HTMLElement | null = null;

function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

export function showBubble(rect: DOMRect, position: BubblePosition, onClick: () => void) {
    hideBubble();

    bubbleHost = document.createElement('div');
    bubbleHost.style.position = 'fixed';
    bubbleHost.style.zIndex = '2147483647';
    bubbleHost.style.transform = 'translateX(-50%)';
    // 先按 below 粗略定位，append 后测量尺寸再精确调整
    bubbleHost.style.left = `${clamp(rect.left + rect.width / 2, 8, window.innerWidth - 8)}px`;
    bubbleHost.style.top = `${rect.bottom + 8}px`;

    const shadow = bubbleHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
    <style>
      .bubble {
        background: #1f2937; color: #fff; padding: 6px 12px;
        border-radius: 999px; font-size: 13px; cursor: pointer;
        font-family: system-ui, sans-serif; box-shadow: 0 2px 8px rgba(0,0,0,.25);
        user-select: none; display: inline-flex; align-items: center; gap: 4px;
        white-space: nowrap;
      }
      .bubble:hover { background: #374151; }
    </style>
    <div class="bubble">🔍 解释</div>
    `;
    shadow.querySelector('.bubble')?.addEventListener('mousedown', (e) => {
        e.preventDefault(); e.stopPropagation();
        onClick();
    });

    document.body.appendChild(bubbleHost);

    const w = bubbleHost.offsetWidth;
    const h = bubbleHost.offsetHeight;

    // 水平夹紧，保证气泡不出视口
    bubbleHost.style.left = `${clamp(rect.left + rect.width / 2, w / 2 + 8, window.innerWidth - w / 2 - 8)}px`;

    // 垂直：above / below / auto（放不下就翻到上面）
    let top = rect.bottom + 8;
    const prefersAbove = position === 'above' || (position === 'auto' && rect.bottom + h + 8 > window.innerHeight);
    if (prefersAbove) {
        top = rect.top - h - 8;
    }
    bubbleHost.style.top = `${clamp(top, 8, window.innerHeight - h - 8)}px`;
}

export function hideBubble() {
    bubbleHost?.remove();
    bubbleHost = null;
}

/** 判断某个事件目标是否来自我们的气泡 */
export function isBubbleTarget(target: EventTarget | null): boolean {
    return !!(bubbleHost && target instanceof Node && bubbleHost.contains(target));
}
