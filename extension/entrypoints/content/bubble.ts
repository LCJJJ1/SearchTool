// extension/entrypoints/content/bubble.ts

let bubbleHost: HTMLElement | null = null;

export function showBubble(rect: DOMRect, onClick: () => void) {
    hideBubble();

    bubbleHost = document.createElement('div');
    bubbleHost.style.position = 'fixed';
    bubbleHost.style.left = `${rect.left + rect.width / 2}px`;
    bubbleHost.style.top = `${rect.bottom + 8}px`;
    bubbleHost.style.transform = 'translateX(-50%)';
    bubbleHost.style.zIndex = '2147483647';

    const shadow = bubbleHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
    <style>
      .bubble {
        background: #1f2937; color: #fff; padding: 6px 12px;
        border-radius: 999px; font-size: 13px; cursor: pointer;
        font-family: system-ui, sans-serif; box-shadow: 0 2px 8px rgba(0,0,0,.25);
        user-select: none; display: inline-flex; align-items: center; gap: 4px;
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
}

export function hideBubble() {
    bubbleHost?.remove();
    bubbleHost = null;
}

/** 判断某个事件目标是否来自我们的气泡 */
export function isBubbleTarget(target: EventTarget | null): boolean {
    return !!(bubbleHost && target instanceof Node && bubbleHost.contains(target));
}