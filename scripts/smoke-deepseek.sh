#!/usr/bin/env bash
# ============================================================
# DeepSeek /chat/completions 冒烟测试 —— Phase 0 验收脚本
#
# 用法：
#   bash scripts/smoke-deepseek.sh                    # 默认术语
#   bash scripts/smoke-deepseek.sh "ablation study"   # 指定术语
#
# Key 来源优先级：环境变量 DEEPSEEK_API_KEY > server/.env
# 退出码：0 = Key 有效且调用成功；非 0 = 失败（看末尾提示）
# ============================================================
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/server/.env"
TERM_TEXT="${1:-attention mechanism}"
BASE_URL="${DEEPSEEK_BASE_URL:-https://api.deepseek.com}"
MODEL="${DEEPSEEK_MODEL:-deepseek-chat}"

# ---- 1. 读取 Key ----
KEY="${DEEPSEEK_API_KEY:-}"
if [ -z "$KEY" ] && [ -f "$ENV_FILE" ]; then
  while IFS='=' read -r k v || [ -n "$k" ]; do
    case "$k" in
      DEEPSEEK_API_KEY)
        v="${v%$'\r'}"      # 去掉 Windows CRLF 的 \r
        v="${v%\"}"; v="${v#\"}"   # 去掉首尾引号
        KEY="$v"
        ;;
    esac
  done < "$ENV_FILE"
fi

if [ -z "$KEY" ]; then
  echo "[FAIL] 未找到 DEEPSEEK_API_KEY"
  echo "  方式一：cp server/.env.example server/.env 后填写 DEEPSEEK_API_KEY=sk-..."
  echo "  方式二：export DEEPSEEK_API_KEY=sk-..."
  exit 1
fi

printf '[INFO] endpoint : %s/chat/completions\n' "$BASE_URL"
printf '[INFO] model    : %s\n' "$MODEL"
printf '[INFO] term     : %s\n' "$TERM_TEXT"
printf '[INFO] key      : %s****%s (len=%d)\n' "${KEY:0:5}" "${KEY: -4}" "${#KEY}"

# ---- 2. 构造请求体 ----
PAYLOAD=$(cat <<JSON
{
  "model": "$MODEL",
  "messages": [
    {"role": "system", "content": "You are an academic reading assistant. Explain the term in one concise Chinese sentence."},
    {"role": "user", "content": "Explain: $TERM_TEXT"}
  ],
  "temperature": 0.3,
  "max_tokens": 200,
  "stream": false
}
JSON
)

# ---- 3. 发起请求 ----
BODY_FILE="$(mktemp)"
if ! CODE=$(curl -sS -o "$BODY_FILE" -w '%{http_code}' --max-time 60 \
      "$BASE_URL/chat/completions" \
      -H "Content-Type: application/json" \
      -H "Accept: application/json" \
      -H "Authorization: Bearer $KEY" \
      -d "$PAYLOAD"); then
  echo "[FAIL] 网络请求失败：检查网络连通性 / 代理设置"
  rm -f "$BODY_FILE"
  exit 1
fi

echo "[INFO] http_code: $CODE"
echo "----- response body -----"
cat "$BODY_FILE"
echo
echo "-------------------------"

# ---- 4. 判定 ----
case "$CODE" in
  200)
    echo "[PASS] Key 有效，DeepSeek /chat/completions 调用成功 ✅"
    rm -f "$BODY_FILE"; exit 0 ;;
  401) echo "[FAIL] 401 鉴权失败：Key 无效、拼写错误或已被删除" ;;
  402) echo "[FAIL] 402 余额不足：请到 platform.deepseek.com 充值" ;;
  422) echo "[FAIL] 422 参数错误：检查 model 名称与请求体格式" ;;
  429) echo "[FAIL] 429 触发限流：稍后重试" ;;
  *)   echo "[FAIL] 请求失败，HTTP $CODE（见上方响应体）" ;;
esac
rm -f "$BODY_FILE"
exit 1
