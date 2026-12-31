# Makefile —— 常用开发/构建命令
# Windows 下建议用 Git Bash 或 WSL 执行 make；或用对应命令手动跑。

.PHONY: dev build test docker docker-up docker-down prod-up

# 本地跑后端（需要 server/.env 配好 Key）
dev:
	cd server && go run ./cmd/server

# 本地编译（产物在 server/bin/server）
build:
	cd server && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o bin/server ./cmd/server

# 单测
test:
	cd server && go test ./...

# 构建 Docker 镜像
docker:
	docker build -f deploy/Dockerfile -t searchertool-server:latest .

# 启动（本地/无 HTTPS）
docker-up:
	cd deploy && docker compose up -d --build

# 停止
docker-down:
	cd deploy && docker compose down

# 启动生产（带 Caddy HTTPS）
prod-up:
	cd deploy && docker compose --profile prod up -d --build