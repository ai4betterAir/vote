"""Inventory tracked artwork without deleting or claiming any asset is unused."""
from pathlib import Path
from collections import defaultdict
import subprocess
import json

paths = [Path(p) for p in subprocess.check_output(["git","ls-files","-z"]).decode().split("\0") if p]
images = [p for p in paths if p.is_file() and p.suffix.lower() in {".webp",".png",".jpg",".jpeg",".svg",".gif",".avif"}]
text_paths = [p for p in paths if p.is_file() and p.suffix.lower() in {".html",".css",".js",".mjs",".json",".ts"} and p.stat().st_size < 2_000_000]
contents = "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in text_paths).casefold()
rows = [{"path":p.as_posix(),"bytes":p.stat().st_size,"literal_basename_reference":p.name.casefold() in contents} for p in images]
rows.sort(key=lambda x:-x["bytes"])
report = {"tracked_images":len(rows),"total_bytes":sum(r["bytes"] for r in rows),"largest_20":rows[:20],"no_literal_basename_reference":[r for r in rows if not r["literal_basename_reference"]],"warning":"Dynamic URLs, external links and non-scanned files can reference any candidate. Do not treat this list as safe to delete."}
Path("audit-output").mkdir(exist_ok=True)
Path("audit-output/image-inventory.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
print(json.dumps({k:v for k,v in report.items() if k!="no_literal_basename_reference"},indent=2))
print("No literal reference candidates:",len(report["no_literal_basename_reference"]))
