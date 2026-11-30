# 물결 위 작은 쉼터 (Ripple Haven) — 클라이언트

2D 아이소메트릭 낚시·채집 도감 수집형 방치형 게임 — **1주차 1차 프로토타입**
(아이소메트릭 보드 + 기본 방치 루프 + 로컬 저장)

## 실행

```bash
npm install
npm run dev        # 개발 서버 (같은 네트워크의 모바일에서 http://<PC IP>:5173 접속 가능)
npm run build      # 타입 검사 + 프로덕션 빌드 → dist/
npm run preview    # 빌드 결과 미리보기
```

## 조작

| 동작 | 데스크톱 | 모바일 |
| --- | --- | --- |
| 스팟 시작 / 단축 / 수령 | 클릭 | 탭 |
| 맵 이동 | 드래그 | 한 손가락 드래그 |
| 확대·축소 | 마우스 휠 | 두 손가락 핀치 |
| 화면 맞춤 | 🧭 버튼 | 🧭 버튼 |
| 운영자 이동 | 빈 땅 클릭 | 빈 땅 탭 |

## 이미지(PNG) 교체 방법

모든 그래픽은 `public/assets/` 의 PNG 파일이다. (현재 파일들은 코드로 그려 만든 임시 그래픽)

```
public/assets/
├─ sprites.json         스프라이트별 그릴 크기·기준점(발 위치)·낚싯대 끝 좌표
├─ tiles/               tile_{grass|sand|plateau}_{a|b}, face_*_{l|r}(옆면 텍스처), tile_water_*
├─ props/               pine_*, tent_*, rock, mushroom_*, flower_*, bush*, campfire_base/flame,
│                       waterfall_0~5(프레임), dock, bobber, shadow ...
├─ characters/          caretaker_{idle|walk_0|walk_1|rod|net}, {bear|rabbit|squirrel|fox|deer}_{idle|fish|inspect|cheer}
└─ icons/
    ├─ items/{아이템id}.png    도감 아이템 아이콘 (128×128)
    └─ ui/*.png               UI 아이콘, upgrade_{id}.png, helper_{동물}.png
```

1. **같은 파일명으로 덮어쓰기**만 하면 반영된다. (새로고침)
2. 해상도는 자유 — `sprites.json` 의 `w`, `h`(보드 픽셀, 타일 1칸 = 64×32) 크기로 늘이거나 줄여 그린다.
   현재 PNG 는 2배 해상도(보드 1px = PNG 2px)로 만들어져 있다.
3. 그림의 비율이나 발 위치가 바뀌면 `sprites.json` 에서 해당 항목의 `w`, `h`, `ax`, `ay` 를 고친다.
   - `ax`, `ay` : 이미지 왼쪽 위에서 발 위치(타일에 닿는 지점)까지의 거리
   - `tip` : 낚시 포즈(`*_fish`, `caretaker_rod`)의 낚싯대 끝 좌표 — 낚싯줄이 여기서 출발
4. 캐릭터는 **오른쪽을 바라보는 그림**으로 그린다. 왼쪽은 게임에서 좌우 반전한다.
5. 캐릭터 그림에는 그림자를 넣지 않는다. 그림자는 `props/shadow.png` 를 따로 깐다. (점프해도 그림자는 바닥에 고정)
6. 옆면 텍스처(`face_*`)는 실제 높이만큼 잘려서 그려지므로 세로로 넉넉하게 그린다.
7. 누락된 이미지는 게임에서 **분홍 사각형**으로 표시되고 콘솔에 경고가 뜬다.

### 임시 PNG 다시 만들기

개발 서버 실행 중 `http://localhost:<포트>/tools/sprite-export.html` 에서 **PNG 내보내기**.
「기존 파일 건너뛰기」가 켜져 있으면 이미 있는 PNG(직접 교체한 이미지)와 그 `sprites.json` 항목은 보존되고,
새로 추가된 스프라이트만 생성된다. 원본 그림 코드는 `src/render/props.ts`, `characters.ts`, `src/tools/spriteExport.ts`.

## 폴더 구조

```
src/
├─ main.ts                 부트스트랩 · 메인 루프 · 입력 → 게임 연결 · 자동 저장
├─ config/gameConfig.ts    타일 크기, 카메라, 저장 주기, 오프라인 상한 등 전역 설정
├─ data/                   ★ 밸런스·콘텐츠 데이터 (여기만 고치면 수치 조정 가능)
│   ├─ items.ts            도감 아이템(어종·채집물) + 등급 색상
│   ├─ spots.ts            스팟 위치, 1회 소요 시간, 드롭 테이블, 해금 비용, 도우미 동물
│   ├─ upgrades.ts         업그레이드 비용·증가율·효과 수치
│   ├─ decor.ts            꾸미기 카탈로그 (비용·footprint·보너스)
│   ├─ almanac.ts          도감 수집 보상 마일스톤
│   └─ mapLayout.ts        타일 맵 문자열 + 소품 배치
├─ core/
│   ├─ types.ts            데이터 스키마 (ItemDef, SpotDef, UpgradeDef, DecorDef, SaveState ...)
│   ├─ iso.ts              월드 ↔ 보드 좌표 변환, 깊이 계산
│   ├─ camera.ts           팬 / 줌 / 화면 맞춤
│   ├─ input.ts            Pointer Events 통합 입력 (탭·드래그·핀치·휠)
│   └─ world.ts            타일 조회, 섬 범위 계산
├─ game/
│   ├─ game.ts             게임 파사드 (탭·해금·자동 배치·업그레이드, 이벤트 큐)
│   ├─ spotSystem.ts       스팟 상태 머신 IDLE → WORKING → COLLECTED
│   ├─ lootSystem.ts       가중치 확률 드롭, 아이템 지급
│   ├─ upgradeSystem.ts    레벨 → 효과 계산
│   ├─ almanacSystem.ts    도감 기록 · 수집률 · 마일스톤
│   ├─ bonusSystem.ts      꾸미기 + 도감 보너스 합산
│   ├─ decorSystem.ts      footprint 점유 · 배치 검증
│   ├─ offline.ts          오프라인 경과 보상
│   ├─ save.ts             LocalStorage 저장 / 로드 / 정규화 / 초기화
│   └─ caretaker.ts        운영자 아바타 이동
├─ render/
│   ├─ renderer.ts         3패스 렌더 (물 → 평지 → 깊이 정렬 리스트) + 피킹
│   ├─ props.ts            나무·텐트·바위·폭포·부두 등 소품
│   ├─ characters.ts       운영자 · 동물 도우미
│   ├─ markers.ts          스팟 마커 (화면 고정 크기)
│   ├─ effects.ts          플로팅 텍스트 · 파티클
│   └─ drawUtils.ts        클레이 질감 그리기 유틸
└─ ui/  hud.ts, format.ts  DOM HUD (상단 재화, 하단 메뉴, 스팟 카드, 서랍, 모달, 토스트)
```

## 좌표계

- **월드 좌표** `(x = col, y = row, z = 높이 단계)` — 타일 단위 실수
- **보드 좌표** `sx = (x − y) · 32`, `sy = (x + y) · 16 − z · 18` (2:1 타일, `iso.ts`의 `WorldToScreen` / `ScreenToWorld`)
- **화면 좌표** `Camera.BoardToView` 로 zoom/offset 적용
- **깊이 정렬** `x + y` (발 위치 기준). 고지대 블록 `c + r + 0.5`, 오브젝트 `c + r + 1`
- **피킹** 높은 지형(z=1)부터 낮은 물(z=−0.6)까지 각 높이 평면으로 역변환해 실제 높이가 일치하는 타일을 선택

## 핵심 루프

1. 스팟 탭 → `WORKING` (타임스탬프 `started_at` 기록, 진행 링 표시)
2. 진행 중 탭 → 남은 시간 15% 단축 (`tap_boost_ratio`)
3. 완료 → `COLLECTED` (획득물 미리 결정, 등급 색 링) → 탭하면 골드·도감 반영
4. **동물 도우미 업그레이드** → 자동 슬롯 확보, 스팟에 도우미 배치 시 자동 반복 + 자동 수령
5. 5초마다 / 탭 전환·종료 시 자동 저장, 재접속 시 `(현재 − last_saved_at)` 을 최대 8시간, 효율 80%로 정산

## 도감 시스템

- 아이템 정의 `data/items.ts`: `base_value`(기본 판매가), `unlock_weight`(기본 출현 가중치), `color`, `description`
  - 스팟 드롭 테이블(`data/spots.ts`)에서 `weight`를 생략하면 `unlock_weight`를 쓴다.
- 획득하면 `save.almanac[id] = { discovered, count, first_acquired_at }`에 기록된다. (`game/almanacSystem.ts`)
- 도감 모달(하단 「도감」 또는 상단 수집률 칩)
  - 탭: 전체 / 어종 / 채집물 / 수집 보상
  - 미획득 항목은 실루엣과 "???"로 보이며, 출현 장소 힌트를 보여준다.
- 수집 보상(`data/almanac.ts`): 범위별 수집률이 기준을 넘으면 보너스가 **영구 자동 적용**된다. 별도 수령은 없다.

## 꾸미기 시스템

- 카탈로그(`data/decor.ts`) 필드: `cost`, `footprint{w,h}`, `bonus_type`(speed/value/luck), `bonus_value`, `bonus_target`(all/fishing/gathering)
- 하단 「꾸미기」로 모드를 전환한다.

| 동작 | 방법 |
| --- | --- |
| 구매 | 카드의 가격 버튼. 구매하면 보관함에 들어가고 바로 배치를 시작한다 |
| 배치 | 고스트를 원하는 칸에 놓고 확정. PC는 호버 후 클릭, 모바일은 탭으로 이동한 뒤 같은 칸을 다시 탭 |
| 선택 | 배치된 꾸미기 그림을 탭 |
| 이동·회전·회수 | 선택한 뒤 버튼으로 실행 (PC: `R` 회전 / `Esc` 취소 / `Enter` 확정) |
| 판매 | 보관함에 있는 것을 구매가의 50%에 판매 |

- **고스트 색:** 초록은 배치 가능, 빨강은 불가. 짙은 빨강 칸이 실패 원인이다.
- **배치 규칙:** 맵 안이어야 하고, 물·스팟·기본 소품·다른 꾸미기와 겹치면 안 되며, 모든 칸의 높이가 같아야 한다. (`game/decorSystem.ts`)
- **회전:** 90° 회전하면 footprint의 w와 h가 바뀌고 그림이 좌우 반전된다. 그래서 데코 PNG는 한 장(`props/decor_{id}.png`)이면 된다.
- **깊이 정렬:** footprint 중심 `(col + w/2) + (row + h/2)` 기준이다. 1×1이면 기본 소품과 같은 `c + r + 1`이다.
- **보너스 합산:** 꾸미기 보너스와 도감 보너스를 스팟 종류별로 더한다(`game/bonusSystem.ts`). 상한은 `GAME_CONFIG.bonus`에서 정한다.
  - 속도: 소요 시간 ×(1 − speed)
  - 가치: 판매가 ×(1 + value)
  - 희귀: 일반 등급이 아닌 아이템의 가중치 ×(1 + luck)

## 세이브 마이그레이션 (v1 → v2)

저장 키는 그대로이고 `version`만 2가 된다. 불러올 때 `NormalizeSave`가 다음을 처리한다.
- `items` + `discovered`를 `almanac`으로 변환한다.
- `decor`를 `placed_decorations`로 옮긴다. 놓을 수 없는(겹치거나 물 위인) 데코는 `decor_inventory`로 돌려보낸다.
- 정의에 없는 아이템이나 데코 id는 버린다.
