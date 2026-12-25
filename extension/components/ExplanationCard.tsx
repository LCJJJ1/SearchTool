// extension/components/ExplanationCard.tsx
import type { ExplainResponse } from '@/shared/types';

export function ExplanationCard({ data }: { data: ExplainResponse }) {
    const d = data.data;
    const sourceLabel =
        data.source === 'glossary' ? '词典' :
            data.source === 'cache' ? '缓存' : 'LLM';

    return (
        <div class="card">
            <div class="zh">{d.definition_zh}</div>
            <div class="en">{d.definition_en}</div>
            <div class="tags">
                {d.domain.map((t) => <span class="tag">{t}</span>)}
            </div>
            {d.example && <div class="example">📝 {d.example}</div>}
            {d.related && d.related.length > 0 && (
                <div class="related">
                    相关：{d.related.map((r) => <span class="rel">{r}</span>)}
                </div>
            )}
            <div class="meta">
                来源：{sourceLabel} · {data.latency_ms}ms
            </div>
        </div>
    );
}