"""Generate install icons from the existing favicon artwork, not a new logo."""
from pathlib import Path
import base64, io, re
from PIL import Image
src=Path("assets/brand/kypy-favicon.svg").read_text(encoding="utf-8")
m=re.search(r'href="data:image/webp;base64,([A-Za-z0-9+/=]+)"',src)
v=re.search(r'viewBox="([0-9. ]+)"',src)
if not m or not v: raise SystemExit("Existing artwork format changed")
x,y,w,h=map(float,v.group(1).split())
im=Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert("RGBA")
if not (x>=0 and y>=0 and x+w<=im.width and y+h<=im.height): raise SystemExit("Icon artwork crop invalid")
im=im.crop((round(x),round(y),round(x+w),round(y+h)))
for size,kind,fraction in [(192,"app",.91),(512,"app",.91),(180,"apple",.91),(512,"app-maskable",.66)]:
    canvas=Image.new("RGBA",(size,size),"white")
    art=im.copy()
    art.thumbnail((round(size*fraction),round(size*fraction)),Image.Resampling.LANCZOS)
    canvas.alpha_composite(art,((size-art.width)//2,(size-art.height)//2))
    path=Path(f"assets/brand/kypyn-{kind}-{size}.png")
    canvas.convert("RGB").save(path,optimize=True)
    with Image.open(path) as result:
        result.load()
        assert result.size==(size,size)
    print(path)

# Change the cache namespace when the public offline guide or worker changes.
import hashlib
worker=Path("sw.js")
code=worker.read_text(encoding="utf-8")
marker="const cacheName=prefix+'v1';"
if code.count(marker)!=1: raise SystemExit("Unexpected worker version marker")
revision=hashlib.sha256(worker.read_bytes()+Path("offline.html").read_bytes()).hexdigest()[:16]
worker.write_text(code.replace(marker,f"const cacheName=prefix+'{revision}';"),encoding="utf-8")
print("Public offline cache revision:",revision)
