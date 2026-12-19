import { defineConfig } from 'vite';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameLogPlugin } from './vite-plugin-game-log.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const runtimeManifest = JSON.parse(readFileSync(resolve(ROOT, 'src/config/runtime-asset-manifest.json'), 'utf8'));

function runtimeAssetCopyPlugin() {
    return {
        name: 'star-assault-runtime-assets',
        apply: 'build',
        writeBundle(outputOptions) {
            const outputRoot = resolve(ROOT, outputOptions.dir || 'dist');
            let copiedBytes = 0;
            for (const file of runtimeManifest.files) {
                const source = resolve(ROOT, file);
                const target = resolve(outputRoot, file);
                const outputRelative = relative(outputRoot, target);
                if (outputRelative.startsWith('..') || isAbsolute(outputRelative)) {
                    throw new Error(`[assets] Refusing to copy outside build output: ${file}`);
                }
                mkdirSync(dirname(target), { recursive: true });
                copyFileSync(source, target);
            }
            copiedBytes = runtimeManifest.bytes.total;
            console.log(`[assets] Copied ${runtimeManifest.files.length} allow-listed runtime files (${copiedBytes} bytes).`);
        },
    };
}

export default defineConfig({
    base: './',
    plugins: [
        gameLogPlugin(),
        runtimeAssetCopyPlugin(),
    ],
    build: {
        outDir: 'dist',
        assetsDir: '_js',
        manifest: true,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules/phaser3-rex-plugins')) return 'rex-plugins';
                    if (id.includes('node_modules/phaser')) return 'phaser';
                },
            },
        },
    },
    server: {
        open: true,
        port: 5181,
        fs: {
            strict: false, // allow serving untracked assets (portraits, nanobots, ship sprites)
        },
    },
});
