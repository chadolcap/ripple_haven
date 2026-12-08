# 통나무 벤치 앞모습(decor_bench.png) → 뒷모습(decor_bench_back.png, 회전 180도) 만들기
# 사용: python bench_back.py <앞모습.png> <뒷모습 출력.png>
# - 앞모습을 「등받이 통나무」 / 「앉는 통나무 + 앞다리」로 나눈다
# - 180도 돌리면 바닥 네 점이 가운데를 기준으로 뒤집힌다: 앞줄(앉는 통나무) ↔ 뒷줄(등받이)
#   → 등받이(뒷줄 기둥 위)는 -D 만큼 앞으로, 앞에 온 기둥은 땅까지 새로 그린다
#   → 앉는 통나무는 앞다리와 뒤 기둥 사이에 걸쳐 가운데가 벤치 중심이라 **제자리**. 그 밑 다리만 +D 만큼 뒷줄로
#     (2026-12-07 수정: 처음에는 통나무까지 +D 로 밀어 등받이 기둥과 떨어져 보였다)
import sys
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
src = Image.open(SRC).convert('RGBA')
W, H = src.size
px = src.load()

D = (22, -10)  # 앞줄 → 뒷줄 (화면 px): 앞 왼다리 바닥 (14,65) → 뒤 왼기둥 바닥 (36,55)
PAD_X = 6      # 등받이가 왼쪽으로 나가므로 캔버스를 넓힌다


def SplitY(x):
    """두 통나무 사이 틈을 지나는 선 — 위는 등받이, 아래는 앉는 통나무"""
    return 34 + (x - 40) * 0.45  # 열마다 잰 틈 한가운데 (x 20~70 에서 1px 안쪽)


def SeatTop(x):
    """앉는 통나무 윗변 (열마다 잰 값) — 그 위의 틈·등받이 그늘은 버린다"""
    # x 70 너머는 끝면이 둥글게 시작돼 윗변이 더 내려가지 않는다 (끝면 외곽선 y 50~ 을 살리고, 그 위 그늘·부스러기는 버린다)
    return min(28 + (x - 20) * 0.45, 51)


def SeatBottom(x):
    """앉는 통나무 아랫변 (열마다 잰 값: x 22→52, 44→62, 68→72) — 그 아래가 앞다리"""
    return 52 + (x - 22) * 0.44


def IsSeatLeg(x, y):
    """앉는 통나무 밑 앞다리 두 개 (왼쪽 x 5~22, 오른쪽 x 50~67)"""
    return (5 <= x <= 22 or 50 <= x <= 67) and y > SeatBottom(x)


def IsBackPost(x, y):
    """앞모습에서 보이는 뒤쪽 기둥 조각 (뒷모습에서는 새로 그린 기둥으로 바뀐다)"""
    if 25 <= x <= 40 and y < 28 + (x - 20) * 0.45:  # 두 통나무 사이로 보이는 왼쪽 기둥 (앉는 통나무 윗변 위쪽)
        return True
    if y >= SplitY(x) and x >= 79:  # 오른쪽 기둥 — 앉는 통나무 끝면은 x 72~78, 그 오른쪽 진한 세로줄이 기둥
        return True
    if x >= 70 and y >= 71:  # 앉는 통나무 오른쪽 끝 아래로 보이는 기둥 밑동
        return True
    return False


back_log = Image.new('RGBA', (W, H))
seat = Image.new('RGBA', (W, H))
bl, se = back_log.load(), seat.load()
for y in range(H):
    for x in range(W):
        p = px[x, y]
        if p[3] == 0:
            continue
        if y < SplitY(x):
            bl[x, y] = p
        elif y >= SeatTop(x) - 1 and not IsBackPost(x, y):
            se[x, y] = p

# 앉는 통나무 오른쪽 끝면: 원래 그림에서는 오른쪽 절반이 기둥에 가려져 있었다 → 반타원으로 이어 그려 둥글게 마감
END_X, END_CY, END_RY, END_RX = 78, 61, 11, 5  # 끝면 y 50~72 — 위쪽이 둥글게 좁아지도록
for y in range(END_CY - END_RY, END_CY + END_RY + 1):
    edge = se[END_X, y]
    if edge[3] == 0:
        continue
    ext = int(round(END_RX * max(0.0, 1 - ((y - END_CY) / END_RY) ** 2) ** 0.5))
    base = se[END_X - 1, y]
    for i in range(1, ext + 1):
        k = 0.82 if i == ext else 1.0  # 맨 끝 한 칸은 살짝 어둡게 (외곽)
        se[END_X + i, y] = (int(base[0] * k), int(base[1] * k), int(base[2] * k), base[3])

# 앉는 통나무 층을 통나무 / 다리로 나눈다
seat_log = Image.new('RGBA', (W, H))
seat_legs = Image.new('RGBA', (W, H))
sl, sg = seat_log.load(), seat_legs.load()
for y in range(H):
    for x in range(W):
        p = se[x, y]
        if p[3] == 0:
            continue
        if IsSeatLeg(x, y):
            sg[x, y] = p
        else:
            sl[x, y] = p

# 기둥: 앞 왼다리 몸통(밝은 윗면 아래)을 세로로 늘려 쓴다
leg = src.crop((6, 52, 22, 67))


def MakePost(height):
    body = leg.crop((0, 0, leg.width, 10)).resize((leg.width, max(1, height - 5)), Image.NEAREST)
    out = Image.new('RGBA', (leg.width, height))
    out.paste(body, (0, 0))
    foot = leg.crop((0, 10, leg.width, 15))
    out.paste(foot, (0, height - 5), foot)
    return out


OW, OH = W + PAD_X + D[0] + 4, H + 4  # 넉넉히 잡고 마지막에 잘라 낸다
out = Image.new('RGBA', (OW, OH))
ox = PAD_X
# 1) 뒷줄 다리 (+D) — 앉는 통나무가 윗부분을 가린다
out.alpha_composite(seat_legs, (ox + D[0], D[1]))
# 2) 앉는 통나무 (제자리)
out.alpha_composite(seat_log, (ox, 0))
# 3) 앞줄 기둥: 바닥 (14,65)·(58,86) 에서 등받이 통나무 아래까지
for gx, gy, top in ((14, 65, 22), (58, 86, 42)):
    post = MakePost(gy - top)
    out.alpha_composite(post, (ox + gx - post.width // 2, top))
# 4) 앞줄 등받이 통나무 (-D 만큼 앞으로)
out.alpha_composite(back_log, (ox - D[0], -D[1]))
box = out.getbbox()
out = out.crop(box)
out.save(OUT)
# 기준점 = 바닥 네 다리의 가운데 (앞모습 (47,70.5)). 180도 돌려도 가운데는 그대로라 PAD_X 만큼만 옮겨진다
GC = (47, 70.5)
ax, ay = GC[0] + PAD_X - box[0], GC[1] - box[1]
print(f'saved {OUT} size={out.size} → sprites.json: w {out.width / 2} h {out.height / 2} ax {ax / 2} ay {ay / 2}')
