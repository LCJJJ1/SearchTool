export interface ExplainRequest {
    text: string;
    context?: string;
    lang?: string;
    target_lang?: string;
    domain?: string;
    provider?: string;
    model?: string;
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
|{type:'EXPLAIN';requestId :string;payload: ExplainRequest}
|{type:'EXPLAIN_META';requestId: string; payload: {source: string; cache: boolean} }
|{type: 'EXPLAIN_DELTA'; requestId: string; payload: {content:string}}
|{type:'EXPLAIN_RESULT';requestId: string;payload: ExplainResponse}
|{type:'EXPLAIN_DONE'; requestId: string}
|{type:'EXPLAIN_ERROR';requestId: string;error: string};