# ===================== 构建阶段 =====================
# 用官方 golang 镜像编译，确保版本与 go.mod 一致。
FROM golang:1.26-alpine AS builder

# 安装 git（go mod 拉依赖可能需要）与 ca-certificates（后续运行期要用）。
RUN apk add --no-cache git ca-certificates

WORKDIR /src

# 国内访问 proxy.golang.org 不稳定，改用 goproxy.cn 镜像拉取依赖。
ENV GOPROXY=https://goproxy.cn,direct

# 先复制 go.mod/go.sum，利用 Docker 层缓存：
# 依赖没变时，后面改代码不会重新下载依赖。
COPY server/go.mod server/go.sum ./
RUN go mod download

# 再复制源码。
COPY server/ ./

# 静态编译：CGO_ENABLED=0 让二进制不依赖 libc，可放进 distroless/alpine。
# -ldflags "-s -w" 去掉符号表和调试信息，显著缩小体积。
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server

# ===================== 运行阶段 =====================
# 用 alpine 而非 distroless：gcr.io 在国内不可达，alpine 走 docker.io 更稳定。
# 二进制已 CGO_ENABLED=0 静态编译，可运行在 alpine 上。
FROM alpine:3.21

# 运行期需要 CA 证书（调用 DeepSeek HTTPS）与时区数据（日志时间）。
RUN apk add --no-cache ca-certificates tzdata

WORKDIR /app

# 复制编译产物。
COPY --from=builder /out/server /app/server

# 复制种子数据（术语库首次启动会从它导入）。
COPY server/data/seed_terms.csv /app/data/seed_terms.csv

# 用非 root 用户运行，更安全。
RUN addgroup -S app && adduser -S app -G app && chown -R app:app /app
USER app

# 运行时工作目录 /app，程序默认读写 ./data/glossary.db。
# 用卷挂载 /app/data 可以持久化术语库。
VOLUME ["/app/data"]

# 监听端口（与 config 默认 8080 一致）。
EXPOSE 8080

ENTRYPOINT ["/app/server"]