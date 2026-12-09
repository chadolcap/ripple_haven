import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/**
 * version.json 생성 — 내용은 src/config/gameConfig.ts 의 version 값 ({ "version": "0.1" })
 * 접속할 때 게임이 이 파일을 캐시 없이 받아 자기 버전과 비교하고, 다르면 캐시를 지우고 새로 불러온다.
 * - 빌드: dist/version.json 으로 내보냄
 * - 개발 서버: /version.json 요청에 바로 응답
 */
function ReadGameVersion(): string {
  const src = readFileSync(resolve(ROOT_DIR, 'src/config/gameConfig.ts'), 'utf-8');
  const m = /version:\s*'([^']+)'/.exec(src);
  return m ? m[1] : '0';
}

function VersionFilePlugin(): Plugin {
  return {
    name: 'ripple-haven-version-file',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ version: ReadGameVersion() }));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: ReadGameVersion() }) });
    },
  };
}

// 모바일 기기에서 같은 네트워크로 접속 테스트할 수 있도록 host 개방
export default defineConfig({
  base: './',
  plugins: [SpriteExportPlugin(), VersionFilePlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
