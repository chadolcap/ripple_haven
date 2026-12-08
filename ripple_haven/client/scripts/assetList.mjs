// 에셋 목록 문서 생성 — public/assets/sprites.json 과 아이콘 폴더를 읽어 docs/ASSETS.md 를 만든다.
// 사용: npm run assets   (PNG 를 교체·추가한 뒤 다시 실행)
// 외부 패키지 없이 Node 기본 모듈만 쓴다 (PNG 크기는 파일 헤더에서 읽음).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'public', 'assets');
const OUT = join(ROOT, 'docs', 'ASSETS.md');

/** PNG 헤더(IHDR)에서 가로·세로 픽셀 */
function PngSize(path) {
  if (!existsSync(path)) {
    return null;
  }
  const buf = readFileSync(path);
  if (buf.length < 24 || buf.readUInt32BE(12) !== 0x49484452) {
    return null;
  }
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

const GROUP_TITLE = {
  characters: '캐릭터 (운영자·동물 도우미)',
  props: '소품·꾸미기',
  tiles: '지형 타일',
};

const manifest = JSON.parse(readFileSync(join(ASSETS, 'sprites.json'), 'utf-8'));
const groups = {};
for (const [id, info] of Object.entries(manifest)) {
  const folder = info.file.split('/')[0];
  (groups[folder] ??= []).push([id, info]);
}

const N = (v) => (Math.round(v * 10) / 10).toString();
const lines = [];
lines.push('# 에셋 목록');
lines.push('');
lines.push('> 이 문서는 `npm run assets`가 `public/assets/sprites.json`과 아이콘 폴더를 읽어 자동으로 만든다. 직접 고치지 말고 스크립트를 다시 실행한다.');
lines.push('');
lines.push('## 교체 방법');
lines.push('');
lines.push('1. 같은 파일 이름으로 PNG를 덮어쓴다. 배경은 투명해야 한다.');
lines.push('2. 해상도는 「게임 크기」의 2배 이상을 권장한다. 게임은 `sprites.json`의 `w`·`h` 크기로 그린다.');
lines.push('3. 가로세로 비율이 달라지면 게임이 가로폭을 자동 보정하고 콘솔에 경고를 낸다. 그때는 `sprites.json`의 `w`·`ax`를 고친다.');
lines.push('4. `ax`·`ay`는 PNG 왼쪽 위 기준 발 위치(게임 크기 단위)다. 캐릭터는 발끝, 소품은 바닥 중심에 맞춘다.');
lines.push('5. 왼쪽을 보는 그림이면 `"facing": "left"`를 붙인다. 낚싯대 그림은 `"tip": [x, y]`(발 기준 낚싯대 끝)도 맞춘다.');
lines.push('6. 직접 만든 그림에는 `"source": "custom"`을 붙인다. PNG 생성 도구(`tools/sprite-export.html`)가 덮어쓰지 않는다.');
lines.push('7. 꾸미기는 앞면(`decor_{id}`)과 뒷면(`decor_{id}_back`) 두 장으로 회전 4방향을 만든다. 뒷면이 없으면 앞면을 쓴다. 앞·뒤 모양이 같은 데코(해먹, `side_back`)는 뒷면 PNG 자리에 옆으로 돌린 모양을 그리고, 0·2 앞면 / 1·3 뒷면으로 좌우 반전 없이 쓴다. 앞뒤가 같은 데코(일자 울타리, `front_only`)는 뒷면 없이 앞면과 그 좌우 반전만 쓴다. 4방향이 모두 다른 데코(모서리 울타리, `four_sprites`)는 `decor_{id}`·`_r1`·`_back` 세 장을 회전 0·1·2에 쓰고, 회전 3은 `_r1`을 좌우 반전한다.');
lines.push('');
lines.push('키 규칙은 `src/render/assets.ts`의 `CharacterSpriteKey` / `TileSpriteKey` / `FaceSpriteKey` / `DecorSpriteId` / `FrameSpriteKey`, 아이템 아이콘은 `ItemDef.icon_key`에 있다.');
lines.push('');

let custom_count = 0;
for (const folder of Object.keys(groups).sort()) {
  const list = groups[folder].sort((a, b) => a[0].localeCompare(b[0]));
  lines.push(`## ${GROUP_TITLE[folder] ?? folder} — ${list.length}개`);
  lines.push('');
  lines.push('| spriteKey | 파일 | 게임 크기 (w×h) | 발 위치 (ax, ay) | PNG 픽셀 | 출처 | 비고 |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const [id, info] of list) {
    const png = PngSize(join(ASSETS, info.file));
    const notes = [];
    if (info.facing === 'left') {
      notes.push('왼쪽을 봄');
    }
    if (info.tip) {
      notes.push(`낚싯대 끝 (${info.tip.map(N).join(', ')})`);
    }
    if (!png) {
      notes.push('**파일 없음**');
    }
    if (info.source === 'custom') {
      custom_count++;
    }
    lines.push(`| \`${id}\` | \`${info.file}\` | ${N(info.w)}×${N(info.h)} | ${N(info.ax)}, ${N(info.ay)} | ${png ? `${png.w}×${png.h}` : '-'} | ${info.source === 'custom' ? '직접 제작' : '코드 생성'} | ${notes.join(' · ')} |`);
  }
  lines.push('');
}

// 아이콘
const items_src = readFileSync(join(ROOT, 'src', 'data', 'items.ts'), 'utf-8');
const item_names = Object.fromEntries([...items_src.matchAll(/id: '(\w+)', name: '([^']+)'[^\n]*icon_key: '(\w+)'/g)].map((m) => [m[3], `${m[2]} (\`${m[1]}\`)`]));
for (const [dir, title] of [['icons/items', '아이템 아이콘 (iconKey)'], ['icons/ui', 'UI 아이콘']]) {
  const abs = join(ASSETS, dir);
  if (!existsSync(abs)) {
    continue;
  }
  const files = readdirSync(abs).filter((f) => f.endsWith('.png')).sort();
  lines.push(`## ${title} — ${files.length}개`);
  lines.push('');
  lines.push('128×128 PNG, 투명 배경. 화면에서는 16~48px로 줄여 그린다.');
  lines.push('');
  lines.push('| 키 | 파일 | PNG 픽셀 | 쓰이는 곳 |');
  lines.push('| --- | --- | --- | --- |');
  for (const f of files) {
    const key = f.replace(/\.png$/, '');
    const png = PngSize(join(abs, f));
    lines.push(`| \`${key}\` | \`${dir}/${f}\` | ${png ? `${png.w}×${png.h}` : '-'} | ${dir === 'icons/items' ? item_names[key] ?? '' : ''} |`);
  }
  lines.push('');
}

writeFileSync(OUT, lines.join('\n'), 'utf-8');
console.log(`docs/ASSETS.md 생성 — 스프라이트 ${Object.keys(manifest).length}개 (직접 제작 ${custom_count}개)`);
