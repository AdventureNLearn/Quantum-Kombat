#!/usr/bin/env python3
"""Chroma-key magenta multi-cell fighter sheets into tight transparent frames."""
from __future__ import annotations
import argparse, json, os
from pathlib import Path
import numpy as np
from PIL import Image

def is_magenta(r, g, b, a=255, dmag=70, plate=None):
    if a < 8:
        return True
    # pure-ish magenta
    if int(r) > 160 and int(b) > 160 and int(g) < 140 and (int(r) + int(b)) - 2 * int(g) > dmag:
        return True
    if plate is not None:
        pr, pg, pb = plate
        if abs(int(r) - pr) < 45 and abs(int(g) - pg) < 45 and abs(int(b) - pb) < 45:
            # plate-like background
            if r > 120 and b > 120 and g < r * 0.75:
                return True
    return False

def sample_plate(arr):
    h, w = arr.shape[:2]
    corners = [arr[2, 2], arr[2, w - 3], arr[h - 3, 2], arr[h - 3, w - 3]]
    # median corner rgb
    cs = np.array([c[:3] for c in corners], dtype=np.float32)
    return tuple(int(x) for x in np.median(cs, axis=0))

def largest_component(mask):
    # mask True = keep subject
    from collections import deque
    h, w = mask.shape
    visited = np.zeros_like(mask, dtype=bool)
    best = None
    best_size = 0
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or visited[y, x]:
                continue
            q = deque([(y, x)])
            visited[y, x] = True
            cells = [(y, x)]
            while q:
                cy, cx = q.popleft()
                for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        q.append((ny, nx))
                        cells.append((ny, nx))
            if len(cells) > best_size:
                best_size = len(cells)
                best = cells
    out = np.zeros_like(mask)
    if best:
        for y, x in best:
            out[y, x] = True
    return out

def chroma_cell(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    arr = np.array(im)
    plate = sample_plate(arr)
    h, w = arr.shape[:2]
    keep = np.ones((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            r, g, b, a = arr[y, x]
            if is_magenta(r, g, b, a, plate=plate):
                keep[y, x] = False
    # flood from corners for connected bg
    from collections import deque
    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    for y, x in [(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)]:
        q.append((y, x))
        bg[y, x] = True
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx]:
                r, g, b, a = arr[ny, nx]
                if is_magenta(r, g, b, a, dmag=55, plate=plate) or (not keep[ny, nx]):
                    bg[ny, nx] = True
                    q.append((ny, nx))
    subject = ~bg
    # light despill on edges
    out = arr.copy()
    out[~subject, 3] = 0
    ys, xs = np.where(subject)
    if len(xs) == 0:
        return Image.fromarray(out)
    # largest component
    subject = largest_component(subject)
    out = arr.copy()
    out[~subject, 3] = 0
    # despill: pull magenta cast toward neutral on semi edges
    for y, x in zip(*np.where(subject)):
        r, g, b, a = [int(v) for v in out[y, x]]
        if r > g + 20 and b > g + 20:
            over = min(r, b) - g
            if over > 10:
                r = max(0, r - over // 2)
                b = max(0, b - over // 2)
                out[y, x, 0] = r
                out[y, x, 2] = b
    ys, xs = np.where(subject)
    y0, y1 = ys.min(), ys.max()
    x0, x1 = xs.min(), xs.max()
    pad = 2
    y0 = max(0, y0 - pad)
    x0 = max(0, x0 - pad)
    y1 = min(h - 1, y1 + pad)
    x1 = min(w - 1, x1 + pad)
    crop = out[y0 : y1 + 1, x0 : x1 + 1]
    return Image.fromarray(crop)

def fit_height(im: Image.Image, target_h=320) -> Image.Image:
    w, h = im.size
    if h == 0:
        return im
    scale = target_h / h
    nw = max(1, int(round(w * scale)))
    return im.resize((nw, target_h), Image.Resampling.LANCZOS)

def split_grid(path: Path, rows: int, cols: int):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    cw, ch = w // cols, h // rows
    cells = []
    for r in range(rows):
        for c in range(cols):
            cell = im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            cells.append(cell)
    return cells

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--rows", type=int, default=2)
    ap.add_argument("--cols", type=int, default=3)
    ap.add_argument("--labels", default="punch,kick,special,shoot,jump_attack,victory")
    ap.add_argument("--height", type=int, default=320)
    ap.add_argument("--also-idle2", action="store_true")
    args = ap.parse_args()
    labels = [x.strip() for x in args.labels.split(",") if x.strip()]
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    cells = split_grid(Path(args.input), args.rows, args.cols)
    meta = []
    for i, lab in enumerate(labels):
        if i >= len(cells):
            break
        cleaned = chroma_cell(cells[i])
        fitted = fit_height(cleaned, args.height)
        dest = out / f"{lab}.png"
        fitted.save(dest)
        meta.append({"label": lab, "size": fitted.size, "path": str(dest)})
        print(f"wrote {dest} {fitted.size}")
    # idle2 from first cell slight shift if requested and punch exists
    if args.also_idle2 and (out / "punch.png").exists():
        # prefer using punch as motion, idle2 from special dimmed? skip
        pass
    (out / "process_meta.json").write_text(json.dumps(meta, indent=2))

if __name__ == "__main__":
    main()
