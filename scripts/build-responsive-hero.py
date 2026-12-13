"""Generate smaller hero candidates for Pages, retaining the original artwork.
Run from repository root; the build modifies only the checked-out index.html.
No source artwork or other assets are deleted.
"""
from pathlib import Path
from PIL import Image
import json

source = Path("assets/home-art/Kypy_Homepage_Hero.webp")
page = Path("index.html")
original = source.stat().st_size
anchor = 'src="assets/home-art/Kypy_Homepage_Hero.webp?v=1"'
html = page.read_text(encoding="utf-8")
if html.count(anchor) != 1:
    raise SystemExit("Unexpected hero markup; refusing to rewrite")
variants = []
with Image.open(source) as image:
    image.load()
    if image.size != (1448, 1086):
        raise SystemExit(f"Unexpected hero dimensions: {image.size}")
    for width in (480, 768, 1120):
        height = round(width * image.height / image.width)
        dest = source.with_name(f"Kypy_Homepage_Hero-{width}.webp")
        resized = image.resize((width, height), Image.Resampling.LANCZOS)
        resized.save(dest, "WEBP", quality=86, method=6)
        size = dest.stat().st_size
        with Image.open(dest) as check:
            check.load()
            assert check.size == (width, height)
        if size < original:
            variants.append({"path": dest.as_posix(), "width": width, "bytes": size})
        else:
            dest.unlink()
if not variants:
    raise SystemExit("No smaller hero candidate generated")
srcset = ", ".join(f"{v['path']} {v['width']}w" for v in variants)
srcset += f", {source.as_posix()}?v=1 1448w"
sizes = "(max-width: 760px) min(340px, 90vw), (max-width: 1000px) 460px, 570px"
page.write_text(html.replace(anchor, f'{anchor} srcset="{srcset}" sizes="{sizes}"'), encoding="utf-8")
print(json.dumps({"original_bytes": original, "candidates": variants}, indent=2))
