export interface ExplainRequest {
    text: string;
    context?: string;
    lang?: string;
    target_lang?: string;
    domain?: string;
}
export interface ExplainData {
    term: string;
    definition_zh: string;
    definition_en: string;
    domain: string[];
    example?: string;
    related?: string[];
}

export interface ExplainResponse {
    cache: boolean;
    source: `glossary` | `cache` | `llm`;
    data: ExplainData;
    latency_ms: number
}

/**content <-> background 消息协议*/
export type Message =
|{type:'EXPLAIN';payload: ExplainRequest; requestId :string}
|{type:'EXPLAIN_RESULT';requestId: string;payload: ExplainResponse}
|{type:'EXPLAIN_ERROR';requestId: string;error: string};