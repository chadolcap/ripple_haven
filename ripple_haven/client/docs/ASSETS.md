# 에셋 목록

> 이 문서는 `npm run assets`가 `public/assets/sprites.json`과 아이콘 폴더를 읽어 자동으로 만든다. 직접 고치지 말고 스크립트를 다시 실행한다.

## 교체 방법

1. 같은 파일 이름으로 PNG를 덮어쓴다. 배경은 투명해야 한다.
2. 해상도는 「게임 크기」의 2배 이상을 권장한다. 게임은 `sprites.json`의 `w`·`h` 크기로 그린다.
3. 가로세로 비율이 달라지면 게임이 가로폭을 자동 보정하고 콘솔에 경고를 낸다. 그때는 `sprites.json`의 `w`·`ax`를 고친다.
4. `ax`·`ay`는 PNG 왼쪽 위 기준 발 위치(게임 크기 단위)다. 캐릭터는 발끝, 소품은 바닥 중심에 맞춘다.
5. 왼쪽을 보는 그림이면 `"facing": "left"`를 붙인다. 낚싯대 그림은 `"tip": [x, y]`(발 기준 낚싯대 끝)도 맞춘다.
6. 직접 만든 그림에는 `"source": "custom"`을 붙인다. PNG 생성 도구(`tools/sprite-export.html`)가 덮어쓰지 않는다.
7. 꾸미기는 앞면(`decor_{id}`)과 뒷면(`decor_{id}_back`) 두 장으로 회전 4방향을 만든다. 뒷면이 없으면 앞면을 쓴다. 앞·뒤 모양이 같은 데코(해먹, `side_back`)는 뒷면 PNG 자리에 옆으로 돌린 모양을 그리고, 0·2 앞면 / 1·3 뒷면으로 좌우 반전 없이 쓴다. 앞뒤가 같은 데코(일자 울타리, `front_only`)는 뒷면 없이 앞면과 그 좌우 반전만 쓴다. 4방향이 모두 다른 데코(모서리 울타리, `four_sprites`)는 `decor_{id}`·`_r1`·`_back` 세 장을 회전 0·1·2에 쓰고, 회전 3은 `_r1`을 좌우 반전한다.

키 규칙은 `src/render/assets.ts`의 `CharacterSpriteKey` / `TileSpriteKey` / `FaceSpriteKey` / `DecorSpriteId` / `FrameSpriteKey`, 아이템 아이콘은 `ItemDef.icon_key`에 있다.

## 캐릭터 (운영자·동물 도우미) — 42개

| spriteKey | 파일 | 게임 크기 (w×h) | 발 위치 (ax, ay) | PNG 픽셀 | 출처 | 비고 |
| --- | --- | --- | --- | --- | --- | --- |
| `bear_cheer` | `characters/bear_cheer.png` | 32.8×43.2 | 16.9, 42.4 | 63×83 | 직접 제작 | 왼쪽을 봄 |
| `bear_chop_0` | `characters/bear_chop_0.png` | 41.1×46.3 | 26.3, 45.6 | 79×89 | 직접 제작 | 왼쪽을 봄 |
| `bear_chop_1` | `characters/bear_chop_1.png` | 41.1×46.3 | 26.3, 45.6 | 79×89 | 직접 제작 | 왼쪽을 봄 |
| `bear_fish` | `characters/bear_fish.png` | 36.6×43 | 27.3, 40.8 | 57×67 | 직접 제작 | 왼쪽을 봄 · 낚싯대 끝 (-23.4, -29.2) |
| `bear_idle` | `characters/bear_idle.png` | 26.6×38 | 12.8, 37.2 | 51×73 | 직접 제작 | 왼쪽을 봄 |
| `bear_inspect` | `characters/bear_inspect.png` | 41.1×46.3 | 26.3, 45.6 | 79×89 | 직접 제작 | 왼쪽을 봄 |
| `caretaker_axe_0` | `characters/caretaker_axe_0.png` | 67.6×75.9 | 41.7, 75.4 | 139×156 | 직접 제작 | 왼쪽을 봄 |
| `caretaker_axe_1` | `characters/caretaker_axe_1.png` | 67.6×75.9 | 41.7, 75.4 | 139×156 | 직접 제작 | 왼쪽을 봄 |
| `caretaker_idle` | `characters/caretaker_idle.png` | 53×72 | 27.2, 71.5 | 109×148 | 직접 제작 | 왼쪽을 봄 |
| `caretaker_net` | `characters/caretaker_net.png` | 67.6×75.9 | 41.7, 75.4 | 139×156 | 직접 제작 | 왼쪽을 봄 |
| `caretaker_rod` | `characters/caretaker_rod.png` | 67.6×75.9 | 41.7, 75.4 | 139×156 | 직접 제작 | 왼쪽을 봄 · 낚싯대 끝 (-40.9, -46.5) |
| `caretaker_walk_0` | `characters/caretaker_walk_0.png` | 53×74.9 | 27.2, 73.5 | 109×154 | 직접 제작 | 왼쪽을 봄 |
| `caretaker_walk_1` | `characters/caretaker_walk_1.png` | 53×74.9 | 27.2, 74 | 109×154 | 직접 제작 | 왼쪽을 봄 |
| `cat_cheer` | `characters/cat_cheer.png` | 31.8×38.1 | 18.2, 37.4 | 70×84 | 직접 제작 | 왼쪽을 봄 |
| `cat_idle` | `characters/cat_idle.png` | 26.8×39 | 12.7, 38.3 | 59×86 | 직접 제작 | 왼쪽을 봄 |
| `dog_cheer` | `characters/dog_cheer.png` | 29.3×36.4 | 14.7, 35.7 | 58×72 | 직접 제작 | 왼쪽을 봄 |
| `dog_fish` | `characters/dog_fish.png` | 39.8×43 | 28.6, 40.8 | 63×68 | 직접 제작 | 왼쪽을 봄 · 낚싯대 끝 (-23.4, -29.2) |
| `dog_idle` | `characters/dog_idle.png` | 24.3×35.9 | 11.7, 35.1 | 48×71 | 직접 제작 | 왼쪽을 봄 |
| `dog_inspect` | `characters/dog_inspect.png` | 39.5×35.9 | 24.9, 35.1 | 78×71 | 직접 제작 | 왼쪽을 봄 |
| `fox_cheer` | `characters/fox_cheer.png` | 28.5×39.8 | 13.4, 39 | 96×134 | 직접 제작 | 왼쪽을 봄 |
| `fox_fish` | `characters/fox_fish.png` | 33.6×43 | 21.7, 40.8 | 57×73 | 직접 제작 | 왼쪽을 봄 · 낚싯대 끝 (-23.4, -29.2) |
| `fox_idle` | `characters/fox_idle.png` | 23.8×40.1 | 9.8, 39.3 | 80×135 | 직접 제작 | 왼쪽을 봄 |
| `fox_inspect` | `characters/fox_inspect.png` | 38.6×39.8 | 23.5, 39 | 130×134 | 직접 제작 | 왼쪽을 봄 |
| `hippo_cheer` | `characters/hippo_cheer.png` | 34.6×46 | 20.5, 45.3 | 76×101 | 직접 제작 | 왼쪽을 봄 |
| `hippo_fish` | `characters/hippo_fish.png` | 39.9×46.3 | 31.3, 44.1 | 56×65 | 직접 제작 | 왼쪽을 봄 · 낚싯대 끝 (-27.7, -32.7) |
| `hippo_idle` | `characters/hippo_idle.png` | 27.3×46 | 13.2, 45.3 | 60×101 | 직접 제작 | 왼쪽을 봄 |
| `hippo_inspect` | `characters/hippo_inspect.png` | 41.9×46 | 27.8, 45.3 | 92×101 | 직접 제작 | 왼쪽을 봄 |
| `penguin_cheer` | `characters/penguin_cheer.png` | 31.2×38 | 18.7, 37.2 | 60×73 | 직접 제작 | 왼쪽을 봄 |
| `penguin_fish` | `characters/penguin_fish.png` | 32.7×34.7 | 24.1, 32.4 | 51×54 | 직접 제작 | 왼쪽을 봄 · 낚싯대 끝 (-20.9, -26) |
| `penguin_idle` | `characters/penguin_idle.png` | 25×38 | 12.5, 37.2 | 48×73 | 직접 제작 | 왼쪽을 봄 |
| `penguin_inspect` | `characters/penguin_inspect.png` | 38.5×38 | 26, 37.2 | 74×73 | 직접 제작 | 왼쪽을 봄 |
| `rabbit_cheer` | `characters/rabbit_cheer.png` | 37.2×55.1 | 19.3, 54.2 | 56×83 | 직접 제작 | 왼쪽을 봄 |
| `rabbit_fish` | `characters/rabbit_fish.png` | 42.5×52 | 32.3, 49.6 | 54×66 | 직접 제작 | 왼쪽을 봄 · 낚싯대 끝 (-29.9, -33.1) |
| `rabbit_idle` | `characters/rabbit_idle.png` | 29.2×48.5 | 14, 47.5 | 44×73 | 직접 제작 | 왼쪽을 봄 |
| `rabbit_inspect` | `characters/rabbit_inspect.png` | 47.8×59.1 | 31.2, 58.1 | 72×89 | 직접 제작 | 왼쪽을 봄 |
| `raccoon_cheer` | `characters/raccoon_cheer.png` | 29.5×38 | 10.8, 37.2 | 90×116 | 직접 제작 | 왼쪽을 봄 |
| `raccoon_idle` | `characters/raccoon_idle.png` | 25.9×38 | 10.8, 37.2 | 79×116 | 직접 제작 | 왼쪽을 봄 |
| `squirrel_cheer` | `characters/squirrel_cheer.png` | 29.7×37.1 | 13.6, 36.4 | 68×85 | 직접 제작 | 왼쪽을 봄 |
| `squirrel_fish` | `characters/squirrel_fish.png` | 37.7×40.9 | 25, 38.7 | 59×64 | 직접 제작 | 왼쪽을 봄 · 낚싯대 끝 (-22.3, -27.7) |
| `squirrel_idle` | `characters/squirrel_idle.png` | 25.3×37.1 | 11, 36.4 | 58×85 | 직접 제작 | 왼쪽을 봄 |
| `squirrel_inspect` | `characters/squirrel_inspect.png` | 38.4×37.1 | 22.3, 36.4 | 88×85 | 직접 제작 | 왼쪽을 봄 |
| `turtle_idle` | `characters/turtle_idle.png` | 60×40 | 31, 34.5 | 198×132 | 직접 제작 | 왼쪽을 봄 |

## 소품·꾸미기 — 67개

| spriteKey | 파일 | 게임 크기 (w×h) | 발 위치 (ax, ay) | PNG 픽셀 | 출처 | 비고 |
| --- | --- | --- | --- | --- | --- | --- |
| `bobber` | `props/bobber.png` | 10×10 | 5, 8 | 20×20 | 코드 생성 |  |
| `bucket` | `props/bucket.png` | 24×33 | 12, 27 | 48×66 | 코드 생성 |  |
| `bush` | `props/bush.png` | 42×35 | 21, 26 | 84×70 | 코드 생성 |  |
| `bush_flower` | `props/bush_flower.png` | 52×40.8 | 26, 33 | 79×62 | 직접 제작 |  |
| `decor_apple_tree` | `props/decor_apple_tree.png` | 54×66.5 | 27.6, 63.5 | 125×154 | 직접 제작 |  |
| `decor_apple_tree_back` | `props/decor_apple_tree_back.png` | 54×66.5 | 27.6, 63.5 | 125×154 | 직접 제작 |  |
| `decor_bait_booth` | `props/decor_bait_booth.png` | 67.5×60.5 | 34, 45 | 135×121 | 코드 생성 |  |
| `decor_bait_booth_back` | `props/decor_bait_booth_back.png` | 67×55.5 | 33.5, 39.5 | 134×111 | 코드 생성 |  |
| `decor_bench` | `props/decor_bench.png` | 60×60 | 36.9, 43.5 | 138×138 | 직접 제작 |  |
| `decor_bench_back` | `props/decor_bench_back.png` | 60×60 | 24.8, 47.6 | 138×138 | 직접 제작 |  |
| `decor_bush_small` | `props/decor_bush_small.png` | 48×38.4 | 23.6, 31 | 130×104 | 직접 제작 |  |
| `decor_bush_small_back` | `props/decor_bush_small_back.png` | 48×38.4 | 23.6, 31 | 130×104 | 직접 제작 |  |
| `decor_campfire` | `props/decor_campfire.png` | 48.4×48.4 | 24.2, 36.5 | 79×79 | 직접 제작 |  |
| `decor_campfire_flam` | `props/decor_campfire_flam.png` | 48.4×48.4 | 24.2, 36.5 | 79×79 | 직접 제작 |  |
| `decor_fence` | `props/decor_fence.png` | 50×46 | 25, 35 | 100×92 | 코드 생성 |  |
| `decor_fence_corner` | `props/decor_fence_corner.png` | 42×45.5 | 21, 28 | 84×91 | 코드 생성 |  |
| `decor_fence_corner_back` | `props/decor_fence_corner_back.png` | 43×40 | 21.5, 35 | 86×80 | 코드 생성 |  |
| `decor_fence_corner_r1` | `props/decor_fence_corner_r1.png` | 42.5×46 | 34, 35 | 85×92 | 코드 생성 |  |
| `decor_fish_statue` | `props/decor_fish_statue.png` | 48×72 | 24, 60 | 96×140 | 직접 제작 |  |
| `decor_fish_statue_back` | `props/decor_fish_statue_back.png` | 48×72 | 24, 60 | 96×140 | 직접 제작 |  |
| `decor_fish_trap` | `props/decor_fish_trap.png` | 37×31.5 | 18.5, 22 | 74×63 | 코드 생성 |  |
| `decor_fish_trap_back` | `props/decor_fish_trap_back.png` | 41.5×31 | 23, 21.5 | 83×62 | 코드 생성 |  |
| `decor_flower_bed` | `props/decor_flower_bed.png` | 51×40 | 25.5, 26.5 | 102×69 | 코드 생성 |  |
| `decor_flower_bed_back` | `props/decor_flower_bed_back.png` | 51×40 | 25.5, 26.5 | 102×69 | 코드 생성 |  |
| `decor_flower_tree` | `props/decor_flower_tree.png` | 54×66.5 | 27.6, 63.5 | 125×154 | 직접 제작 |  |
| `decor_flower_tree_back` | `props/decor_flower_tree_back.png` | 54×66.5 | 27.6, 63.5 | 125×154 | 직접 제작 |  |
| `decor_hammock` | `props/decor_hammock.png` | 70×62 | 35, 47 | 117×128 | 직접 제작 |  |
| `decor_hammock_back` | `props/decor_hammock_back.png` | 70×62 | 35, 47 | 117×128 | 직접 제작 |  |
| `decor_lantern` | `props/decor_lantern.png` | 37×50 | 11, 44 | 72×112 | 코드 생성 |  |
| `decor_lantern_back` | `props/decor_lantern_back.png` | 37×53 | 26, 47 | 72×112 | 코드 생성 |  |
| `decor_mailbox` | `props/decor_mailbox.png` | 32×53 | 13, 46 | 59×109 | 코드 생성 |  |
| `decor_mailbox_back` | `props/decor_mailbox_back.png` | 32×53 | 19, 46 | 59×114 | 코드 생성 |  |
| `decor_sandcastle` | `props/decor_sandcastle.png` | 46×49 | 23, 38 | 92×98 | 코드 생성 |  |
| `decor_sandcastle_back` | `props/decor_sandcastle_back.png` | 49.5×49 | 26.5, 38 | 99×98 | 코드 생성 |  |
| `decor_signpost` | `props/decor_signpost.png` | 34×43.5 | 17, 38 | 52×85 | 코드 생성 |  |
| `decor_signpost_back` | `props/decor_signpost_back.png` | 34×43.5 | 17, 38 | 52×85 | 코드 생성 |  |
| `decor_tent_blue` | `props/decor_tent_blue.png` | 71.5×62 | 32.5, 45 | 423×367 | 직접 제작 |  |
| `decor_tent_blue_back` | `props/decor_tent_blue_back.png` | 71.5×62 | 32.5, 45 | 423×367 | 직접 제작 |  |
| `decor_tent_orange` | `props/decor_tent_orange.png` | 71.5×62 | 32.5, 45 | 423×367 | 직접 제작 |  |
| `decor_tent_orange_back` | `props/decor_tent_orange_back.png` | 71.5×62 | 32.5, 45 | 423×367 | 직접 제작 |  |
| `decor_tent_yellow` | `props/decor_tent_yellow.png` | 71.5×62 | 32.5, 45 | 423×367 | 직접 제작 |  |
| `decor_tent_yellow_back` | `props/decor_tent_yellow_back.png` | 71.5×62 | 32.5, 45 | 423×367 | 직접 제작 |  |
| `dock` | `props/dock.png` | 66×40.5 | 33, 17 | 132×81 | 코드 생성 |  |
| `fish_shop_back` | `props/fish_shop_back.png` | 59×106 | 30, 82.5 | 118×212 | 직접 제작 |  |
| `fish_shop_front` | `props/fish_shop_front.png` | 59×68.5 | 30, 38.5 | 118×137 | 직접 제작 |  |
| `flower_pink` | `props/flower_pink.png` | 14×21 | 7, 19 | 28×42 | 코드 생성 |  |
| `flower_purple` | `props/flower_purple.png` | 14×21 | 7, 19 | 28×42 | 코드 생성 |  |
| `flower_red` | `props/flower_red.png` | 14×21 | 7, 19 | 28×42 | 코드 생성 |  |
| `flower_yellow` | `props/flower_yellow.png` | 14×21 | 7, 19 | 28×42 | 코드 생성 |  |
| `general_store_back` | `props/general_store_back.png` | 59×106 | 30, 82.5 | 118×212 | 직접 제작 |  |
| `general_store_front` | `props/general_store_front.png` | 59×68.5 | 30, 38.5 | 118×137 | 직접 제작 |  |
| `mushroom_orange` | `props/mushroom_orange.png` | 44×34.2 | 22, 29.3 | 108×84 | 직접 제작 |  |
| `mushroom_red` | `props/mushroom_red.png` | 22×23 | 11, 19 | 44×46 | 코드 생성 |  |
| `pine_dark` | `props/pine_dark.png` | 48×82.5 | 24, 73.5 | 81×117 | 코드 생성 |  |
| `pine_light` | `props/pine_light.png` | 48×82.5 | 24, 73.5 | 90×139 | 코드 생성 |  |
| `rock` | `props/rock.png` | 38×30.5 | 19, 23 | 125×104 | 코드 생성 |  |
| `shadow` | `props/shadow.png` | 34×14 | 17, 7 | 68×28 | 코드 생성 |  |
| `shell_peach` | `props/shell_peach.png` | 14×8.5 | 1, 5 | 28×17 | 코드 생성 |  |
| `shell_pink` | `props/shell_pink.png` | 14×8.5 | 1, 5 | 28×17 | 코드 생성 |  |
| `starfish` | `props/starfish.png` | 18×12 | 9, 9.5 | 36×24 | 코드 생성 |  |
| `stump` | `props/stump.png` | 24×23 | 12, 17 | 48×46 | 코드 생성 |  |
| `waterfall_0` | `props/waterfall_0.png` | 130.5×90 | 40.5, 45.5 | 261×180 | 코드 생성 |  |
| `waterfall_1` | `props/waterfall_1.png` | 131×90 | 41, 45.5 | 262×180 | 코드 생성 |  |
| `waterfall_2` | `props/waterfall_2.png` | 131×89.5 | 41, 45.5 | 262×179 | 코드 생성 |  |
| `waterfall_3` | `props/waterfall_3.png` | 131×89 | 41, 45.5 | 262×178 | 코드 생성 |  |
| `waterfall_4` | `props/waterfall_4.png` | 130.5×89.5 | 40.5, 45.5 | 261×179 | 코드 생성 |  |
| `waterfall_5` | `props/waterfall_5.png` | 130×90 | 40, 45.5 | 260×180 | 코드 생성 |  |

## 지형 타일 — 14개

| spriteKey | 파일 | 게임 크기 (w×h) | 발 위치 (ax, ay) | PNG 픽셀 | 출처 | 비고 |
| --- | --- | --- | --- | --- | --- | --- |
| `face_grass_l` | `tiles/face_grass_l.png` | 34×47 | 1, 1 | 68×94 | 코드 생성 |  |
| `face_grass_r` | `tiles/face_grass_r.png` | 34×47 | 33, 1 | 68×94 | 코드 생성 |  |
| `face_plateau_l` | `tiles/face_plateau_l.png` | 34×47 | 1, 1 | 68×94 | 코드 생성 |  |
| `face_plateau_r` | `tiles/face_plateau_r.png` | 34×47 | 33, 1 | 68×94 | 코드 생성 |  |
| `face_sand_l` | `tiles/face_sand_l.png` | 34×47 | 1, 1 | 68×94 | 코드 생성 |  |
| `face_sand_r` | `tiles/face_sand_r.png` | 34×47 | 33, 1 | 68×94 | 코드 생성 |  |
| `tile_grass_a` | `tiles/tile_grass_a.png` | 69×35 | 34.5, 17.5 | 138×70 | 코드 생성 |  |
| `tile_grass_b` | `tiles/tile_grass_b.png` | 69×35 | 34.5, 17.5 | 138×70 | 코드 생성 |  |
| `tile_plateau_a` | `tiles/tile_plateau_a.png` | 69×35 | 34.5, 17.5 | 138×70 | 코드 생성 |  |
| `tile_plateau_b` | `tiles/tile_plateau_b.png` | 69×35 | 34.5, 17.5 | 138×70 | 코드 생성 |  |
| `tile_sand_a` | `tiles/tile_sand_a.png` | 69×35 | 34.5, 17.5 | 138×70 | 코드 생성 |  |
| `tile_sand_b` | `tiles/tile_sand_b.png` | 69×35 | 34.5, 17.5 | 138×70 | 코드 생성 |  |
| `tile_water_pond` | `tiles/tile_water_pond.png` | 69×35 | 34.5, 17.5 | 138×70 | 코드 생성 |  |
| `tile_water_shallow` | `tiles/tile_water_shallow.png` | 69×35 | 34.5, 17.5 | 138×70 | 코드 생성 |  |

## 아이템 아이콘 (iconKey) — 34개

128×128 PNG, 투명 배경. 화면에서는 16~48px로 줄여 그린다.

| 키 | 파일 | PNG 픽셀 | 쓰이는 곳 |
| --- | --- | --- | --- |
| `acorn` | `icons/items/acorn.png` | 128×128 | 도토리 (`acorn`) |
| `amber` | `icons/items/amber.png` | 128×128 | 호박 보석 (`amber`) |
| `bird_nest` | `icons/items/bird_nest.png` | 128×128 | 빈 새 둥지 (`bird_nest`) |
| `butterfly` | `icons/items/butterfly.png` | 128×128 | 나비 (`butterfly`) |
| `clover` | `icons/items/clover.png` | 128×128 | 네잎클로버 (`clover`) |
| `crab` | `icons/items/crab.png` | 128×128 | 꽃게 (`crab`) |
| `crucian` | `icons/items/crucian.png` | 128×128 | 붕어 (`crucian`) |
| `crystal_pebble` | `icons/items/crystal_pebble.png` | 128×128 | 수정 조약돌 (`crystal_pebble`) |
| `feather` | `icons/items/feather.png` | 128×128 | 갈매기 깃털 (`feather`) |
| `flatfish` | `icons/items/flatfish.png` | 128×128 | 가자미 (`flatfish`) |
| `golden_carp` | `icons/items/golden_carp.png` | 128×128 | 황금잉어 (`golden_carp`) |
| `golden_ring` | `icons/items/golden_ring.png` | 128×128 | 황금 나이테 (`golden_ring`) |
| `ladybug` | `icons/items/ladybug.png` | 128×128 | 무당벌레 (`ladybug`) |
| `log` | `icons/items/log.png` | 128×128 | 통나무 (`log`) |
| `mackerel` | `icons/items/mackerel.png` | 128×128 | 고등어 (`mackerel`) |
| `minnow` | `icons/items/minnow.png` | 128×128 | 피라미 (`minnow`) |
| `mushroom` | `icons/items/mushroom.png` | 128×128 | 숲 버섯 (`mushroom`) |
| `octopus` | `icons/items/octopus.png` | 128×128 | 꼬마문어 (`octopus`) |
| `pebble` | `icons/items/pebble.png` | 128×128 | 조약돌 (`pebble`) |
| `pinecone` | `icons/items/pinecone.png` | 128×128 | 솔방울 (`pinecone`) |
| `pufferfish` | `icons/items/pufferfish.png` | 128×128 | 복어 (`pufferfish`) |
| `rainbow_mushroom` | `icons/items/rainbow_mushroom.png` | 128×128 | 무지개 버섯 (`rainbow_mushroom`) |
| `resin` | `icons/items/resin.png` | 128×128 | 송진 (`resin`) |
| `salmon` | `icons/items/salmon.png` | 128×128 | 연어 (`salmon`) |
| `shell` | `icons/items/shell.png` | 128×128 | 조개껍데기 (`shell`) |
| `shrimp` | `icons/items/shrimp.png` | 128×128 | 민물새우 (`shrimp`) |
| `snail` | `icons/items/snail.png` | 128×128 | 달팽이 (`snail`) |
| `squid` | `icons/items/squid.png` | 128×128 | 한치 (`squid`) |
| `stag_beetle` | `icons/items/stag_beetle.png` | 128×128 | 사슴벌레 (`stag_beetle`) |
| `starfish` | `icons/items/starfish.png` | 128×128 | 불가사리 (`starfish`) |
| `trout` | `icons/items/trout.png` | 128×128 | 송어 (`trout`) |
| `twig` | `icons/items/twig.png` | 128×128 | 나뭇가지 (`twig`) |
| `whale_shark` | `icons/items/whale_shark.png` | 128×128 | 고래상어 (`whale_shark`) |
| `wildflower` | `icons/items/wildflower.png` | 128×128 | 들꽃 (`wildflower`) |

## UI 아이콘 — 70개

128×128 PNG, 투명 배경. 화면에서는 16~48px로 줄여 그린다.

| 키 | 파일 | PNG 픽셀 | 쓰이는 곳 |
| --- | --- | --- | --- |
| `bag` | `icons/ui/bag.png` | 128×128 |  |
| `bonus_luck` | `icons/ui/bonus_luck.png` | 128×128 |  |
| `bonus_offline` | `icons/ui/bonus_offline.png` | 128×128 |  |
| `bonus_speed` | `icons/ui/bonus_speed.png` | 128×128 |  |
| `bonus_value` | `icons/ui/bonus_value.png` | 128×128 |  |
| `book` | `icons/ui/book.png` | 128×128 |  |
| `boost` | `icons/ui/boost.png` | 128×128 |  |
| `cancel` | `icons/ui/cancel.png` | 128×128 |  |
| `cat_owner` | `icons/ui/cat_owner.png` | 128×128 |  |
| `check` | `icons/ui/check.png` | 128×128 |  |
| `codex` | `icons/ui/codex.png` | 128×128 |  |
| `coin` | `icons/ui/coin.png` | 128×128 |  |
| `compass` | `icons/ui/compass.png` | 128×128 |  |
| `copy` | `icons/ui/copy.png` | 128×128 |  |
| `decor` | `icons/ui/decor.png` | 128×128 |  |
| `download` | `icons/ui/download.png` | 128×128 |  |
| `event_on` | `icons/ui/event_on.png` | 128×128 |  |
| `event_time` | `icons/ui/event_time.png` | 128×128 |  |
| `feed` | `icons/ui/feed.png` | 128×128 |  |
| `fish` | `icons/ui/fish.png` | 128×128 |  |
| `fish_shop` | `icons/ui/fish_shop.png` | 128×128 |  |
| `general_store` | `icons/ui/general_store.png` | 128×128 |  |
| `helper` | `icons/ui/helper.png` | 128×128 |  |
| `helper_bear` | `icons/ui/helper_bear.png` | 128×128 |  |
| `helper_dog` | `icons/ui/helper_dog.png` | 128×128 |  |
| `helper_fox` | `icons/ui/helper_fox.png` | 128×128 |  |
| `helper_hippo` | `icons/ui/helper_hippo.png` | 128×128 |  |
| `helper_penguin` | `icons/ui/helper_penguin.png` | 128×128 |  |
| `helper_rabbit` | `icons/ui/helper_rabbit.png` | 128×128 |  |
| `helper_squirrel` | `icons/ui/helper_squirrel.png` | 128×128 |  |
| `leaf` | `icons/ui/leaf.png` | 128×128 |  |
| `lock` | `icons/ui/lock.png` | 128×128 |  |
| `moon` | `icons/ui/moon.png` | 128×128 |  |
| `move` | `icons/ui/move.png` | 128×128 |  |
| `music` | `icons/ui/music.png` | 128×128 |  |
| `new` | `icons/ui/new.png` | 128×128 |  |
| `raccoon` | `icons/ui/raccoon.png` | 128×128 |  |
| `restore` | `icons/ui/restore.png` | 128×128 |  |
| `retrieve` | `icons/ui/retrieve.png` | 128×128 |  |
| `rotate` | `icons/ui/rotate.png` | 128×128 |  |
| `save` | `icons/ui/save.png` | 128×128 |  |
| `settings` | `icons/ui/settings.png` | 128×128 |  |
| `shop` | `icons/ui/shop.png` | 128×128 |  |
| `sleep` | `icons/ui/sleep.png` | 128×128 |  |
| `sound_off` | `icons/ui/sound_off.png` | 128×128 |  |
| `sound_on` | `icons/ui/sound_on.png` | 128×128 |  |
| `sparkle` | `icons/ui/sparkle.png` | 128×128 |  |
| `spot_chopping` | `icons/ui/spot_chopping.png` | 128×128 |  |
| `spot_fishing` | `icons/ui/spot_fishing.png` | 128×128 |  |
| `spot_gathering` | `icons/ui/spot_gathering.png` | 128×128 |  |
| `sprout` | `icons/ui/sprout.png` | 128×128 |  |
| `storage` | `icons/ui/storage.png` | 128×128 |  |
| `tip` | `icons/ui/tip.png` | 128×128 |  |
| `trophy` | `icons/ui/trophy.png` | 128×128 |  |
| `turtle` | `icons/ui/turtle.png` | 128×128 |  |
| `turtle_feed` | `icons/ui/turtle_feed.png` | 128×128 |  |
| `unknown` | `icons/ui/unknown.png` | 128×128 |  |
| `unlock` | `icons/ui/unlock.png` | 128×128 |  |
| `upgrade` | `icons/ui/upgrade.png` | 128×128 |  |
| `upgrade_auto` | `icons/ui/upgrade_auto.png` | 128×128 |  |
| `upgrade_axe` | `icons/ui/upgrade_axe.png` | 128×128 |  |
| `upgrade_bag` | `icons/ui/upgrade_bag.png` | 128×128 |  |
| `upgrade_haggle_fish` | `icons/ui/upgrade_haggle_fish.png` | 128×128 |  |
| `upgrade_haggle_general` | `icons/ui/upgrade_haggle_general.png` | 128×128 |  |
| `upgrade_net` | `icons/ui/upgrade_net.png` | 128×128 |  |
| `upgrade_rest` | `icons/ui/upgrade_rest.png` | 128×128 |  |
| `upgrade_rod` | `icons/ui/upgrade_rod.png` | 128×128 |  |
| `upgrade_tool` | `icons/ui/upgrade_tool.png` | 128×128 |  |
| `upgrade_value` | `icons/ui/upgrade_value.png` | 128×128 |  |
| `warning` | `icons/ui/warning.png` | 128×128 |  |
