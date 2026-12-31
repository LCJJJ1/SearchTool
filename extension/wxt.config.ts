import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';

export default defineConfig({
    vite: () => ({
        plugins: [preact()],
    }),
    manifest: {
        name: 'SearcherTool',
        description: '划词学术术语解释插件',
        permissions: ['storage'],
        // background service worker 需要向后端发起跨域 fetch，
        // MV3 要求在此显式声明主机权限，否则请求会被浏览器拦截。
        // 本地开发用 localhost；部署 HTTPS 后端后需把域名加进来。
        host_permissions: [
            'http://localhost/*',
            'http://127.0.0.1/*',
        ],
    },
});