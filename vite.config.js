import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { gameLogPlugin } from './vite-plugin-game-log.js';

export default defineConfig({
    base: './',
    plugins: [
        gameLogPlugin(),
        viteStaticCopy({
            targets: [
                { src: 'assets', dest: '.' },
            ],
        }),
    ],
    build: {
        outDir: 'dist',
        assetsDir: '_js',
    },
    server: {
        open: true,
        port: 5181,
        fs: {
            strict: false, // allow serving untracked assets (portraits, nanobots, ship sprites)
        },
    },
});
