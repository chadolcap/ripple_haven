# 상점 앞·뒤판을 긴 방향(a) 길이만 줄여 1칸에 맞춘다 (PIL 만 사용)
# - 뒤판: 가운데 띠를 잘라 오른쪽을 a 방향으로 당기고, 간판·바구니는 마스크로 가운데에 다시 붙인다
# - 앞판: 진열품을 지운 빈 카운터를 두 군데(판넬 안 · 오른쪽 민무늬) 잘라 줄이고, 고른 진열품만 다시 올린다
import sys, colorsys, statistics
from collections import deque
from PIL import Image, ImageDraw

SRC, OUT = sys.argv[1], sys.argv[2]
CUT_W = 67          # 차양 줄무늬 2주기 (33.5px × 2) — 앞·뒤판 모두 이만큼 줄여 오른쪽 끝을 맞춘다
BACK_SLOPE = 0.54   # 뒤판 a 방향 기울기 (측정값)
FRONT_SLOPE = 0.57  # 앞판 a 방향 기울기 (측정값)
AV = lambda dx, s: (dx, int(round(dx * s)))

def HLS(p):
    return colorsys.rgb_to_hls(p[0] / 255, p[1] / 255, p[2] / 255)

def Lum(p):
    return 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]

def Cuts(img, cuts, slope):
    """cuts = [(x1, w), ...] (왼쪽부터). 각 띠를 잘라 내고 오른쪽을 a 방향으로 당긴다"""
    for x1, w in sorted(cuts, reverse=True):
        W, H = img.size
        dy = int(round(w * slope))
        out = Image.new('RGBA', (W - w, H), (0, 0, 0, 0))
        out.paste(img.crop((0, 0, x1, H)), (0, 0))
        out.paste(img.crop((x1 + w, dy, W, H)), (x1, 0))
        img = out
    return img

def Component(seeds, ok, W, H):
    seen = set(); q = deque()
    for s in seeds:
        if s not in seen:
            seen.add(s); q.append(s)
    while q:
        x, y = q.popleft()
        for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= n[0] < W and 0 <= n[1] < H and n not in seen and ok(n):
                seen.add(n); q.append(n)
    return seen

def Components(mask):
    left = set(mask); out = []
    while left:
        s = left.pop()
        comp = {s}; q = deque([s])
        while q:
            x, y = q.popleft()
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n in left:
                    left.remove(n); comp.add(n); q.append(n)
        out.append(comp)
    return out

def Hull(points):
    pts = sorted(set(points))
    if len(pts) < 3:
        return pts
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]

def PolyMask(poly, W, H):
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255, outline=255)
    pm = m.load()
    return {(x, y) for y in range(H) for x in range(W) if pm[x, y]}

def Paste(dst, src, mask, dx, dy):
    W, H = dst.size
    pd, ps = dst.load(), src.load()
    for (x, y) in mask:
        tx, ty = x + dx, y + dy
        if 0 <= tx < W and 0 <= ty < H:
            s = ps[x, y]; d = pd[tx, ty]
            a = s[3] / 255; da = d[3] / 255
            na = a + da * (1 - a)
            if na > 0:
                pd[tx, ty] = tuple(int((s[i] * a + d[i] * da * (1 - a)) / na) for i in range(3)) + (int(na * 255),)

# ── 뒤판 ──
def BackSignMask(img, box, kind):
    W, H = img.size; p = img.load()
    x0, y0, x1, y1 = box
    if kind == 'sign':
        # 무채색 흰·회색 간판(차양의 흰 줄은 푸른 기가 있다) → 가장 큰 덩어리의 볼록 껍질 (물고기 그림 포함)
        like = {(x, y) for y in range(y0, y1) for x in range(x0, x1)
                if p[x, y][3] > 200 and abs(p[x, y][0] - p[x, y][2]) < 9 and Lum(p[x, y]) > 175}
        big = max(Components(like), key=len)
        return PolyMask(Hull(big), W, H)
    # 바구니: 갈색·황토색 (차양 빨강·흰색과 색상이 다르다)
    like = set()
    for y in range(y0, y1):
        for x in range(x0, x1):
            q = p[x, y]
            if q[3] < 40:
                continue
            h, l, s = HLS(q)
            if 0.045 <= h <= 0.16 and s > 0.22:
                like.add((x, y))
    big = max(Components(like), key=len)
    # 테두리 반투명 픽셀까지 1px
    grow = set(big)
    for (x, y) in big:
        for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if p[n][3] > 0 and HLS(p[n])[2] > 0.12 and not (HLS(p[n])[0] < 0.035 or HLS(p[n])[0] > 0.9):
                grow.add(n)
    return grow

def CanopyCenter(img):
    """차양 윗면의 중심 = 벽·기둥(갈색)을 뺀 위쪽 불투명 픽셀의 평균 위치"""
    p = img.load(); xs = []; ys = []
    for y in range(min(110, img.height)):
        for x in range(img.width):
            q = p[x, y]
            if q[3] < 128:
                continue
            h, l, s_ = HLS(q)
            if 0.04 < h < 0.12 and s_ > 0.2 and l < 0.6:
                continue
            xs.append(x); ys.append(y)
    return sum(xs) / len(xs), sum(ys) / len(ys)

for n, box, kind in [('fish_shop', (50, 20, 116, 86), 'sign'), ('general_store', (52, 0, 122, 80), 'basket')]:
    back = Image.open(f'{SRC}/{n}_back.png').convert('RGBA')
    cut = Cuts(back, [(50, CUT_W)], BACK_SLOPE)
    mask = BackSignMask(back, box, kind)
    # 간판·바구니 중심을 차양 중심에 맞춘다 (바구니는 손잡이를 빼고 몸통 중심)
    ys_all = [y for _, y in mask]
    top = min(ys_all) + (0.35 * (max(ys_all) - min(ys_all)) if kind == 'basket' else 0)
    body = [(x, y) for (x, y) in mask if y >= top]
    mx = sum(x for x, _ in body) / len(body); my = sum(y for _, y in body) / len(body)
    cx, cy = CanopyCenter(cut)
    Paste(cut, back, mask, int(round(cx - mx)), int(round(cy - my)))
    print(n, 'canopy', round(cx, 1), round(cy, 1), 'item', round(mx, 1), round(my, 1))
    cut.save(f'{OUT}/{n}_back.png')

# ── 앞판 ──
# 두 상점 카운터는 판넬 색만 다른 같은 그림(±4) → 빈 카운터는 비어 있는 곳이 많은 생선가게 카운터로 만든다
def front_edge(x):
    """윗면의 아래 경계: x≤144 는 앞 위 모서리(a 방향), 그 오른쪽은 오른쪽 끝면과의 모서리(b 방향, 위로 올라감)"""
    if x <= 144:
        return 17 + FRONT_SLOPE * (x - 16)
    return 17 + FRONT_SLOPE * (144 - 16) - (x - 144) * 0.59

def TopLike(q):
    """카운터 윗면 색 (푸른 회색, 밝음)"""
    return q[3] >= 200 and q[2] - q[0] >= 15 and HLS(q)[2] < 0.42 and Lum(q) > 175

def CleanCounter(img):
    W, H = img.size; p = img.load()
    out = img.copy(); po = out.load()
    # 앞 위 모서리 위쪽의 윗면 색이 아닌 픽셀 + 앞면으로 걸친 진한 색(문어 다리) = 진열품
    item = set()
    for x in range(16, 172):
        e = front_edge(x)
        for y in range(H):
            q = p[x, y]
            if q[3] <= 20:
                continue
            if y <= e + 1 and not TopLike(q):
                item.add((x, y))
            elif e + 1 < y <= e + 10:
                h, l, s = HLS(q)
                if s > 0.45 and (h < 0.1 or h > 0.9):     # 앞면에 걸친 빨강·주황 (판넬 파랑은 제외)
                    item.add((x, y))
    grow = set(item)
    for (x, y) in item:
        grow.update({(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)})
    item = {(x, y) for (x, y) in grow if 0 <= x < W and 0 <= y < H and p[x, y][3] > 0}
    lines = {}
    for y in range(H):
        for x in range(16, 172):
            if (x, y) not in item and p[x, y][3] >= 200 and (TopLike(p[x, y]) or y > front_edge(x) + 1):
                lines.setdefault((int(round(y - FRONT_SLOPE * x)), y > front_edge(x) + 1), []).append((x, p[x, y]))
    for (x, y) in item:
        pts = lines.get((int(round(y - FRONT_SLOPE * x)), y > front_edge(x) + 1))
        if pts and len(pts) >= 4 and min(q[0] for q in pts) - 2 <= x <= max(q[0] for q in pts) + 2:
            po[x, y] = tuple(int(statistics.median(q[1][i] for q in pts)) for i in range(4))
        else:
            po[x, y] = (0, 0, 0, 0)
    return out

fish_front = Image.open(f'{SRC}/fish_shop_front.png').convert('RGBA')
gen_front = Image.open(f'{SRC}/general_store_front.png').convert('RGBA')
fish_clean = CleanCounter(fish_front)

# 잡화점 빈 카운터: 윗면은 생선가게 빈 카운터, 앞면(빨간 판넬·홈)은 잡화점 그림 그대로 (호박이 걸친 곳만 빈 카운터)
gen_clean = fish_clean.copy()
pg, pc, pf = gen_front.load(), gen_clean.load(), fish_clean.load()
for x in range(gen_front.width):
    for y in range(gen_front.height):
        if y > front_edge(x) + 1:
            q = pg[x, y]
            h, l, s = HLS(q)
            is_item = s > 0.45 and 0.03 < h < 0.2           # 호박·무 잎처럼 판넬(빨강)이 아닌 진한 색
            if not is_item:
                pc[x, y] = q
fish_clean.save(f'{OUT}/fish_shop_front_clean.png')
gen_clean.save(f'{OUT}/general_store_front_clean.png')

# 자르는 곳: 판넬 안 [50,95) 45px + 판넬 오른쪽 민무늬 [119,141) 22px = 67px
FRONT_CUTS = [(50, 45), (119, 22)]

def Pick(orig, clean, box, color=None, exclude=()):
    """box 안에서 빈 카운터와 다른 픽셀(= 진열품). color(h, l, s) 로 거르고, 거른 픽셀 3px 안의 다른 색(꼭지·잎)도 함께"""
    po, pc = orig.load(), clean.load()
    x0, y0, x1, y1 = box
    diff = set()
    for y in range(y0, y1):
        for x in range(x0, x1):
            if any(ex0 <= x < ex1 and ey0 <= y < ey1 for ex0, ey0, ex1, ey1 in exclude):
                continue
            a, b = po[x, y], pc[x, y]
            if a[3] > 10 and sum(abs(a[i] - b[i]) for i in range(4)) > 40:
                diff.add((x, y))
    if color is None:
        return diff
    core = {(x, y) for (x, y) in diff if color(*HLS(po[x, y]))}
    near = set()
    for (x, y) in core:
        for dx in range(-3, 4):
            for dy in range(-3, 4):
                near.add((x + dx, y + dy))
    # 주변 픽셀은 채도 있는 색(꼭지·잎·그늘)만 — 옆 진열품(무)의 흰색·회색 조각은 빼다
    return core | {pt for pt in (diff & near) if HLS(po[pt])[2] > 0.25 or pt in core}

red = lambda h, l, s: s > 0.4 and (h < 0.035 or h > 0.95)
orange = lambda h, l, s: s > 0.4 and 0.035 <= h <= 0.13

# (그림, 빈 카운터, [(box, 색 조건, 제외 영역, a 방향 dx)]) — 뒤쪽 진열품부터 붙인다
for n, orig, clean, picks in [
    ('fish_shop', fish_front, fish_clean, [
        ((80, 35, 106, 46), None, (), -45),          # 분홍 생선
        ((87, 46, 113, 59), None, (), -45),          # 남색 생선
        ((114, 48, 160, 88), None, (), -67),         # 문어
    ]),
    ('general_store', gen_front, gen_clean, [
        ((26, 0, 58, 30), None, ((51, 25, 58, 30),), 0),   # 당근 · 비트 (옆 당근 끝은 뺌)
        ((85, 32, 120, 62), red, (), -45),                 # 토마토 둘
        ((121, 52, 159, 88), orange, (), -67),             # 호박
    ]),
]:
    cut = Cuts(clean, FRONT_CUTS, FRONT_SLOPE)
    for box, color, exclude, dx in picks:
        Paste(cut, orig, Pick(orig, clean, box, color, exclude), *AV(dx, FRONT_SLOPE))
    cut.save(f'{OUT}/{n}_front.png')
