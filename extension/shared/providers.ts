// 前端内置厂商目录（与后端 llm/provider.go 保持一致），
// 用于 popup 显示友好名、options 下拉兜底（后端 /providers 不可用时）。
export interface ProviderInfo {
    id: string;
    name: string;
    default_model: string;
    models: string[];
    needs_key: boolean;
    configured?: boolean;
}

export const BUILTIN_PROVIDERS: ProviderInfo[] = [
    { id: 'deepseek', name: 'DeepSeek', default_model: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-reasoner'], needs_key: true },
    { id: 'openai', name: 'OpenAI', default_model: 'gpt-4o-mini', models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1', 'o3-mini'], needs_key: true },
    { id: 'moonshot', name: 'Moonshot (Kimi)', default_model: 'moonshot-v1-8k', models: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'], needs_key: true },
    { id: 'qwen', name: '通义千问 (Qwen)', default_model: 'qwen-plus', models: ['qwen-plus', 'qwen-turbo', 'qwen-max'], needs_key: true },
    { id: 'zhipu', name: '智谱 GLM', default_model: 'glm-4-flash', models: ['glm-4-flash', 'glm-4-plus', 'glm-4-air'], needs_key: true },
    { id: 'ollama', name: 'Ollama (本地)', default_model: 'llama3.1', models: ['llama3.1', 'qwen2.5', 'deepseek-r1'], needs_key: false },
];

export function providerName(id: string): string {
    return BUILTIN_PROVIDERS.find((p) => p.id === id)?.name ?? id;
}

export async function fetchProviders(backendUrl: string): Promise<ProviderInfo[]> {
    try {
        const resp = await fetch(`${backendUrl.replace(/\/$/, '')}/api/v1/providers`, {
            signal: AbortSignal.timeout(4000),
        });
        if (!resp.ok) return BUILTIN_PROVIDERS;
        const data = await resp.json();
        const list = (data?.providers ?? []) as ProviderInfo[];
        return list.length ? list : BUILTIN_PROVIDERS;
    } catch {
        return BUILTIN_PROVIDERS;
    }
}
