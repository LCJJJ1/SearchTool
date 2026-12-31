# 部署手册

## 方式一：本地 / 内网（无 HTTPS）

1. 准备环境：Docker + Docker Compose。
2. 在 `deploy/` 下复制 `.env.example` 为 `.env`，填入 `DEEPSEEK_API_KEY`。
3. 启动：
   ```bash
   cd deploy
   docker compose up -d --build