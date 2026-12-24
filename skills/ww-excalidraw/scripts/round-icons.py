#!/usr/bin/env python3
"""把 WW-Icon 里的产品 logo 预处理成「圆角 + 外围细描边 + 四周留白」版本。

背景：Excalidraw 的 image 元素是矩形贴图，本身不支持圆角/描边，
所以圆角必须在 PNG 侧做掉（裁 alpha + 画描边）。scene 脚本的 IMG()
默认读本脚本产出的缓存目录，而不是原始 WW-Icon。

图标分两类，处理方式不同（2026-11-25 / XIA-443 定）：

  plate（满幅色块类，如 claude / omp / 语雀 / 微信 / multica）
      内容本身就是一块方形色板，铺满是设计意图，保持满幅 + 圆角裁切。

  glyph（透明底字形类，如 deepseek / figma / 钉钉 / 终端）
      只有中间一个标记，四周本来透明。旧实现直接 ImageOps.fit 铺满，
      结果标记被放大到贴住画布四边，圆角一裁就把笔画出头部分切掉，
      看起来「贴边、局促、不规整」。现在先按 alpha 紧致裁切，再等比缩到
      GLYPH_BOX（画布最长边的 74%），居中放到透明画布上，四周留足 ≥13%。

分类方式：取画布内缩 4% 的中心区算不透明覆盖率，≥85% 判为 plate。
这样不受圆角/外描边影响，也不依赖文件名清单。

同时产出 icons-rounded/manifest.json（内容按 md5 索引），记录每张图标的
kind 和最小留白，供 render/check.mjs 做「图标留白」硬校验。

用法：
  python3 round-icons.py                 # 增量生成（已存在且比源新则跳过）
  python3 round-icons.py --force         # 全量重建
  python3 round-icons.py --size 320      # 指定输出边长（默认 256）
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

SRC_DIR = Path("/Users/starone/Desktop/图片素材/WW-Icon")
OUT_DIR = Path(__file__).resolve().parent / "icons-rounded"

# 圆角半径占边长的比例（接近 iOS squircle 观感）
RADIUS_RATIO = 0.22
RING_COLOR = (0xCE, 0xD4, 0xDA, 0xFF)  # #ced4da 浅灰，白底上能看出边界
RING_WIDTH = 2
SUPERSAMPLE = 4

# 分类阈值：中心区（内缩 4%）不透明覆盖率 ≥ 85% → plate
CORE_INSET = 0.04
PLATE_COV = 0.85
# glyph 类：内容最长边占画布的比例，0.74 → 四周至少 13% 留白
GLYPH_BOX = 0.74


def is_plate(im: Image.Image) -> bool:
    w, h = im.size
    b = max(1, round(w * CORE_INSET))
    core = im.crop((b, b, w - b, h - b))
    n = core.width * core.height
    if n <= 0:
        return True
    return sum(core.getchannel("A").histogram()[128:]) / n >= PLATE_COV


def tight_crop(im: Image.Image) -> Image.Image:
    bb = im.getchannel("A").point(lambda v: 255 if v >= 16 else 0).getbbox()
    return im.crop(bb) if bb else im


def squircle(size_px: int, radius_ratio: float = RADIUS_RATIO) -> Image.Image:
    mask = Image.new("L", (size_px, size_px), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, size_px - 1, size_px - 1],
        radius=int(size_px * radius_ratio),
        fill=255,
    )
    return mask


def build_art(im: Image.Image, big: int) -> tuple[Image.Image, str, float]:
    """返回 (画布尺寸的 RGBA 图, kind, 最小留白比例)。"""
    if is_plate(im):
        # 满幅色板：等比裁切铺满，内容本来就该铺到边
        return ImageOps.fit(im, (big, big), Image.LANCZOS), "plate", 0.0

    mark = tight_crop(im)
    box = int(big * GLYPH_BOX)
    ratio = min(box / mark.width, box / mark.height)
    mark = mark.resize(
        (max(1, round(mark.width * ratio)), max(1, round(mark.height * ratio))),
        Image.LANCZOS,
    )
    canvas = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    canvas.alpha_composite(
        mark, ((big - mark.width) // 2, (big - mark.height) // 2)
    )
    margin = round((big - max(mark.width, mark.height)) / 2 / big, 4)
    return canvas, "glyph", margin


def round_icon(src: Path, dst: Path, size: int) -> dict:
    im = Image.open(src).convert("RGBA")
    big = size * SUPERSAMPLE

    art, kind, margin = build_art(im, big)
    art.putalpha(Image.composite(art.getchannel("A"), Image.new("L", art.size, 0), squircle(big)))
    art = art.resize((size, size), Image.LANCZOS)

    # 描边单独一层，避免被内容颜色吃掉
    ring = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(ring).rounded_rectangle(
        [0, 0, size - 1, size - 1],
        radius=int(size * RADIUS_RATIO),
        outline=RING_COLOR,
        width=RING_WIDTH,
    )
    Image.alpha_composite(art, ring).save(dst, "PNG", optimize=True)
    return {"stem": src.stem, "kind": kind, "margin": margin, "size": size}


def md5_of(p: Path) -> str:
    return hashlib.md5(p.read_bytes()).hexdigest()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--size", type=int, default=256)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--src", default=str(SRC_DIR))
    ap.add_argument("--out", default=str(OUT_DIR))
    args = ap.parse_args()

    src_dir, out_dir = Path(args.src), Path(args.out)
    if not src_dir.is_dir():
        print(f"源目录不存在：{src_dir}", file=sys.stderr)
        return 1
    out_dir.mkdir(parents=True, exist_ok=True)

    made, skipped, failed = 0, 0, []
    for src in sorted(src_dir.glob("*.png")):
        dst = out_dir / f"{src.stem}@{args.size}.png"
        if not args.force and dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
            skipped += 1
            continue
        try:
            round_icon(src, dst, args.size)
            made += 1
        except Exception as e:  # 单张失败不影响其余
            failed.append(src.name)
            print(f"FAIL {src.name}: {e}", file=sys.stderr)

    # 清单按内容 md5 索引，check.mjs 拿场景里嵌的 PNG 直接查，不依赖文件名。
    # kind / margin 一律从「成品 PNG」量出来，这样源图已删的旧缓存也能正确登记。
    manifest = {}
    for png in sorted(out_dir.glob(f"*@{args.size}.png")):
        im = Image.open(png).convert("RGBA")
        content = max_side_of_content(im)
        margin = round((args.size - content) / 2 / args.size, 4)
        manifest[md5_of(png)] = {
            "stem": png.stem.split("@")[0],
            "kind": "glyph" if margin >= 0.05 else "plate",
            "margin": margin,
            "box": round(content / args.size, 4),
            "size": args.size,
        }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1, sort_keys=True), encoding="utf-8"
    )

    kinds = {}
    for v in manifest.values():
        kinds[v["kind"]] = kinds.get(v["kind"], 0) + 1
    print(f"output={out_dir} made={made} skipped={skipped} size={args.size} "
          f"kinds={kinds} failed={failed}")
    return 0


def max_side_of_content(im: Image.Image) -> int:
    """量成品里内容的长边，**不含外描边**。

    描边是贴着自己画的那圈圆角矩形（alpha 也是 255），直接取 alpha bbox 只会量到描边。
    所以在内缩 pad 像素的圆角矩形范围内找内容。glyph 类内容缩在 74% 的范围里，
    不会被内缩吃掉；plate 类量出来接近满幅，本来也不参与留白校验。
    """
    size = im.width
    pad = RING_WIDTH + 2
    inner = Image.new("L", (size, size), 0)
    ImageDraw.Draw(inner).rounded_rectangle(
        [pad, pad, size - 1 - pad, size - 1 - pad],
        radius=max(1, int((size - 2 * pad) * RADIUS_RATIO)),
        fill=255,
    )
    alpha = im.getchannel("A").point(lambda v: 255 if v >= 16 else 0)
    bb = ImageChops.multiply(alpha, inner).getbbox()
    return max(bb[2] - bb[0], bb[3] - bb[1]) if bb else 0


if __name__ == "__main__":
    raise SystemExit(main())
