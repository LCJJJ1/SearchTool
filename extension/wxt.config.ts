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
    },
});