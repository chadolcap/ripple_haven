// 단위 테스트 실행기 — 테스트 패키지 없이, 이미 설치된 Vite 로 TS 모듈을 Node 에서 불러와 실행한다.
// 사용: npm test
import { createServer } from 'vite';

const TEST_FILES = ['/src/tests/bonusSystem.test.ts', '/src/tests/decorIntegration.test.ts', '/src/tests/balance.test.ts', '/src/tests/shopEvents.test.ts', '/src/tests/helperEnergy.test.ts'];

const server = await createServer({
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
});

let passed = 0;
let failed = 0;
try {
  for (const file of TEST_FILES) {
    const mod = await server.ssrLoadModule(file);
    console.log(`\n[${file}]`);
    for (const t of mod.TESTS) {
      try {
        await t.run(); // 비동기 테스트(일정 소스 불러오기 등)도 끝날 때까지 기다린다
        passed++;
        console.log(`  ✔ ${t.name}`);
      } catch (err) {
        failed++;
        console.log(`  ✘ ${t.name}\n      ${err instanceof Error ? err.message : err}`);
      }
    }
  }
} finally {
  await server.close();
}
console.log(`\n통과 ${passed} · 실패 ${failed}`);
process.exit(failed > 0 ? 1 : 0);
