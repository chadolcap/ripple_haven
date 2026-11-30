import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));

/**
 * 개발 서버 전용: tools/sprite-export.html 이 만든 PNG / sprites.json 을 public/assets 에 저장한다.
 * - public/assets 바깥 경로, png/json 이외 확장자는 거부
 * - skip_existing=1 이면 이미 있는 파일은 건드리지 않는다 (사용자가 교체한 이미지 보호)
 */
function SpriteExportPlugin(): Plugin {
  const assets_root = resolve(ROOT_DIR, 'public/assets');
  return {
    name: 'ripple-haven-sprite-export',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__sprite-export', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('POST only');
          return;
        }
        const url = new URL(req.url ?? '', 'http://localhost');
        const rel = url.searchParams.get('path') ?? '';
        const target = resolve(assets_root, rel);
        if (!target.startsWith(assets_root + sep) || !/\.(png|json)$/i.test(target)) {
          res.statusCode = 400;
          res.end('invalid path');
          return;
        }
        if (url.searchParams.get('skip_existing') === '1' && existsSync(target)) {
          res.end('skipped');
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, Buffer.concat(chunks));
          res.end('saved');
        });
      });
    },
  };
}

// 모바일 기기에서 같은 네트워크로 접속 테스트할 수 있도록 host 개방
export default defineConfig({
  base: './',
  plugins: [SpriteExportPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
