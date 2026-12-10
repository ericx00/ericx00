"""Dark fantasy profile SVG generator.
Aesthetic: Hollow Knight x Lord of the Mysteries x Shadow Slave.

  python tools/gen.py           -> all assets, header uses live Nairobi weather
  python tools/gen.py --sky     -> only the header (hourly GitHub Action)
  python tools/gen.py --at 14   -> force Nairobi hour 0-23
  python tools/gen.py --weather clear|cloudy|rain|storm|fog

Needs tools/ps2p.woff2 (Press Start 2P, OFL). Pure SVG + CSS animation —
no JS, so GitHub renders it as <img>.
"""
import argparse
import base64
import json
import math
import random
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"
OUT.mkdir(exist_ok=True)
FONT = base64.b64encode((ROOT / "tools" / "ps2p.woff2").read_bytes()).decode()
EAT = timezone(timedelta(hours=3))
LAT, LON = -1.2864, 36.8172

# ── palette ───────────────────────────────────────────────────────────
VOID    = "#0a0b14"
PANEL   = "#111827"
PANEL_L = "#1a2235"
BORDER  = "#1e293b"
SOUL    = "#7dd3fc"
BYNDR   = "#c084fc"
AMBER   = "#fbbf24"
CRIMSON = "#f87171"
EMERALD = "#34d399"
FLAME   = "#f97316"
TEXT    = "#e2e8f0"
DIM     = "#64748b"
DEEP    = "#0f172a"
SHADOW  = "#050810"

C_STR, C_INT, C_DEX, C_WIS, C_LCK = FLAME, BYNDR, SOUL, AMBER, EMERALD
C_HP, C_MP, C_XP = EMERALD, SOUL, AMBER

FONT_CSS = (
    "@font-face{font-family:'PS2P';src:url(data:font/woff2;base64,%s)"
    " format('woff2');}text{font-family:'PS2P',monospace;}" % FONT
)

_gid = 0
def gid():
    global _gid; _gid += 1; return f"g{_gid}"

def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")

# ── svg helpers ───────────────────────────────────────────────────────

def svg_root(w, h, defs, body, css="", label=""):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'width="{w}" height="{h}" viewBox="0 0 {w} {h}" shape-rendering="auto" '
        f'role="img" aria-label="{esc(label)}">'
        f'<style>{FONT_CSS}{css}</style>'
        f'<defs>{defs}</defs>{body}</svg>'
    )

def lg(id, c1, c2, x1=0, y1=0, x2=1, y2=1, o1=1, o2=1):
    return (
        f'<linearGradient id="{id}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">'
        f'<stop offset="0" stop-color="{c1}" stop-opacity="{o1}"/>'
        f'<stop offset="1" stop-color="{c2}" stop-opacity="{o2}"/>'
        f'</linearGradient>'
    )

def rg(id, color, io=0.5, oo=0):
    return (
        f'<radialGradient id="{id}" cx="50%" cy="50%" r="50%">'
        f'<stop offset="0" stop-color="{color}" stop-opacity="{io}"/>'
        f'<stop offset="1" stop-color="{color}" stop-opacity="{oo}"/>'
        f'</radialGradient>'
    )

def panel_box(x, y, w, h, rx, grad, defs_out):
    g = gid()
    defs_out.append(lg(g, grad[0], grad[1]))
    return (
        f'<rect x="{x-3}" y="{y-3}" width="{w+6}" height="{h+6}" rx="{rx+3}" '
        f'fill="none" stroke="url(#{g})" stroke-width="5" opacity="0.08"/>'
        f'<rect x="{x-1.5}" y="{y-1.5}" width="{w+3}" height="{h+3}" rx="{rx+1}" '
        f'fill="none" stroke="url(#{g})" stroke-width="2.5" opacity="0.2"/>'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{PANEL}"/>'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" '
        f'fill="none" stroke="url(#{g})" stroke-width="1.5" opacity="0.6"/>'
    )

def pbar(x, y, w, h, pct, color, track=BORDER):
    rx = h / 2
    fw = max(w * pct / 100, h)
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{track}"/>'
        f'<rect class="bar" x="{x}" y="{y}" width="{fw:.0f}" height="{h}" rx="{rx}" fill="{color}"/>'
    )

def pts(n, xr, yr, colors, seed=42):
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        x, y = rnd.randint(*xr), rnd.randint(*yr)
        r = rnd.uniform(1, 2.5)
        c = rnd.choice(colors)
        fo = rnd.uniform(0.15, 0.4)
        d = rnd.uniform(0, 10)
        dur = rnd.uniform(5, 10)
        s = f'style="animation-delay:-{d:.1f}s;animation-duration:{dur:.1f}s"'
        out.append(f'<circle class="pt" {s} cx="{x}" cy="{y}" r="{r*2.5:.1f}" fill="{c}" fill-opacity="{fo*.12:.3f}"/>')
        out.append(f'<circle class="pt" {s} cx="{x}" cy="{y}" r="{r:.1f}" fill="{c}" fill-opacity="{fo:.2f}"/>')
    return "".join(out)

PT_CSS = "@keyframes pt{0%,100%{transform:translateY(0);opacity:0}15%,85%{opacity:1}50%{transform:translateY(-25px)}}.pt{animation:pt 8s ease-in-out infinite}"

def sprite(rows, px, colors, x=0, y=0):
    out = []
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch in colors:
                out.append(f'<rect x="{x+i*px}" y="{y+j*px}" width="{px}" height="{px}" fill="{colors[ch]}"/>')
    return "".join(out)

def outlined(rows, px, fill, line, x=0, y=0):
    filled = {(i, j) for j, r in enumerate(rows) for i, c in enumerate(r) if c == "#"}
    edge = {(i+di, j+dj) for i, j in filled for di in (-1, 0, 1) for dj in (-1, 0, 1)} - filled
    out = [f'<rect x="{x+i*px}" y="{y+j*px}" width="{px}" height="{px}" fill="{line}"/>' for i, j in edge]
    out += [f'<rect x="{x+i*px}" y="{y+j*px}" width="{px}" height="{px}" fill="{fill}"/>' for i, j in filled]
    return "".join(out)

def disc(cx, cy, r, px, color_fn):
    out = []
    for j in range(-r, r):
        for i in range(-r, r):
            dx, dy = i + 0.5, j + 0.5
            if dx*dx + dy*dy <= r*r:
                c = color_fn(dx, dy, math.sqrt(max(r*r - dy*dy, 0)))
                if c:
                    out.append(f'<rect x="{cx+i*px}" y="{cy+j*px}" width="{px}" height="{px}" fill="{c}"/>')
    return "".join(out)

# ── pixel sprites ─────────────────────────────────────────────────────

PORTRAIT = [
    "....hhhhhhhh....", "...hhhhhhhhhh...", "..hhhhhhhhhhhh..",
    "..hhhffffffhhh..", ".hhhffffffffhhh.", ".hhfffeffefffhh.",
    ".chffggffggffhc.", ".chfffffffffhhc.", ".chhffffmfffhhc.",
    "..hhhffffffhhh..", "..hhhhhffhhhhh..", ".hhhhhhhhhhhhhh.",
    "hhhhoohhhhoohhhh", "hhhhhhhkkhhhhhhh", "hhhhhhkkkkhhhhhh",
    "hhhhhhhhhhhhhhhh",
]
PCOL = {"h": "#1e2240", "f": "#8a5a3c", "e": "#1b120c", "g": SOUL,
        "m": "#5a3626", "c": FLAME, "o": FLAME, "k": SOUL}

KNIGHT_A = [
    "..kkkkkkkk..", ".kkkkkkkkkk.", "....kkkky...", "...ssssss.y.",
    "...sswsws.y.", "...ssssss...", "..aaaaaaaa..", ".aaoaaaaoaa.",
    ".aaoaaaaoaa.", "..aaaaaaaa..", "..bb....bb..", ".bb......bb.",
]
KNIGHT_B = KNIGHT_A[:10] + ["...bb..bb...", "...bb..bb..."]
KCOL = {"k": "#0f1220", "y": AMBER, "s": "#a0a8c8", "w": SOUL, "a": "#3a4466", "o": FLAME, "b": "#2a2f4c"}

SLIME_A = ["....gggg....", "..gggggggg..", ".gggwggwggg.", ".gggkggkggg.", "gggggggggggg", "gggggggggggg"]
SLIME_B = ["............", "...gggggg...", ".ggggwggwggg", "gggggkggkggg", "gggggggggggg", "gggggggggggg"]
SCOL = {"g": BYNDR, "w": TEXT, "k": SHADOW}

COIN = [".yyy.", "yyYyy", "yyYyy", "yyYyy", ".yyy."]
CCOL = {"y": AMBER, "Y": "#fff3b0"}

PIECES = {
    "p": ["..........", "....##....", "...####...", "...####...", "....##....",
          "...####...", "..######..", "..######..", ".########.", ".........."],
    "r": ["..........", ".##.##.##.", ".########.", "..######..", "..######..",
          "..######..", "..######..", ".########.", ".########.", ".........."],
    "n": ["..........", "....##....", "...####...", "..######..", ".#######..",
          ".##.####..", "....####..", "...#####..", "..######..", ".########."],
    "b": ["....#.....", "...###....", "..##.##...", "..###.#...", "..#####...",
          "...###....", "..#####...", ".#######..", ".#######..", ".........."],
    "q": ["#...##...#", ".#..##..#.", ".########.", "..######..", "...####...",
          "...####...", "..######..", ".########.", ".########.", ".........."],
    "k": ["....##....", "...####...", "....##....", ".########.", ".########.",
          "..######..", "...####...", "..######..", ".########.", ".########."],
}

# ── weather ───────────────────────────────────────────────────────────

PHASES = {
    "night": ("#0a0b14", "#0f1729", "#0d1220", 0.30, ("#161b2e", "#121828")),
    "dawn":  ("#1a1040", "#3a1a3a", "#1a1030", 0.15, ("#221530", "#1c1228")),
    "day":   ("#1a2a5a", "#2a4a8a", "#1a2550", 0.00, ("#1a2a3a", "#162435")),
    "dusk":  ("#1a0f30", "#3a1a2a", "#18102a", 0.20, ("#221828", "#1c1424")),
}

def phase_for(h):
    if 5 <= h < 7: return "dawn"
    if 7 <= h < 17: return "day"
    if 17 <= h < 19: return "dusk"
    return "night"

def moon_phase(now):
    ref = datetime(2000, 1, 6, 18, 14, tzinfo=timezone.utc)
    return ((now - ref).total_seconds() / 86400 / 29.530588853) % 1.0

def moon_name(p):
    names = ["NEW MOON", "WAXING CRESCENT", "FIRST QUARTER", "WAXING GIBBOUS",
             "FULL MOON", "WANING GIBBOUS", "LAST QUARTER", "WANING CRESCENT"]
    return names[int((p * 8) + 0.5) % 8]

def live_weather():
    try:
        url = f"https://api.open-meteo.com/v1/forecast?latitude={LAT}&longitude={LON}&current=weather_code,temperature_2m"
        with urllib.request.urlopen(url, timeout=10) as r:
            cur = json.load(r)["current"]
        code, temp = cur["weather_code"], round(cur["temperature_2m"])
    except Exception:
        return "clear", None
    if code >= 95: return "storm", temp
    if 51 <= code <= 82: return "rain", temp
    if code in (45, 48): return "fog", temp
    if code >= 2: return "cloudy", temp
    return "clear", temp

# ── 1. HEADER — "The Void Above" ─────────────────────────────────────

def header(now, weather, temp):
    W, H = 960, 340
    hour = now.hour
    phase = phase_for(hour)
    top, bottom, bld, lit, ground = PHASES[phase]
    rnd = random.Random(7)

    d, b = [], []  # defs, body

    # sky gradient
    d.append(lg("sky", top, bottom, 0, 0, 0, 1))
    b.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')

    # stars
    css_parts = [PT_CSS]
    if phase != "day":
        n = 55 if phase == "night" else 14
        for _ in range(n):
            x, y = rnd.randrange(W), rnd.randrange(0, 200)
            r = rnd.uniform(0.8, 2.0)
            op = rnd.uniform(0.15, 0.6)
            delay = rnd.uniform(0, 5)
            css_parts.append("")
            g = gid()
            d.append(rg(g, TEXT, io=op, oo=0))
            b.append(f'<circle cx="{x}" cy="{y}" r="{r*3:.1f}" fill="url(#{g})" opacity="{op*.3:.2f}"/>')
            b.append(
                f'<circle class="tw" style="animation-delay:-{delay:.1f}s" '
                f'cx="{x}" cy="{y}" r="{r:.1f}" fill="{rnd.choice((TEXT, SOUL, BYNDR))}" opacity="{op:.2f}"/>'
            )
    css_parts.append("@keyframes tw{0%,100%{opacity:.15}50%{opacity:1}}.tw{animation:tw 3s steps(3) infinite}")

    # moon / sun
    if phase == "night":
        p = moon_phase(now)
        def mcol(dx, dy, w):
            litp = dx > w * math.cos(2 * math.pi * p) if p < 0.5 else dx < w * math.cos(2 * math.pi * (p - 0.5))
            return ("#e8dfc0" if (int(dx + dy) % 5) else "#c8b880") if litp else None
        g = gid()
        d.append(rg(g, SOUL, io=0.25, oo=0))
        b.append(f'<circle cx="880" cy="64" r="50" fill="url(#{g})"/>')
        b.append(f'<g shape-rendering="crispEdges">{disc(880, 64, 7, 6, mcol)}</g>')
        # shooting star
        b.append(
            '<g class="shoot"><circle cx="760" cy="40" r="2" fill="#fff"/>'
            '<circle cx="765" cy="37" r="1.5" fill="#fff" opacity=".5"/>'
            '<circle cx="770" cy="34" r="1" fill="#fff" opacity=".25"/></g>'
        )
        css_parts.append(
            "@keyframes shoot{0%,88%{transform:translate(0,0);opacity:0}89%{opacity:1}"
            "96%{transform:translate(-260px,130px);opacity:0}100%{opacity:0}}.shoot{animation:shoot 9s linear infinite}"
        )
    else:
        t = min(max((hour + now.minute / 60 - 5.5) / 13.5, 0), 1)
        sx, sy = 60 + t * 840, 236 - math.sin(t * math.pi) * 212
        sc = AMBER if phase == "day" else FLAME
        g = gid()
        d.append(rg(g, sc, io=0.3, oo=0))
        b.append(f'<circle cx="{sx:.0f}" cy="{sy:.0f}" r="45" fill="url(#{g})"/>')
        b.append(f'<circle cx="{sx:.0f}" cy="{sy:.0f}" r="18" fill="{sc}" opacity="0.9"/>')
        b.append(f'<circle cx="{sx:.0f}" cy="{sy:.0f}" r="12" fill="#fff3b0" opacity="0.6"/>')

    # clouds (organic shapes via ellipses)
    nc = {"clear": 1, "cloudy": 5, "fog": 4, "rain": 6, "storm": 7}[weather]
    cc = {
        "day": ("#4a6a9a", 0.3), "dawn": ("#5a3a5a", 0.35),
        "dusk": ("#4a2a4a", 0.35), "night": ("#1a2040", 0.3),
    }[phase]
    if weather in ("rain", "storm"):
        cc = ("#3a4060", 0.5)
    css_parts.append("@keyframes drift{from{transform:translateX(-250px)}to{transform:translateX(1200px)}}.cloud{animation:drift linear infinite}")
    for i in range(nc):
        cy = rnd.randrange(20, 120)
        dur = rnd.randrange(50, 90)
        b.append(
            f'<g class="cloud" style="animation-duration:{dur}s;animation-delay:-{rnd.randrange(dur)}s">'
            f'<ellipse cx="0" cy="{cy}" rx="{rnd.randrange(60,100)}" ry="{rnd.randrange(14,24)}" fill="{cc[0]}" opacity="{cc[1]}"/>'
            f'<ellipse cx="{rnd.randrange(-20,20)}" cy="{cy-rnd.randrange(8,16)}" rx="{rnd.randrange(30,60)}" ry="{rnd.randrange(10,18)}" fill="{cc[0]}" opacity="{cc[1]*0.8}"/>'
            f'</g>'
        )

    # rain
    if weather in ("rain", "storm"):
        css_parts.append("@keyframes rain{from{transform:translateY(-40px)}to{transform:translateY(360px)}}.drop{animation:rain linear infinite}")
        for _ in range(70):
            b.append(
                f'<line class="drop" style="animation-delay:-{rnd.random()*0.7:.2f}s;animation-duration:{0.5+rnd.random()*0.4:.2f}s" '
                f'x1="{rnd.randrange(W)}" y1="{rnd.randrange(-40,300)}" '
                f'x2="{rnd.randrange(W)}" y2="{rnd.randrange(-40,300)+12}" '
                f'stroke="{SOUL}" stroke-width="1" opacity="0.25"/>'
            )
    if weather == "storm":
        css_parts.append("@keyframes flash{0%,93%,97%,100%{opacity:0}94%,96%{opacity:.5}}.flash{animation:flash 7s steps(1) infinite}")
        b.append(f'<rect class="flash" width="{W}" height="{H}" fill="#ffffff"/>')

    # skyline
    x = 0
    while x < W:
        bw, bh = rnd.randrange(28, 65), rnd.randrange(25, 90)
        ty = 290 - bh
        b.append(f'<rect x="{x}" y="{ty}" width="{bw}" height="{bh}" fill="{bld}"/>')
        for wx in range(x + 5, x + bw - 5, 9):
            for wy in range(ty + 7, 282, 11):
                r = rnd.random()
                if r < lit:
                    g2 = gid()
                    d.append(rg(g2, AMBER, io=0.5, oo=0))
                    b.append(f'<circle cx="{wx+2}" cy="{wy+2}" r="6" fill="url(#{g2})"/>')
                    b.append(f'<rect x="{wx}" y="{wy}" width="4" height="4" fill="{AMBER}" opacity="0.7" rx="0.5"/>')
                elif phase == "day" and r < 0.2:
                    b.append(f'<rect x="{wx}" y="{wy}" width="4" height="4" fill="{SOUL}" opacity="0.15" rx="0.5"/>')
        x += bw + rnd.randrange(0, 6)

    # ground
    b.append(f'<rect x="0" y="286" width="{W}" height="54" fill="{ground[0]}"/>')
    b.append(f'<rect x="0" y="286" width="{W}" height="3" fill="{SOUL}" opacity="0.15"/>')

    # floating particles
    b.append(pts(20 if phase == "night" else 8, (0, W), (200, 290), [SOUL, BYNDR], seed=99))

    # fireflies at night
    if phase == "night":
        css_parts.append("@keyframes ff{0%,100%{opacity:.08}50%{opacity:.7}}.ff{animation:ff 3s ease-in-out infinite}")
        for _ in range(8):
            b.append(
                f'<circle class="ff" style="animation-delay:-{rnd.random()*3:.1f}s" '
                f'cx="{rnd.randrange(W)}" cy="{rnd.randrange(240,290)}" r="2" fill="#d8ff6b"/>'
            )

    # coins
    css_parts.append("@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}.coin{animation:bob 1.2s steps(2) infinite}")
    for i, cx in enumerate((160, 200, 240, 700, 740, 780)):
        b.append(f'<g class="coin" style="animation-delay:-{i*0.2:.1f}s" shape-rendering="crispEdges">{sprite(COIN, 3, CCOL, cx, 254)}</g>')

    # walking characters
    css_parts.append(
        "@keyframes walk{from{transform:translateX(-80px)}to{transform:translateX(1040px)}}"
        ".walker{animation:walk 14s linear infinite}.chaser{animation:walk 14s linear infinite;animation-delay:-1.1s}"
        "@keyframes fa{0%,49%{opacity:1}50%,100%{opacity:0}}@keyframes fb{0%,49%{opacity:0}50%,100%{opacity:1}}"
        ".fa{animation:fa .4s steps(1) infinite}.fb{animation:fb .4s steps(1) infinite}"
    )
    kn = f'<g class="fa" shape-rendering="crispEdges">{sprite(KNIGHT_A, 4, KCOL, 0, 246)}</g><g class="fb" shape-rendering="crispEdges">{sprite(KNIGHT_B, 4, KCOL, 0, 246)}</g>'
    sl = f'<g class="fa" shape-rendering="crispEdges">{sprite(SLIME_A, 4, SCOL, -70, 268)}</g><g class="fb" shape-rendering="crispEdges">{sprite(SLIME_B, 4, SCOL, -70, 268)}</g>'
    b.append(f'<g class="walker">{kn}</g><g class="chaser">{sl}</g>')

    # text panel (dark glass, centered)
    b.append(panel_box(170, 56, 620, 196, 14, (SOUL, BYNDR), d))

    # name
    b.append(f'<text x="480" y="118" font-size="40" text-anchor="middle" fill="{SHADOW}" letter-spacing="6">ERICK MUTETI</text>')
    b.append(f'<text x="480" y="114" font-size="40" text-anchor="middle" fill="{SOUL}" letter-spacing="6">ERICK MUTETI</text>')

    # rotating roles
    roles = [
        ("FULL-STACK ENGINEER", SOUL), ("BUG BOUNTY HUNTER", BYNDR),
        ("SECURITY RESEARCHER", AMBER), ("SHADOW WALKER", EMERALD), ("SEQUENCE 5", FLAME),
    ]
    css_parts.append("@keyframes role{0%{opacity:0}2%,18%{opacity:1}20%,100%{opacity:0}}.role{opacity:0;animation:role 15s steps(1) infinite}")
    for i, (r, c) in enumerate(roles):
        b.append(
            f'<text class="role" style="animation-delay:{i*3}s" x="480" y="162" font-size="16" '
            f'text-anchor="middle" fill="{c}" letter-spacing="3">&gt; {esc(r)}</text>'
        )

    # status line
    icon = {"clear": "CLEAR", "cloudy": "CLOUDY", "fog": "FOGGY", "rain": "RAINY", "storm": "STORMY"}[weather]
    extra = f" // {temp}C" if temp is not None else ""
    status = f"NAIROBI {now:%H}:00 // {phase.upper()} // {icon}{extra}"
    b.append(f'<text x="480" y="198" font-size="10" text-anchor="middle" fill="{DIM}" letter-spacing="1">{status}</text>')

    if phase == "night":
        b.append(f'<text x="480" y="222" font-size="9" text-anchor="middle" fill="{DIM}">{moon_name(moon_phase(now))}</text>')
    else:
        css_parts.append("@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}.blink{animation:blink 1s steps(1) infinite}")
        b.append(f'<text class="blink" x="480" y="224" font-size="10" text-anchor="middle" fill="{AMBER}">PRESS START</text>')

    # border
    b.append(f'<rect x="1" y="1" width="{W-2}" height="{H-2}" fill="none" stroke="{BORDER}" stroke-width="2" rx="4"/>')

    return svg_root(W, H, "".join(d), "".join(b), "".join(css_parts),
                    f"Erick Muteti — Nairobi: {status}")


# ── 2. STATUS WINDOW — "Beyonder's Record" ───────────────────────────

def status_window():
    W, H = 700, 780
    PX, PY, PW, PH = 12, 12, 676, 756
    d, b = [], []

    css = (
        "@keyframes fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}"
        ".bar{transform-origin:left center;animation:fill 1.6s ease-out both}"
        "@keyframes gp{0%,100%{stroke-opacity:.4}50%{stroke-opacity:.85}}"
        ".gp{animation:gp 3s ease-in-out infinite}"
        "@keyframes shimmer{0%{transform:translateX(-700px)}100%{transform:translateX(700px)}}"
        ".shimmer{animation:shimmer 6s linear infinite}"
        + PT_CSS
    )

    # background + particles
    b.append(f'<rect width="{W}" height="{H}" fill="{VOID}"/>')
    b.append(pts(12, (0, W), (0, H), [SOUL, BYNDR], seed=55))

    # main panel
    b.append(panel_box(PX, PY, PW, PH, 14, (SOUL, BYNDR), d))

    # shimmer sweep
    b.append(
        f'<clipPath id="panelClip"><rect x="{PX}" y="{PY}" width="{PW}" height="{PH}" rx="14"/></clipPath>'
        f'<rect class="shimmer" x="{PX}" y="{PY}" width="120" height="{PH}" '
        f'fill="{TEXT}" opacity="0.03" clip-path="url(#panelClip)" transform="skewX(-20)"/>'
    )

    # header text
    b.append(f'<text x="{W/2}" y="52" font-size="14" text-anchor="middle" fill="{SOUL}" letter-spacing="6">S T A T U S   W I N D O W</text>')
    b.append(f'<line x1="30" y1="62" x2="670" y2="62" stroke="{BORDER}" stroke-width="1"/>')

    # portrait frame
    px, py, ps = 36, 78, 9
    frame_w, frame_h = 16 * ps + 8, 16 * ps + 8
    g_frame = gid()
    d.append(rg(g_frame, SOUL, io=0.2, oo=0))
    b.append(f'<circle cx="{px + frame_w/2}" cy="{py + frame_h/2}" r="{frame_w*0.7:.0f}" fill="url(#{g_frame})"/>')
    b.append(f'<rect x="{px}" y="{py}" width="{frame_w}" height="{frame_h}" rx="8" fill="{DEEP}"/>')
    b.append(f'<rect x="{px}" y="{py}" width="{frame_w}" height="{frame_h}" rx="8" fill="none" stroke="{SOUL}" stroke-width="1.5" opacity="0.5"/>')
    b.append(f'<g shape-rendering="crispEdges">{sprite(PORTRAIT, ps, PCOL, px + 4, py + 4)}</g>')

    # identity text
    ix = px + frame_w + 24
    labels = [
        ("NAME", "ERICK MUTETI", TEXT, 14),
        ("CLASS", "Full-Stack Engineer", SOUL, 12),
        ("PATH", "Shadow Walker", BYNDR, 12),
        ("ORIGIN", "Nairobi, Kenya", DIM, 11),
    ]
    for i, (lbl, val, c, fs) in enumerate(labels):
        ly = 100 + i * 38
        b.append(f'<text x="{ix}" y="{ly}" font-size="9" fill="{DIM}" letter-spacing="2">{lbl}</text>')
        b.append(f'<text x="{ix}" y="{ly + 18}" font-size="{fs}" fill="{c}">{esc(val)}</text>')

    # rank diamonds
    ry = 254
    b.append(f'<text x="{ix}" y="{ry}" font-size="9" fill="{DIM}" letter-spacing="2">RANK</text>')
    for j in range(10):
        dx = ix + j * 16
        dy = ry + 10
        filled = j < 5  # Sequence 5 = 5 achieved
        color = AMBER if filled else BORDER
        op = "0.9" if filled else "0.3"
        b.append(f'<rect x="{dx}" y="{dy}" width="9" height="9" rx="1.5" transform="rotate(45,{dx+4.5},{dy+4.5})" fill="{color}" opacity="{op}"/>')
    b.append(f'<text x="{ix + 180}" y="{ry + 20}" font-size="10" fill="{AMBER}">Sequence 5</text>')

    # divider + CORE ATTRIBUTES
    ay = 300
    b.append(f'<line x1="30" y1="{ay-10}" x2="670" y2="{ay-10}" stroke="{BORDER}" stroke-width="1"/>')
    b.append(f'<text x="30" y="{ay+8}" font-size="10" fill="{SOUL}" letter-spacing="3">CORE ATTRIBUTES</text>')

    attrs = [
        ("STR", "Backend", 82, C_STR),
        ("INT", "Mathematics", 93, C_INT),
        ("DEX", "Frontend", 64, C_DEX),
        ("WIS", "Security", 85, C_WIS),
        ("LCK", "Adaptability", 74, C_LCK),
    ]
    bar_x, bar_w = 230, 340
    for i, (name, sub, val, color) in enumerate(attrs):
        y = ay + 30 + i * 38
        b.append(f'<text x="36" y="{y+11}" font-size="12" fill="{color}">{name}</text>')
        b.append(f'<text x="90" y="{y+11}" font-size="9" fill="{DIM}">{sub}</text>')
        b.append(pbar(bar_x, y, bar_w, 14, val, color))
        b.append(f'<text x="{bar_x + bar_w + 14}" y="{y+11}" font-size="11" fill="{TEXT}">{val}</text>')

    # divider + ABILITIES
    aby = ay + 30 + 5 * 38 + 16
    b.append(f'<line x1="30" y1="{aby}" x2="670" y2="{aby}" stroke="{BORDER}" stroke-width="1"/>')
    b.append(f'<text x="30" y="{aby+22}" font-size="10" fill="{SOUL}" letter-spacing="3">ABILITIES</text>')

    ability_lines = [
        "Python  //  JS / TS  //  C  //  C++  //  Rust  //  Java  //  PHP",
        "React  //  Node.js  //  Laravel  //  Tailwind  //  MySQL",
        "Kali  //  Burp Suite  //  Docker  //  Linux  //  Git",
    ]
    for i, line in enumerate(ability_lines):
        b.append(f'<text x="36" y="{aby + 44 + i * 22}" font-size="9" fill="{TEXT}" letter-spacing="1">{esc(line)}</text>')

    # divider + VITALS
    vy = aby + 44 + 3 * 22 + 10
    b.append(f'<line x1="30" y1="{vy}" x2="670" y2="{vy}" stroke="{BORDER}" stroke-width="1"/>')
    b.append(f'<text x="30" y="{vy+20}" font-size="10" fill="{SOUL}" letter-spacing="3">VITALS</text>')

    vitals = [("HP", 100, C_HP), ("MP", 82, C_MP), ("XP", 72, C_XP)]
    for i, (name, val, color) in enumerate(vitals):
        y = vy + 34 + i * 32
        b.append(f'<text x="36" y="{y+10}" font-size="11" fill="{color}">{name}</text>')
        b.append(pbar(80, y, 440, 12, val, color))
        b.append(f'<text x="534" y="{y+10}" font-size="10" fill="{TEXT}">{val}%</text>')

    # next rank indicator
    b.append(f'<text x="660" y="{vy + 34 + 2*32 + 10}" font-size="8" fill="{DIM}" text-anchor="end">NEXT: Navigator</text>')

    return svg_root(W, H, "".join(d), "".join(b), css, "Status window — Erick Muteti, Sequence 5 Shadow Walker")


# ── 3. ABILITIES — "Sealed Artifacts" ─────────────────────────────────

def abilities():
    W, H = 700, 420
    d, b = [], []
    css = (
        "@keyframes fadeIn{from{opacity:0}to{opacity:1}}.fi{animation:fadeIn .6s ease-out both}"
        "@keyframes shimmer{0%{transform:translateX(-700px)}100%{transform:translateX(700px)}}"
        ".shimmer{animation:shimmer 6s linear infinite}"
        + PT_CSS
    )

    b.append(f'<rect width="{W}" height="{H}" fill="{VOID}"/>')
    b.append(pts(6, (0, W), (0, H), [SOUL, BYNDR], seed=77))
    b.append(panel_box(12, 12, 676, 396, 14, (SOUL, BYNDR), d))

    # shimmer
    b.append(
        f'<clipPath id="abClip"><rect x="12" y="12" width="676" height="396" rx="14"/></clipPath>'
        f'<rect class="shimmer" x="12" y="12" width="100" height="396" '
        f'fill="{TEXT}" opacity="0.025" clip-path="url(#abClip)" transform="skewX(-20)"/>'
    )

    b.append(f'<text x="{W/2}" y="48" font-size="13" text-anchor="middle" fill="{SOUL}" letter-spacing="5">S E A L E D   A R T I F A C T S</text>')
    b.append(f'<line x1="30" y1="58" x2="670" y2="58" stroke="{BORDER}" stroke-width="1"/>')

    categories = [
        ("LANGUAGES", BYNDR, ["Python", "JS / TS", "C", "C++", "Rust", "Java", "PHP"]),
        ("FRAMEWORKS", SOUL, ["React", "Node.js", "Laravel", "Tailwind", "HTML/CSS", "MySQL"]),
        ("SECURITY", AMBER, ["Kali", "Burp Suite", "Docker", "Bash"]),
        ("TOOLS", EMERALD, ["Linux", "Git", "VS Code", "GH Actions", "Android Studio"]),
    ]

    cy = 76
    for ci, (cat_name, cat_color, items) in enumerate(categories):
        b.append(f'<text x="36" y="{cy + 12}" font-size="9" fill="{cat_color}" letter-spacing="2">{cat_name}</text>')
        cy += 24

        cx = 36
        for ii, item in enumerate(items):
            cw = len(item) * 8.5 + 30
            delay = ci * 0.15 + ii * 0.05
            # card background
            b.append(
                f'<g class="fi" style="animation-delay:{delay:.2f}s">'
                f'<rect x="{cx}" y="{cy}" width="{cw:.0f}" height="28" rx="6" fill="{PANEL_L}"/>'
                f'<rect x="{cx}" y="{cy}" width="{cw:.0f}" height="28" rx="6" fill="none" stroke="{cat_color}" stroke-width="0.8" opacity="0.3"/>'
                f'<circle cx="{cx+12}" cy="{cy+14}" r="3" fill="{cat_color}" opacity="0.7"/>'
                f'<text x="{cx+22}" y="{cy+18}" font-size="9" fill="{TEXT}">{esc(item)}</text>'
                f'</g>'
            )
            cx += cw + 8
            if cx > 640:
                cx = 36
                cy += 36

        cy += 40

    return svg_root(W, H, "".join(d), "".join(b), css, "Sealed Artifacts — skills and technologies")


# ── 4. CHRONICLE — "The Sequence Path" ───────────────────────────────

def chronicle():
    W, H = 700, 520
    d, b = [], []
    css = (
        "@keyframes fadeIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}"
        ".fi{animation:fadeIn .8s ease-out both}"
        + PT_CSS
    )

    b.append(f'<rect width="{W}" height="{H}" fill="{VOID}"/>')
    b.append(pts(8, (0, W), (0, H), [SOUL, BYNDR], seed=33))
    b.append(panel_box(12, 12, 676, 496, 14, (SOUL, BYNDR), d))

    b.append(f'<text x="{W/2}" y="48" font-size="13" text-anchor="middle" fill="{SOUL}" letter-spacing="5">T H E   S E Q U E N C E   P A T H</text>')
    b.append(f'<line x1="30" y1="58" x2="670" y2="58" stroke="{BORDER}" stroke-width="1"/>')

    # central vertical line
    g_line = gid()
    d.append(lg(g_line, SOUL, BYNDR, 0, 0, 0, 1))
    b.append(f'<line x1="{W/2}" y1="75" x2="{W/2}" y2="490" stroke="url(#{g_line})" stroke-width="2" opacity="0.3"/>')

    milestones = [
        (9, "Dreamer", "First lines of code", True),
        (8, "Sleeper", "BSc Maths & CS — Maseno University", True),
        (7, "Awakened", "ALX Software Engineering", True),
        (6, "Navigator", "Shipped chama, rentsync, carbonlock", True),
        (5, "Shadow Walker", "HackerOne top-10 Kenya", True),
        (4, "Ascended", "???", False),
        (3, "Transcendent", "???", False),
    ]

    for i, (seq, rank, desc, achieved) in enumerate(milestones):
        left = i % 2 == 0
        cy = 95 + i * 58
        mx = W / 2

        # node on the center line
        node_color = AMBER if achieved else BORDER
        node_op = "0.9" if achieved else "0.25"
        glow_op = "0.2" if achieved else "0"
        g_node = gid()
        d.append(rg(g_node, node_color, io=0.4, oo=0))
        b.append(f'<circle cx="{mx}" cy="{cy}" r="14" fill="url(#{g_node})" opacity="{glow_op}"/>')
        b.append(f'<circle cx="{mx}" cy="{cy}" r="6" fill="{node_color}" opacity="{node_op}"/>')
        b.append(f'<text x="{mx}" y="{cy+4}" font-size="7" text-anchor="middle" fill="{VOID if achieved else DIM}">{seq}</text>')

        # horizontal connector
        if left:
            lx = mx - 20
            b.append(f'<line x1="{lx}" y1="{cy}" x2="{mx-8}" y2="{cy}" stroke="{node_color}" stroke-width="1" opacity="0.4"/>')
        else:
            lx = mx + 20
            b.append(f'<line x1="{mx+8}" y1="{cy}" x2="{lx}" y2="{cy}" stroke="{node_color}" stroke-width="1" opacity="0.4"/>')

        # milestone card
        card_w, card_h = 250, 42
        if left:
            card_x = lx - card_w - 6
        else:
            card_x = lx + 6

        delay = i * 0.15
        text_color = TEXT if achieved else DIM
        rank_color = AMBER if achieved else BORDER
        desc_text = desc if achieved else "???"

        b.append(
            f'<g class="fi" style="animation-delay:{delay:.2f}s">'
            f'<rect x="{card_x}" y="{cy-21}" width="{card_w}" height="{card_h}" rx="8" fill="{PANEL_L}" opacity="{"0.9" if achieved else "0.4"}"/>'
            f'<rect x="{card_x}" y="{cy-21}" width="{card_w}" height="{card_h}" rx="8" fill="none" stroke="{rank_color}" stroke-width="1" opacity="0.3"/>'
            f'<text x="{card_x+12}" y="{cy-4}" font-size="11" fill="{rank_color}">{rank}</text>'
            f'<text x="{card_x+12}" y="{cy+14}" font-size="8" fill="{text_color}" opacity="0.7">{esc(desc_text)}</text>'
            f'</g>'
        )

    return svg_root(W, H, "".join(d), "".join(b), css, "The Sequence Path — career progression")


# ── 5. CHESS — "The Strategist's Table" ──────────────────────────────

def chess():
    fen = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR"
    S, M = 44, 26
    BW = S * 8 + M * 2
    W, H = BW, BW + 40
    d, b = [], []
    css = "@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}.blink{animation:blink 1s steps(1) infinite}"

    # piece defs with new colors
    white_fill, black_fill = TEXT, AMBER
    piece_defs = "".join(
        f'<g id="{c}{k}">{outlined(rows, 4, white_fill if c == "w" else black_fill, SHADOW, 0, 0)}</g>'
        for k, rows in PIECES.items() for c in "wb"
    )
    d.append(piece_defs)

    # background
    b.append(f'<rect width="{W}" height="{H}" fill="{VOID}"/>')

    # board glow
    g_board = gid()
    d.append(rg(g_board, SOUL, io=0.12, oo=0))
    b.append(f'<circle cx="{W/2}" cy="{BW/2}" r="{BW*0.55:.0f}" fill="url(#{g_board})"/>')

    # board border
    g_border = gid()
    d.append(lg(g_border, SOUL, BYNDR))
    b.append(f'<rect x="{M-4}" y="{M-4}" width="{S*8+8}" height="{S*8+8}" rx="4" fill="none" stroke="url(#{g_border})" stroke-width="2" opacity="0.4"/>')

    # squares and pieces
    for r, row in enumerate(fen.split("/")):
        f = 0
        for ch in row:
            n = int(ch) if ch.isdigit() else 1
            for _ in range(n):
                dark = (r + f) % 2 == 1
                sq_color = "#1a2040" if dark else "#252e52"
                b.append(f'<rect x="{M+f*S}" y="{M+r*S}" width="{S}" height="{S}" fill="{sq_color}"/>')
                if not ch.isdigit():
                    side = "w" if ch.isupper() else "b"
                    b.append(f'<use href="#{side}{ch.lower()}" x="{M+f*S+2}" y="{M+r*S+2}"/>')
                f += 1

    # coordinates
    for i, ch in enumerate("abcdefgh"):
        b.append(f'<text x="{M+i*S+S/2}" y="{M+S*8+18}" font-size="8" text-anchor="middle" fill="{DIM}">{ch}</text>')
        b.append(f'<text x="{M-12}" y="{M+i*S+S/2+3}" font-size="8" text-anchor="middle" fill="{DIM}">{8-i}</text>')

    b.append(f'<text class="blink" x="{W/2}" y="{H-8}" font-size="10" text-anchor="middle" fill="{AMBER}" letter-spacing="2">WHITE TO MOVE // MATE IN 1</text>')

    return svg_root(W, H, "".join(d), "".join(b), css, "Chess puzzle: white to move, mate in one")


# ── 6. FOOTER — "Save Point" ─────────────────────────────────────────

def footer():
    W, H = 700, 130
    d, b = [], []
    css = (
        "@keyframes gp{0%,100%{stroke-opacity:.35}50%{stroke-opacity:.8}}.gp{animation:gp 3s ease-in-out infinite}"
        "@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}.blink{animation:blink 1s steps(1) infinite}"
        + PT_CSS
    )

    b.append(f'<rect width="{W}" height="{H}" fill="{VOID}"/>')
    b.append(pts(6, (0, W), (0, H), [SOUL, BYNDR], seed=11))
    b.append(panel_box(12, 12, 676, 106, 14, (SOUL, BYNDR), d))

    # soul flame icons (simple animated circles)
    for fx in (50, 650):
        g_fl = gid()
        d.append(rg(g_fl, SOUL, io=0.3, oo=0))
        b.append(f'<circle class="gp" cx="{fx}" cy="65" r="20" fill="url(#{g_fl})"/>')
        b.append(f'<circle class="gp" cx="{fx}" cy="65" r="6" fill="{SOUL}" opacity="0.6"/>')

    b.append(f'<text x="{W/2}" y="55" font-size="16" text-anchor="middle" fill="{AMBER}" letter-spacing="4">SAVE POINT REACHED</text>')
    b.append(f'<text x="{W/2}" y="82" font-size="10" text-anchor="middle" fill="{DIM}" letter-spacing="1">Your journey continues...</text>')
    b.append(f'<text class="blink" x="{W/2}" y="105" font-size="9" text-anchor="middle" fill="{SOUL}">INSERT COIN TO CONTINUE</text>')

    return svg_root(W, H, "".join(d), "".join(b), css, "Save point reached — thanks for playing")


# ── main ──────────────────────────────────────────────────────────────

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--sky", action="store_true")
    ap.add_argument("--at", type=int)
    ap.add_argument("--weather", choices=["clear", "cloudy", "fog", "rain", "storm"])
    ap.add_argument("--out", default="header")
    a = ap.parse_args()

    now = datetime.now(EAT)
    if a.at is not None:
        now = now.replace(hour=a.at, minute=0)
    weather, temp = (a.weather, None) if a.weather else live_weather()

    jobs = [(a.out, lambda: header(now, weather, temp))]
    if not a.sky:
        jobs += [
            ("status", status_window),
            ("abilities", abilities),
            ("chronicle", chronicle),
            ("chess", chess),
            ("footer", footer),
        ]

    for name, fn in jobs:
        _gid = 0
        content = fn()
        (OUT / f"{name}.svg").write_text(content, encoding="utf-8", newline="\n")
        print(f"wrote {name} ({(OUT / f'{name}.svg').stat().st_size // 1024} KB)")

    print(f"sky: {now:%H:%M} EAT, {phase_for(now.hour)}, {weather}, {temp}")
