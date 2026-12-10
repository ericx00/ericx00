"""Dark-fantasy profile SVG generator — game-world scenes.
Aesthetic: Hollow Knight cave environments × LOTM × Shadow Slave.

Each SVG is a *scene* — layered terrain, stalactites, bioluminescent
flora, volumetric light, with info embedded in the world (carved stone,
floating runes), not UI panels.

  python tools/gen.py           -> all scenes, header uses live weather
  python tools/gen.py --sky     -> header only (hourly GitHub Action)
  python tools/gen.py --at 14   -> force Nairobi hour
  python tools/gen.py --weather clear|cloudy|rain|storm|fog
"""
import argparse, base64, json, math, random, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT  = ROOT / "assets"; OUT.mkdir(exist_ok=True)
FONT = base64.b64encode((ROOT / "tools" / "ps2p.woff2").read_bytes()).decode()
EAT  = timezone(timedelta(hours=3))
LAT, LON = -1.2864, 36.8172

# ── palette ───────────────────────────────────────────────────────────
VOID    = "#0a0b14"
CAVE1   = "#0d1020"
CAVE2   = "#10152a"
CAVE3   = "#151c35"
GROUND  = "#0e1322"
GROUND2 = "#121830"
STONE   = "#1a2040"
STONE_L = "#222b50"
SOUL    = "#7dd3fc"
BYNDR   = "#c084fc"
AMBER   = "#fbbf24"
CRIMSON = "#f87171"
EMERALD = "#34d399"
FLAME   = "#f97316"
TEAL    = "#2dd4bf"
TEXT    = "#e2e8f0"
DIM     = "#64748b"
SHADOW  = "#050810"

FONT_CSS = (
    "@font-face{font-family:'PS2P';src:url(data:font/woff2;base64,%s)"
    " format('woff2')}text{font-family:'PS2P',monospace}" % FONT
)

_gid = 0
def gid():
    global _gid; _gid += 1; return f"g{_gid}"

def esc(s):
    return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace('"',"&quot;")

# ── svg core ──────────────────────────────────────────────────────────

def svg_root(w, h, defs, body, css="", label=""):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'width="{w}" height="{h}" viewBox="0 0 {w} {h}" shape-rendering="auto" '
        f'role="img" aria-label="{esc(label)}">'
        f'<style>{FONT_CSS}{css}</style><defs>{defs}</defs>{body}</svg>'
    )

def lg(id, c1, c2, x1=0, y1=0, x2=1, y2=1, o1=1, o2=1):
    return (f'<linearGradient id="{id}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">'
            f'<stop offset="0" stop-color="{c1}" stop-opacity="{o1}"/>'
            f'<stop offset="1" stop-color="{c2}" stop-opacity="{o2}"/></linearGradient>')

def rg(id, color, io=0.5, oo=0, cx="50%", cy="50%", r="50%"):
    return (f'<radialGradient id="{id}" cx="{cx}" cy="{cy}" r="{r}">'
            f'<stop offset="0" stop-color="{color}" stop-opacity="{io}"/>'
            f'<stop offset="1" stop-color="{color}" stop-opacity="{oo}"/></radialGradient>')

PT_CSS = ("@keyframes pt{0%,100%{transform:translateY(0);opacity:0}"
          "15%,85%{opacity:1}50%{transform:translateY(-30px)}}"
          ".pt{animation:pt 8s ease-in-out infinite}")

def pts(n, xr, yr, colors, seed=42):
    rnd = random.Random(seed)
    o = []
    for _ in range(n):
        x,y = rnd.randint(*xr), rnd.randint(*yr)
        r2 = rnd.uniform(1,2.5); c = rnd.choice(colors)
        fo = rnd.uniform(.15,.4); dl = rnd.uniform(0,10); dur = rnd.uniform(5,10)
        s = f'style="animation-delay:-{dl:.1f}s;animation-duration:{dur:.1f}s"'
        o.append(f'<circle class="pt" {s} cx="{x}" cy="{y}" r="{r2*2.5:.1f}" fill="{c}" fill-opacity="{fo*.12:.3f}"/>')
        o.append(f'<circle class="pt" {s} cx="{x}" cy="{y}" r="{r2:.1f}" fill="{c}" fill-opacity="{fo:.2f}"/>')
    return "".join(o)

# ── environment building blocks ───────────────────────────────────────

def terrain(w, base_y, floor_y, seed=42, fill=GROUND):
    rnd = random.Random(seed)
    phase = rnd.uniform(0, 6.28)
    p = []
    for x in range(0, w+1, 3):
        y = base_y + 12*math.sin(x*.008+phase) + 6*math.sin(x*.023+phase*2) + rnd.uniform(-2,2)
        p.append(f"{x},{y:.1f}")
    return f'<path d="M0,{floor_y} L{" L".join(p)} L{w},{floor_y} Z" fill="{fill}"/>'

def cave_ceiling(w, base_y, seed=42, fill=CAVE1):
    rnd = random.Random(seed)
    ph = rnd.uniform(0, 6.28)
    p = []
    for x in range(0, w+1, 4):
        y = base_y + 15*math.sin(x*.006+ph) + 8*math.sin(x*.019+ph*1.7) + rnd.uniform(-3,3)
        p.append(f"{x},{y:.1f}")
    return f'<path d="M0,0 L{" L".join(p)} L{w},0 Z" fill="{fill}"/>'

def wall_left(h, max_w, seed=42, fill=CAVE1):
    rnd = random.Random(seed)
    p = [(0,0)]; y = 0
    while y < h:
        y += rnd.uniform(25, 55)
        p.append((rnd.uniform(max_w*.3, max_w), min(y, h)))
    p.append((0, h))
    d2 = "M0,0"
    for i in range(1, len(p)-1):
        px,py = p[i-1]; cx,cy = p[i]
        d2 += f" Q{(px+cx)/2:.0f},{py:.0f} {cx:.0f},{cy:.0f}"
    return f'<path d="{d2} L0,{h} Z" fill="{fill}"/>'

def wall_right(w, h, max_indent, seed=42, fill=CAVE1):
    rnd = random.Random(seed)
    p = [(w,0)]; y = 0
    while y < h:
        y += rnd.uniform(25, 55)
        p.append((w - rnd.uniform(max_indent*.3, max_indent), min(y, h)))
    p.append((w, h))
    d2 = f"M{w},0"
    for i in range(1, len(p)-1):
        px,py = p[i-1]; cx,cy = p[i]
        d2 += f" Q{(px+cx)/2:.0f},{py:.0f} {cx:.0f},{cy:.0f}"
    return f'<path d="{d2} L{w},{h} Z" fill="{fill}"/>'

def stalactite(x, y, w, h, fill=CAVE2):
    hw = w/2
    return (f'<path d="M{x-hw},{y} C{x-hw*.7:.0f},{y+h*.35:.0f} {x-hw*.15:.0f},{y+h*.75:.0f} '
            f'{x},{y+h} C{x+hw*.15:.0f},{y+h*.75:.0f} {x+hw*.7:.0f},{y+h*.35:.0f} {x+hw},{y} Z" fill="{fill}"/>')

def stalactites_row(w, y, n, seed=42, fill=CAVE2):
    rnd = random.Random(seed)
    return "".join(stalactite(rnd.randrange(10,w-10), y, rnd.uniform(8,25), rnd.uniform(20,70), fill) for _ in range(n))

def stalagmite(x, y, w, h, fill=CAVE2):
    hw = w/2
    return (f'<path d="M{x-hw},{y} C{x-hw*.7:.0f},{y-h*.35:.0f} {x-hw*.15:.0f},{y-h*.75:.0f} '
            f'{x},{y-h} C{x+hw*.15:.0f},{y-h*.75:.0f} {x+hw*.7:.0f},{y-h*.35:.0f} {x+hw},{y} Z" fill="{fill}"/>')

def mushroom(x, y, h, cap_r, color, defs):
    g = gid(); defs.append(rg(g, color, io=.25, oo=0))
    sw = cap_r * .35
    return (f'<circle cx="{x}" cy="{y-h}" r="{cap_r*3}" fill="url(#{g})"/>'
            f'<rect x="{x-sw/2:.1f}" y="{y-h:.0f}" width="{sw:.1f}" height="{h:.0f}" fill="{STONE}" rx="1"/>'
            f'<ellipse cx="{x}" cy="{y-h:.0f}" rx="{cap_r:.0f}" ry="{cap_r*.45:.0f}" fill="{color}" opacity=".7"/>'
            f'<ellipse cx="{x}" cy="{y-h:.0f}" rx="{cap_r*.6:.0f}" ry="{cap_r*.25:.0f}" fill="#fff" opacity=".15"/>')

def crystal(x, y, w, h, color, defs):
    g = gid(); defs.append(rg(g, color, io=.3, oo=0)); hw = w/2
    return (f'<circle cx="{x}" cy="{y-h*.6:.0f}" r="{w*2}" fill="url(#{g})"/>'
            f'<path d="M{x-hw},{y} L{x-hw*.3:.0f},{y-h} L{x+hw*.3:.0f},{y-h} L{x+hw},{y} Z" fill="{color}" opacity=".6"/>'
            f'<path d="M{x-hw*.3:.0f},{y-h} L{x},{y-h*1.15:.0f} L{x+hw*.3:.0f},{y-h} Z" fill="{color}" opacity=".8"/>')

def grass_tuft(x, y, h, color):
    return (f'<path d="M{x},{y} Q{x-3},{y-h} {x-1},{y-h*1.1:.0f}" stroke="{color}" stroke-width="1.5" fill="none" opacity=".4"/>'
            f'<path d="M{x},{y} Q{x+2},{y-h} {x+4},{y-h*.9:.0f}" stroke="{color}" stroke-width="1.5" fill="none" opacity=".3"/>')

def mist_layer(w, y, seed=42, color=SOUL, opacity=.04):
    rnd = random.Random(seed)
    return "".join(
        f'<ellipse cx="{rnd.randrange(0,w)}" cy="{y+rnd.uniform(-10,10):.0f}" rx="{rnd.uniform(80,200):.0f}" ry="{rnd.uniform(8,20):.0f}" fill="{color}" opacity="{opacity}"/>'
        for _ in range(5))

def light_shaft(x, y, top_w, bottom_w, h, color, opacity, defs):
    g = gid(); defs.append(lg(g, color, color, 0,0,0,1, o1=opacity, o2=0))
    tw, bw = top_w/2, bottom_w/2
    return f'<path d="M{x-tw},{y} L{x-bw},{y+h} L{x+bw},{y+h} L{x+tw},{y} Z" fill="url(#{g})"/>'

def arch_shape(cx, top_y, w, h, col_w, fill=STONE):
    l,r = cx-w/2, cx+w/2; il,ir = l+col_w, r-col_w
    ah = h*.35; iah = ah - col_w*.8
    return (f'<path d="M{l},{top_y+h} L{l},{top_y+ah} A{w/2},{ah} 0 0,1 {r},{top_y+ah} L{r},{top_y+h} '
            f'L{ir},{top_y+h} L{ir},{top_y+ah+col_w} A{(w-2*col_w)/2},{iah} 0 0,0 {il},{top_y+ah+col_w} '
            f'L{il},{top_y+h} Z" fill="{fill}"/>')

def bench_shape(x, y, w):
    h = w*.35; leg = w*.08; sh = h*.15
    return (f'<rect x="{x}" y="{y-h}" width="{w}" height="{sh}" rx="2" fill="{STONE_L}"/>'
            f'<rect x="{x}" y="{y-h-sh}" width="{w}" height="{sh*.6:.0f}" rx="1" fill="{STONE}"/>'
            f'<rect x="{x+leg}" y="{y-h+sh}" width="{leg}" height="{h-sh}" rx="1" fill="{STONE}"/>'
            f'<rect x="{x+w-leg*2}" y="{y-h+sh}" width="{leg}" height="{h-sh}" rx="1" fill="{STONE}"/>')

# ── pixel sprites ─────────────────────────────────────────────────────

def sprite(rows, px, colors, x=0, y=0):
    o = []
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch in colors:
                o.append(f'<rect x="{x+i*px}" y="{y+j*px}" width="{px}" height="{px}" fill="{colors[ch]}"/>')
    return "".join(o)

def outlined(rows, px, fill, line, x=0, y=0):
    filled = {(i,j) for j,r in enumerate(rows) for i,c in enumerate(r) if c=="#"}
    edge = {(i+di,j+dj) for i,j in filled for di in(-1,0,1) for dj in(-1,0,1)} - filled
    o = [f'<rect x="{x+i*px}" y="{y+j*px}" width="{px}" height="{px}" fill="{line}"/>' for i,j in edge]
    o += [f'<rect x="{x+i*px}" y="{y+j*px}" width="{px}" height="{px}" fill="{fill}"/>' for i,j in filled]
    return "".join(o)

def disc(cx, cy, r, px, color_fn):
    o = []
    for j in range(-r,r):
        for i in range(-r,r):
            dx,dy = i+.5, j+.5
            if dx*dx+dy*dy <= r*r:
                c = color_fn(dx, dy, math.sqrt(max(r*r-dy*dy,0)))
                if c: o.append(f'<rect x="{cx+i*px}" y="{cy+j*px}" width="{px}" height="{px}" fill="{c}"/>')
    return "".join(o)

PORTRAIT = [
    "....hhhhhhhh....","...hhhhhhhhhh...","..hhhhhhhhhhhh..",
    "..hhhffffffhhh..",".hhhffffffffhhh.",".hhfffeffefffhh.",
    ".chffggffggffhc.",".chfffffffffhhc.",".chhffffmfffhhc.",
    "..hhhffffffhhh..","..hhhhhffhhhhh..",".hhhhhhhhhhhhhh.",
    "hhhhoohhhhoohhhh","hhhhhhhkkhhhhhhh","hhhhhhkkkkhhhhhh",
    "hhhhhhhhhhhhhhhh",
]
PCOL = {"h":"#1e2240","f":"#8a5a3c","e":"#1b120c","g":SOUL,"m":"#5a3626","c":FLAME,"o":FLAME,"k":SOUL}

KNIGHT_A = [
    "..kkkkkkkk..","..kkkkkkkk..",".kkkkkkkkkk.","....kkkky...",
    "...ssssss.y.","...sswsws.y.","...ssssss...","..aaaaaaaa..",
    ".aaoaaaaoaa.",".aaoaaaaoaa.","..aaaaaaaa..","..bb....bb..",".bb......bb.",
]
KNIGHT_B = KNIGHT_A[:11] + ["...bb..bb...","...bb..bb..."]
KCOL = {"k":"#0f1220","y":AMBER,"s":"#a0a8c8","w":SOUL,"a":"#3a4466","o":FLAME,"b":"#2a2f4c"}

SLIME_A = ["....gggg....","..gggggggg..",".gggwggwggg.",".gggkggkggg.","gggggggggggg","gggggggggggg"]
SLIME_B = ["............","...gggggg...",".ggggwggwggg","gggggkggkggg","gggggggggggg","gggggggggggg"]
SCOL = {"g":BYNDR,"w":TEXT,"k":SHADOW}

COIN = [".yyy.","yyYyy","yyYyy","yyYyy",".yyy."]
CCOL = {"y":AMBER,"Y":"#fff3b0"}

PIECES = {
    "p":["..........", "....##....", "...####...", "...####...", "....##....",
         "...####...", "..######..", "..######..", ".########.", ".........."],
    "r":["..........", ".##.##.##.", ".########.", "..######..", "..######..",
         "..######..", "..######..", ".########.", ".########.", ".........."],
    "n":["..........", "....##....", "...####...", "..######..", ".#######..",
         ".##.####..", "....####..", "...#####..", "..######..", ".########."],
    "b":["....#.....", "...###....", "..##.##...", "..###.#...", "..#####...",
         "...###....", "..#####...", ".#######..", ".#######..", ".........."],
    "q":["#...##...#", ".#..##..#.", ".########.", "..######..", "...####...",
         "...####...", "..######..", ".########.", ".########.", ".........."],
    "k":["....##....", "...####...", "....##....", ".########.", ".########.",
         "..######..", "...####...", "..######..", ".########.", ".########."],
}

# ── weather ───────────────────────────────────────────────────────────

PHASES = {
    "night": ("#0a0b14","#0f1729",0.30),
    "dawn":  ("#1a1040","#3a1a3a",0.15),
    "day":   ("#1a2a5a","#2a4a8a",0.00),
    "dusk":  ("#1a0f30","#3a1a2a",0.20),
}

def phase_for(h):
    if 5<=h<7: return "dawn"
    if 7<=h<17: return "day"
    if 17<=h<19: return "dusk"
    return "night"

def moon_phase(now):
    ref = datetime(2000,1,6,18,14,tzinfo=timezone.utc)
    return ((now-ref).total_seconds()/86400/29.530588853)%1.0

def moon_name(p):
    names = ["NEW MOON","WAXING CRESCENT","FIRST QUARTER","WAXING GIBBOUS",
             "FULL MOON","WANING GIBBOUS","LAST QUARTER","WANING CRESCENT"]
    return names[int((p*8)+.5)%8]

def live_weather():
    try:
        url = f"https://api.open-meteo.com/v1/forecast?latitude={LAT}&longitude={LON}&current=weather_code,temperature_2m"
        with urllib.request.urlopen(url, timeout=10) as r:
            cur = json.load(r)["current"]
        code, temp = cur["weather_code"], round(cur["temperature_2m"])
    except Exception:
        return "clear", None
    if code>=95: return "storm",temp
    if 51<=code<=82: return "rain",temp
    if code in(45,48): return "fog",temp
    if code>=2: return "cloudy",temp
    return "clear",temp


# ══════════════════════════════════════════════════════════════════════
#  SCENE 1 — "The Forgotten Gate"
# ══════════════════════════════════════════════════════════════════════

def header(now, weather, temp):
    W, H = 960, 420
    hour = now.hour; phase = phase_for(hour)
    sky_top, sky_bot, lit = PHASES[phase]
    rnd = random.Random(7); d, b = [], []

    d.append(lg("sky", sky_top, sky_bot, 0,0,0,1))
    b.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')

    css = [PT_CSS]
    if phase != "day":
        for _ in range(40 if phase=="night" else 10):
            sx,sy = rnd.randrange(W), rnd.randrange(0,140)
            sr=rnd.uniform(.6,1.8); op=rnd.uniform(.1,.5); dl=rnd.uniform(0,5)
            b.append(f'<circle class="tw" style="animation-delay:-{dl:.1f}s" cx="{sx}" cy="{sy}" r="{sr:.1f}" fill="{rnd.choice((TEXT,SOUL,BYNDR))}" opacity="{op:.2f}"/>')
    css.append("@keyframes tw{0%,100%{opacity:.1}50%{opacity:1}}.tw{animation:tw 3s steps(3) infinite}")

    if phase == "night":
        p = moon_phase(now)
        def mcol(dx,dy,w):
            litp = dx > w*math.cos(2*math.pi*p) if p<.5 else dx < w*math.cos(2*math.pi*(p-.5))
            return ("#e8dfc0" if(int(dx+dy)%5) else "#c8b880") if litp else None
        gm=gid(); d.append(rg(gm,SOUL,io=.2,oo=0))
        b.append(f'<circle cx="860" cy="60" r="45" fill="url(#{gm})"/>')
        b.append(f'<g shape-rendering="crispEdges">{disc(860,60,7,5,mcol)}</g>')
    elif phase in ("dawn","day","dusk"):
        t = min(max((hour+now.minute/60-5.5)/13.5,0),1)
        sx,sy = 60+t*840, 200-math.sin(t*math.pi)*180
        sc = AMBER if phase=="day" else FLAME
        gs=gid(); d.append(rg(gs,sc,io=.3,oo=0))
        b.append(f'<circle cx="{sx:.0f}" cy="{sy:.0f}" r="40" fill="url(#{gs})"/>')
        b.append(f'<circle cx="{sx:.0f}" cy="{sy:.0f}" r="14" fill="{sc}" opacity=".9"/>')

    b.append(cave_ceiling(W, 0, seed=19, fill=CAVE1))
    b.append(stalactites_row(W, 0, 18, seed=20, fill=CAVE1))
    b.append(stalactites_row(W, 0, 12, seed=30, fill=CAVE2))

    gate_color, gate_op = {"clear":(SOUL,.12),"cloudy":(DIM,.06),"fog":(TEXT,.05),"rain":(SOUL,.08),"storm":(BYNDR,.06)}[weather]
    b.append(light_shaft(W/2, 0, 60, 200, H, gate_color, gate_op, d))

    b.append(f'<rect x="0" y="200" width="{W}" height="220" fill="{CAVE1}" opacity=".5"/>')

    acx, aw, ah, atop = W/2, 280, 220, 90
    ga=gid(); d.append(rg(ga,SOUL,io=.15,oo=0,r="60%"))
    b.append(f'<ellipse cx="{acx}" cy="{atop+ah*.5}" rx="{aw*.8}" ry="{ah*.7}" fill="url(#{ga})"/>')

    gl=gid(); d.append(lg(gl,sky_bot,VOID,0,0,0,1,o1=.5,o2=.1))
    il2,ir2 = acx-aw/2+35, acx+aw/2-35
    iy = atop + ah*.35 + 25
    b.append(f'<rect x="{il2}" y="{iy:.0f}" width="{ir2-il2}" height="{atop+ah-iy:.0f}" rx="4" fill="url(#{gl})"/>')

    b.append(arch_shape(acx, atop, aw, ah, 35, STONE))
    for dy2 in range(0, int(ah*.6), 18):
        b.append(f'<line x1="{acx-aw/2+5}" y1="{atop+ah*.35+10+dy2}" x2="{acx-aw/2+30}" y2="{atop+ah*.35+10+dy2}" stroke="{CAVE1}" stroke-width="1" opacity=".3"/>')
        b.append(f'<line x1="{acx+aw/2-30}" y1="{atop+ah*.35+10+dy2}" x2="{acx+aw/2-5}" y2="{atop+ah*.35+10+dy2}" stroke="{CAVE1}" stroke-width="1" opacity=".3"/>')

    b.append(f'<text x="{acx}" y="{atop+28}" font-size="28" text-anchor="middle" fill="{SHADOW}" letter-spacing="5">ERICK MUTETI</text>')
    b.append(f'<text x="{acx}" y="{atop+25}" font-size="28" text-anchor="middle" fill="{SOUL}" letter-spacing="5">ERICK MUTETI</text>')

    roles = [("FULL-STACK ENGINEER",SOUL),("BUG BOUNTY HUNTER",BYNDR),("SECURITY RESEARCHER",AMBER),("SHADOW WALKER",EMERALD),("SEQUENCE 5",FLAME)]
    css.append("@keyframes role{0%{opacity:0}2%,18%{opacity:1}20%,100%{opacity:0}}.role{opacity:0;animation:role 15s steps(1) infinite}")
    for i,(r2,c) in enumerate(roles):
        b.append(f'<text class="role" style="animation-delay:{i*3}s" x="{acx}" y="{atop+58}" font-size="11" text-anchor="middle" fill="{c}" letter-spacing="2">&gt; {esc(r2)}</text>')

    icon = {"clear":"CLEAR","cloudy":"CLOUDY","fog":"FOGGY","rain":"RAINY","storm":"STORMY"}[weather]
    extra = f" // {temp}C" if temp is not None else ""
    status = f"NAIROBI {now:%H}:00 // {phase.upper()} // {icon}{extra}"
    b.append(f'<text x="{acx}" y="{atop+80}" font-size="8" text-anchor="middle" fill="{DIM}" letter-spacing="1">{status}</text>')
    if phase=="night":
        b.append(f'<text x="{acx}" y="{atop+95}" font-size="7" text-anchor="middle" fill="{DIM}">{moon_name(moon_phase(now))}</text>')

    b.append(terrain(W, 340, H, seed=10, fill=GROUND))
    b.append(terrain(W, 348, H, seed=11, fill=GROUND2))
    b.append(wall_left(H, 160, seed=40, fill=CAVE1))
    b.append(wall_right(W, H, 150, seed=41, fill=CAVE1))

    for sx2,sw,sh in [(120,18,45),(170,12,30),(780,15,38),(830,20,52),(870,10,25)]:
        b.append(stalagmite(sx2, 345, sw, sh, CAVE2))
    for mx,mh,mr,mc in [(90,14,6,SOUL),(145,10,4,TEAL),(200,12,5,BYNDR),(750,11,5,SOUL),(810,15,7,TEAL),(880,9,4,BYNDR)]:
        b.append(mushroom(mx, 342, mh, mr, mc, d))
    b.append(crystal(60, 345, 10, 22, BYNDR, d))
    b.append(crystal(900, 348, 12, 28, SOUL, d))
    for gx in range(50, W, 40):
        if 300 < gx < 650: continue
        b.append(grass_tuft(gx+rnd.randint(-8,8), 342, rnd.uniform(6,14), EMERALD))

    css.append(
        "@keyframes walk{from{transform:translateX(-80px)}to{transform:translateX(1040px)}}"
        ".walker{animation:walk 16s linear infinite}.chaser{animation:walk 16s linear infinite;animation-delay:-1.2s}"
        "@keyframes fa{0%,49%{opacity:1}50%,100%{opacity:0}}@keyframes fb{0%,49%{opacity:0}50%,100%{opacity:1}}"
        ".fa{animation:fa .4s steps(1) infinite}.fb{animation:fb .4s steps(1) infinite}")
    kn = f'<g class="fa" shape-rendering="crispEdges">{sprite(KNIGHT_A,4,KCOL,0,290)}</g><g class="fb" shape-rendering="crispEdges">{sprite(KNIGHT_B,4,KCOL,0,290)}</g>'
    sl = f'<g class="fa" shape-rendering="crispEdges">{sprite(SLIME_A,4,SCOL,-70,316)}</g><g class="fb" shape-rendering="crispEdges">{sprite(SLIME_B,4,SCOL,-70,316)}</g>'
    b.append(f'<g class="walker">{kn}</g><g class="chaser">{sl}</g>')

    css.append("@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}.coin{animation:bob 1.2s steps(2) infinite}")
    for i,cx2 in enumerate((250,290,660,700)):
        b.append(f'<g class="coin" style="animation-delay:-{i*.2:.1f}s" shape-rendering="crispEdges">{sprite(COIN,3,CCOL,cx2,320)}</g>')

    b.append(pts(25 if phase=="night" else 10, (100,860), (100,340), [SOUL,BYNDR,TEAL], seed=99))
    b.append(mist_layer(W, 310, seed=50, color=SOUL, opacity=.03))
    b.append(mist_layer(W, 350, seed=51, color=BYNDR, opacity=.025))

    nc = {"clear":1,"cloudy":4,"fog":3,"rain":5,"storm":6}[weather]
    cc_c,cc_o = {"day":("#4a6a9a",.25),"dawn":("#5a3a5a",.3),"dusk":("#4a2a4a",.3),"night":("#1a2040",.25)}[phase]
    if weather in ("rain","storm"): cc_c,cc_o = "#3a4060",.4
    css.append("@keyframes drift{from{transform:translateX(-250px)}to{transform:translateX(1200px)}}.cloud{animation:drift linear infinite}")
    for _ in range(nc):
        cy2=rnd.randrange(15,100); dur=rnd.randrange(50,90)
        b.append(f'<g class="cloud" style="animation-duration:{dur}s;animation-delay:-{rnd.randrange(dur)}s"><ellipse cx="0" cy="{cy2}" rx="{rnd.randrange(60,100)}" ry="{rnd.randrange(12,22)}" fill="{cc_c}" opacity="{cc_o}"/></g>')

    if weather in ("rain","storm"):
        css.append("@keyframes rain{from{transform:translateY(-40px)}to{transform:translateY(440px)}}.drop{animation:rain linear infinite}")
        for _ in range(60):
            b.append(f'<line class="drop" style="animation-delay:-{rnd.random()*.7:.2f}s;animation-duration:{.4+rnd.random()*.3:.2f}s" x1="{rnd.randrange(W)}" y1="{rnd.randrange(-40,300)}" x2="{rnd.randrange(W)}" y2="{rnd.randrange(-40,300)+10}" stroke="{SOUL}" stroke-width="1" opacity=".2"/>')
    if weather=="storm":
        css.append("@keyframes flash{0%,93%,97%,100%{opacity:0}94%,96%{opacity:.4}}.flash{animation:flash 7s steps(1) infinite}")
        b.append(f'<rect class="flash" width="{W}" height="{H}" fill="#fff"/>')
    if phase=="night":
        css.append("@keyframes ff{0%,100%{opacity:.05}50%{opacity:.7}}.ff{animation:ff 3s ease-in-out infinite}")
        for _ in range(10):
            b.append(f'<circle class="ff" style="animation-delay:-{rnd.random()*3:.1f}s" cx="{rnd.randrange(80,880)}" cy="{rnd.randrange(260,350)}" r="2" fill="#d8ff6b"/>')

    b.append(stalactites_row(W, 0, 8, seed=60, fill=SHADOW))

    if phase!="night":
        css.append("@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}.blink{animation:blink 1s steps(1) infinite}")
        b.append(f'<text class="blink" x="{acx}" y="{atop+110}" font-size="9" text-anchor="middle" fill="{AMBER}">PRESS START</text>')

    return svg_root(W, H, "".join(d), "".join(b), "".join(css), f"Erick Muteti — Nairobi: {status}")


# ══════════════════════════════════════════════════════════════════════
#  SCENE 2 — "The Soul Archive"
# ══════════════════════════════════════════════════════════════════════

def status_window():
    W, H = 960, 580
    d, b = [], []

    css = (PT_CSS +
        "@keyframes fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}.bar{transform-origin:left center;animation:fill 1.6s ease-out both}"
        "@keyframes runeFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}.rune{animation:runeFloat 3s ease-in-out infinite}")

    d.append(lg("caveBg",VOID,CAVE1,0,0,0,1))
    b.append(f'<rect width="{W}" height="{H}" fill="url(#caveBg)"/>')
    b.append(cave_ceiling(W, 0, seed=100, fill=CAVE1))
    b.append(stalactites_row(W, 0, 15, seed=101, fill=CAVE2))
    b.append(wall_left(H, 100, seed=102, fill=CAVE1))
    b.append(wall_right(W, H, 100, seed=103, fill=CAVE1))
    b.append(terrain(W, 490, H, seed=104, fill=GROUND))
    b.append(terrain(W, 496, H, seed=105, fill=GROUND2))

    gl2=gid(); d.append(rg(gl2,AMBER,io=.08,oo=0))
    b.append(f'<ellipse cx="{W/2}" cy="350" rx="400" ry="250" fill="url(#{gl2})"/>')

    # stone tablet
    tx,ty,tw,th = 140, 100, 340, 380
    b.append(f'<rect x="{tx+4}" y="{ty+4}" width="{tw}" height="{th}" rx="6" fill="{SHADOW}" opacity=".3"/>')
    b.append(f'<rect x="{tx}" y="{ty}" width="{tw}" height="{th}" rx="6" fill="{STONE}"/>')
    b.append(f'<rect x="{tx}" y="{ty}" width="{tw}" height="{th}" rx="6" fill="none" stroke="{SOUL}" stroke-width="1" opacity=".25"/>')
    b.append(f'<text x="{tx+tw/2}" y="{ty+28}" font-size="11" text-anchor="middle" fill="{SOUL}" letter-spacing="3" opacity=".8">BEYONDER\'S RECORD</text>')
    b.append(f'<line x1="{tx+15}" y1="{ty+38}" x2="{tx+tw-15}" y2="{ty+38}" stroke="{SOUL}" stroke-width=".5" opacity=".3"/>')

    ppx,ppy = tx+15, ty+50
    pg=gid(); d.append(rg(pg,SOUL,io=.15,oo=0))
    b.append(f'<circle cx="{ppx+56}" cy="{ppy+56}" r="70" fill="url(#{pg})"/>')
    b.append(f'<rect x="{ppx}" y="{ppy}" width="112" height="112" rx="6" fill="{CAVE1}"/>')
    b.append(f'<g shape-rendering="crispEdges">{sprite(PORTRAIT, 7, PCOL, ppx, ppy)}</g>')

    ix = ppx+125
    for i,(lbl,val,c,fs) in enumerate([("NAME","ERICK MUTETI",TEXT,12),("CLASS","Full-Stack Engineer",SOUL,10),("PATH","Shadow Walker",BYNDR,10),("ORIGIN","Nairobi, Kenya",DIM,9)]):
        ly = ty+62+i*32
        b.append(f'<text x="{ix}" y="{ly}" font-size="7" fill="{DIM}" letter-spacing="1" opacity=".6">{lbl}</text>')
        b.append(f'<text x="{ix}" y="{ly+14}" font-size="{fs}" fill="{c}">{esc(val)}</text>')

    ry = ty+196
    b.append(f'<text x="{tx+15}" y="{ry}" font-size="7" fill="{DIM}" letter-spacing="1" opacity=".6">RANK</text>')
    for j in range(10):
        dx2 = tx+15+j*14; dy2 = ry+8
        b.append(f'<rect x="{dx2}" y="{dy2}" width="8" height="8" rx="1" transform="rotate(45,{dx2+4},{dy2+4})" fill="{AMBER if j<5 else CAVE1}" opacity="{".8" if j<5 else ".25"}"/>')
    b.append(f'<text x="{tx+170}" y="{ry+16}" font-size="9" fill="{AMBER}">Sequence 5</text>')

    b.append(f'<text x="{tx+15}" y="{ry+42}" font-size="8" fill="{SOUL}" letter-spacing="2" opacity=".7">ATTRIBUTES</text>')
    bx2,bw2 = tx+120, 180
    for i,(nm,sub,val,c) in enumerate([("STR","Backend",82,FLAME),("INT","Mathematics",93,BYNDR),("DEX","Frontend",64,SOUL),("WIS","Security",85,AMBER),("LCK","Adaptability",74,EMERALD)]):
        y = ry+56+i*28
        b.append(f'<text x="{tx+15}" y="{y+10}" font-size="9" fill="{c}">{nm}</text>')
        b.append(f'<text x="{tx+55}" y="{y+10}" font-size="7" fill="{DIM}">{sub}</text>')
        b.append(f'<rect x="{bx2}" y="{y}" width="{bw2}" height="12" rx="6" fill="{CAVE1}"/>')
        b.append(f'<rect class="bar" x="{bx2}" y="{y}" width="{max(bw2*val/100,7):.0f}" height="12" rx="6" fill="{c}"/>')
        b.append(f'<text x="{bx2+bw2+10}" y="{y+10}" font-size="8" fill="{TEXT}">{val}</text>')

    # floating runes
    rx_start, ry_start = 540, 80
    for ci,(cat,color,items) in enumerate([
        ("LANGUAGES",BYNDR,["Python","JS/TS","C","C++","Rust","Java","PHP"]),
        ("FRAMEWORKS",SOUL,["React","Node.js","Laravel","Tailwind","MySQL"]),
        ("SECURITY",AMBER,["Kali","Burp Suite","Docker","Bash"]),
        ("TOOLS",EMERALD,["Linux","Git","VS Code","GH Actions"]),
    ]):
        cy2 = ry_start+ci*115
        b.append(f'<text x="{rx_start}" y="{cy2}" font-size="8" fill="{color}" letter-spacing="2" opacity=".7">{cat}</text>')
        for ii,item in enumerate(items):
            ix2 = rx_start+(ii%4)*100; iy2 = cy2+14+(ii//4)*34
            iw = len(item)*7.5+24
            rg2=gid(); d.append(rg(rg2,color,io=.1,oo=0))
            b.append(
                f'<g class="rune" style="animation-delay:-{ci*.3+ii*.1:.1f}s">'
                f'<ellipse cx="{ix2+iw/2:.0f}" cy="{iy2+10}" rx="{iw*.7:.0f}" ry="18" fill="url(#{rg2})"/>'
                f'<rect x="{ix2}" y="{iy2}" width="{iw:.0f}" height="24" rx="4" fill="{STONE}" opacity=".8"/>'
                f'<rect x="{ix2}" y="{iy2}" width="{iw:.0f}" height="24" rx="4" fill="none" stroke="{color}" stroke-width=".8" opacity=".3"/>'
                f'<circle cx="{ix2+10}" cy="{iy2+12}" r="3" fill="{color}" opacity=".6"/>'
                f'<text x="{ix2+18}" y="{iy2+16}" font-size="8" fill="{TEXT}">{esc(item)}</text></g>')

    for mx,mh,mr,mc in [(110,16,7,SOUL),(180,11,5,TEAL),(260,13,6,BYNDR),(700,14,6,SOUL),(780,10,4,TEAL),(850,16,7,BYNDR),(550,12,5,EMERALD)]:
        b.append(mushroom(mx, 492, mh, mr, mc, d))
    b.append(crystal(130,492,10,24,BYNDR,d))
    b.append(crystal(830,492,12,30,SOUL,d))
    b.append(pts(20,(100,860),(60,480),[SOUL,BYNDR,AMBER],seed=200))
    b.append(mist_layer(W,460,seed=210,color=SOUL,opacity=.03))
    b.append(stalactites_row(W,0,6,seed=120,fill=SHADOW))

    return svg_root(W, H, "".join(d), "".join(b), css, "Soul Archive — Erick Muteti, Sequence 5 Shadow Walker")


# ══════════════════════════════════════════════════════════════════════
#  SCENE 3 — "The Descent"
# ══════════════════════════════════════════════════════════════════════

def chronicle():
    W, H = 960, 540
    d, b = [], []

    css = (PT_CSS + "@keyframes fadeIn{from{transform:translateY(6px)}to{transform:translateY(0)}}.fi{animation:fadeIn .6s ease-out both}")

    d.append(lg("desc",VOID,"#0d1025",0,0,0,1))
    b.append(f'<rect width="{W}" height="{H}" fill="url(#desc)"/>')
    b.append(cave_ceiling(W,0,seed=300,fill=CAVE1))
    b.append(stalactites_row(W,0,12,seed=301,fill=CAVE2))
    b.append(terrain(W,475,H,seed=304,fill=GROUND))

    b.append(f'<text x="{W/2}" y="42" font-size="12" text-anchor="middle" fill="{SOUL}" letter-spacing="4" opacity=".7">T H E   S E Q U E N C E   P A T H</text>')

    gl2=gid(); d.append(lg(gl2,SOUL,BYNDR,0,0,0,1,o1=.4,o2=.15))
    b.append(f'<line x1="{W/2}" y1="65" x2="{W/2}" y2="470" stroke="url(#{gl2})" stroke-width="2"/>')

    milestones = [(9,"Dreamer","First lines of code",True),(8,"Sleeper","BSc Maths & CS — Maseno University",True),
                  (7,"Awakened","ALX Software Engineering",True),(6,"Navigator","Shipped chama, rentsync, carbonlock",True),
                  (5,"Shadow Walker","HackerOne top-10 Kenya",True),(4,"Ascended","???",False),(3,"Transcendent","???",False)]

    for i,(seq,rank,desc2,achieved) in enumerate(milestones):
        left = i%2==0; cy2 = 95+i*55; mx = W/2
        nc = AMBER if achieved else CAVE2
        if achieved:
            ng=gid(); d.append(rg(ng,nc,io=.3,oo=0))
            b.append(f'<circle cx="{mx}" cy="{cy2}" r="16" fill="url(#{ng})"/>')
        b.append(f'<circle cx="{mx}" cy="{cy2}" r="6" fill="{nc}" opacity="{".9" if achieved else ".2"}"/>')
        b.append(f'<text x="{mx}" y="{cy2+4}" font-size="6" text-anchor="middle" fill="{VOID if achieved else DIM}">{seq}</text>')
        if left:
            b.append(f'<line x1="{mx-8}" y1="{cy2}" x2="{mx-25}" y2="{cy2}" stroke="{nc}" stroke-width="1" opacity=".4"/>')
        else:
            b.append(f'<line x1="{mx+8}" y1="{cy2}" x2="{mx+25}" y2="{cy2}" stroke="{nc}" stroke-width="1" opacity=".4"/>')
        cw2 = 320; cx3 = (mx-35-cw2) if left else (mx+35)
        rc = AMBER if achieved else CAVE2
        cfill = "#1e2850" if achieved else STONE
        cg=gid(); d.append(rg(cg,rc,io=.15 if achieved else 0,oo=0))
        b.append(
            f'<g class="fi" style="animation-delay:{i*.12:.2f}s">'
            f'<ellipse cx="{cx3+cw2/2:.0f}" cy="{cy2}" rx="{cw2*.6:.0f}" ry="30" fill="url(#{cg})"/>'
            f'<rect x="{cx3}" y="{cy2-21}" width="{cw2}" height="42" rx="4" fill="{cfill}"/>'
            f'<rect x="{cx3}" y="{cy2-21}" width="{cw2}" height="42" rx="4" fill="none" stroke="{rc}" stroke-width="1" opacity="{".5" if achieved else ".15"}"/>'
            f'<text x="{cx3+12}" y="{cy2-3}" font-size="10" fill="{rc}">{rank}</text>'
            f'<text x="{cx3+12}" y="{cy2+15}" font-size="7" fill="{TEXT if achieved else DIM}" opacity="{".9" if achieved else ".5"}">{esc(desc2 if achieved else "???")}</text></g>')
        if achieved and i<5:
            side = cx3-15 if left else cx3+cw2+5
            b.append(mushroom(side,cy2+21,8,4,[SOUL,TEAL,BYNDR,EMERALD,AMBER][i],d))

    b.append(wall_left(H,50,seed=302,fill=CAVE1))
    b.append(wall_right(W,H,50,seed=303,fill=CAVE1))

    b.append(pts(15,(100,860),(50,460),[SOUL,BYNDR],seed=310))
    b.append(mist_layer(W,440,seed=320,color=BYNDR,opacity=.025))
    b.append(stalactites_row(W,0,5,seed=330,fill=SHADOW))

    return svg_root(W, H, "".join(d), "".join(b), css, "The Sequence Path — career milestones")


# ══════════════════════════════════════════════════════════════════════
#  SCENE 4 — "The Strategist's Arena"
# ══════════════════════════════════════════════════════════════════════

def chess():
    fen = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR"
    S, M = 40, 24; BW = S*8; bx2 = 200; by2 = 80
    W, H = bx2*2+BW, by2+BW+80
    d, b = [], []

    css = "@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}.blink{animation:blink 1s steps(1) infinite}" + PT_CSS

    d.append(lg("arena",VOID,CAVE1,0,0,0,1))
    b.append(f'<rect width="{W}" height="{H}" fill="url(#arena)"/>')
    b.append(cave_ceiling(W,0,seed=400,fill=CAVE1))
    b.append(stalactites_row(W,0,8,seed=401,fill=CAVE2))
    b.append(wall_left(H,60,seed=402,fill=CAVE1))
    b.append(wall_right(W,H,60,seed=403,fill=CAVE1))

    for px2 in [bx2-50, bx2+BW+50]:
        b.append(f'<rect x="{px2-8}" y="60" width="16" height="{H-120}" rx="3" fill="{STONE}"/>')
        tg=gid(); d.append(rg(tg,AMBER,io=.25,oo=0))
        b.append(f'<circle cx="{px2}" cy="55" r="30" fill="url(#{tg})"/>')
        b.append(f'<circle cx="{px2}" cy="52" r="5" fill="{AMBER}" opacity=".8"/>')

    bg2=gid(); d.append(rg(bg2,SOUL,io=.08,oo=0))
    b.append(f'<ellipse cx="{bx2+BW/2}" cy="{by2+BW/2}" rx="{BW*.7}" ry="{BW*.6}" fill="url(#{bg2})"/>')
    gb2=gid(); d.append(lg(gb2,SOUL,BYNDR))
    b.append(f'<rect x="{bx2-3}" y="{by2-3}" width="{BW+6}" height="{BW+6}" rx="3" fill="none" stroke="url(#{gb2})" stroke-width="2" opacity=".3"/>')

    d.append("".join(f'<g id="{c}{k}">{outlined(rows,4,TEXT if c=="w" else AMBER,SHADOW,0,0)}</g>' for k,rows in PIECES.items() for c in "wb"))

    for r2,row in enumerate(fen.split("/")):
        f2 = 0
        for ch in row:
            n = int(ch) if ch.isdigit() else 1
            for _ in range(n):
                b.append(f'<rect x="{bx2+f2*S}" y="{by2+r2*S}" width="{S}" height="{S}" fill="{"#1a2040" if (r2+f2)%2==1 else "#252e52"}"/>')
                if not ch.isdigit():
                    b.append(f'<use href="#{"w" if ch.isupper() else "b"}{ch.lower()}" x="{bx2+f2*S}" y="{by2+r2*S}"/>')
                f2 += 1

    for i,ch in enumerate("abcdefgh"):
        b.append(f'<text x="{bx2+i*S+S/2}" y="{by2+BW+16}" font-size="8" text-anchor="middle" fill="{DIM}">{ch}</text>')
        b.append(f'<text x="{bx2-14}" y="{by2+i*S+S/2+3}" font-size="8" text-anchor="middle" fill="{DIM}">{8-i}</text>')

    b.append(f'<text class="blink" x="{W/2}" y="{H-25}" font-size="10" text-anchor="middle" fill="{AMBER}" letter-spacing="2">WHITE TO MOVE // MATE IN 1</text>')
    b.append(terrain(W,H-40,H,seed=410,fill=GROUND))
    b.append(pts(8,(50,W-50),(40,H-60),[SOUL,AMBER],seed=420))

    return svg_root(W, H, "".join(d), "".join(b), css, "Chess puzzle: white to move, mate in one")


# ══════════════════════════════════════════════════════════════════════
#  SCENE 5 — "The Save Bench"
# ══════════════════════════════════════════════════════════════════════

def footer():
    W, H = 960, 220
    d, b = [], []

    css = (PT_CSS +
        "@keyframes glow{0%,100%{opacity:.4}50%{opacity:.8}}.glow{animation:glow 3s ease-in-out infinite}"
        "@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}.blink{animation:blink 1s steps(1) infinite}"
        "@keyframes flicker{0%,100%{opacity:.7}30%{opacity:.9}60%{opacity:.5}}.flicker{animation:flicker 2s ease-in-out infinite}")

    d.append(lg("rest",VOID,CAVE1,0,0,0,1))
    b.append(f'<rect width="{W}" height="{H}" fill="url(#rest)"/>')
    b.append(cave_ceiling(W,0,seed=500,fill=CAVE1))
    b.append(stalactites_row(W,0,8,seed=501,fill=CAVE2))
    b.append(wall_left(H,120,seed=502,fill=CAVE1))
    b.append(wall_right(W,H,120,seed=503,fill=CAVE1))
    b.append(terrain(W,170,H,seed=504,fill=GROUND))
    b.append(terrain(W,176,H,seed=505,fill=GROUND2))

    lg1=gid(); d.append(rg(lg1,AMBER,io=.2,oo=0))
    b.append(f'<circle class="flicker" cx="{W/2}" cy="120" r="100" fill="url(#{lg1})"/>')
    lx = W/2
    b.append(f'<rect x="{lx-3}" y="100" width="6" height="70" rx="2" fill="{STONE}"/>')
    b.append(f'<rect x="{lx-10}" y="95" width="20" height="12" rx="3" fill="{STONE_L}"/>')
    b.append(f'<circle class="flicker" cx="{lx}" cy="92" r="4" fill="{AMBER}" opacity=".9"/>')

    b.append(bench_shape(lx-70, 170, 55))
    b.append(bench_shape(lx+15, 170, 55))
    b.append(f'<g shape-rendering="crispEdges">{sprite(KNIGHT_A, 3, KCOL, lx-20, 134)}</g>')

    b.append(f'<text x="{W/2}" y="68" font-size="14" text-anchor="middle" fill="{AMBER}" letter-spacing="3" opacity=".8">SAVE POINT REACHED</text>')
    b.append(f'<text x="{W/2}" y="88" font-size="8" text-anchor="middle" fill="{DIM}" letter-spacing="1">Your journey continues...</text>')

    for mx,mh,mr,mc in [(200,12,5,SOUL),(280,9,4,TEAL),(680,11,5,BYNDR),(760,14,6,SOUL)]:
        b.append(mushroom(mx,172,mh,mr,mc,d))

    b.append(pts(10,(150,810),(40,165),[SOUL,BYNDR,AMBER],seed=510))
    b.append(mist_layer(W,155,seed=520,color=SOUL,opacity=.03))
    b.append(f'<text class="blink" x="{W/2}" y="{H-10}" font-size="8" text-anchor="middle" fill="{SOUL}">INSERT COIN TO CONTINUE</text>')

    return svg_root(W, H, "".join(d), "".join(b), css, "Save point reached — thanks for playing")


# ── main ──────────────────────────────────────────────────────────────

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--sky", action="store_true")
    ap.add_argument("--at", type=int)
    ap.add_argument("--weather", choices=["clear","cloudy","fog","rain","storm"])
    ap.add_argument("--out", default="header")
    a = ap.parse_args()

    now = datetime.now(EAT)
    if a.at is not None: now = now.replace(hour=a.at, minute=0)
    weather, temp = (a.weather, None) if a.weather else live_weather()

    jobs = [(a.out, lambda: header(now, weather, temp))]
    if not a.sky:
        jobs += [("status", status_window), ("chronicle", chronicle), ("chess", chess), ("footer", footer)]

    for name, fn in jobs:
        _gid = 0
        content = fn()
        (OUT / f"{name}.svg").write_text(content, encoding="utf-8", newline="\n")
        print(f"wrote {name} ({(OUT / f'{name}.svg').stat().st_size // 1024} KB)")
    print(f"sky: {now:%H:%M} EAT, {phase_for(now.hour)}, {weather}, {temp}")
