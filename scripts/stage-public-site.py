"""Stage the public static site; never copy internal repository materials.
Run after SDK and responsive artwork builds. Do not print matched secret values.
"""
from pathlib import Path
import re
import base64
import json
import shutil
import subprocess

root = Path.cwd()
out = root / "_public_site"
if out.exists():
    raise SystemExit("Refusing to overwrite existing staging directory")
excluded_dirs = {"native", "supabase", "docs", "tests", "scripts", "node_modules", "audit-output", "_public_site", "backups", "secrets"}
excluded_extensions = {".sql", ".pem", ".key", ".p12", ".pfx", ".bak", ".dump", ".log", ".md", ".py", ".sh", ".yaml", ".yml", ".toml"}
text_ext = {".html", ".js", ".mjs", ".css", ".json", ".svg", ".txt", ".xml"}
patterns = [
    ("private key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----")),
    ("Stripe secret", re.compile(r"\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b")),
    ("Webhook secret", re.compile(r"\bwhsec_[A-Za-z0-9]{24,}\b")),
    ("Supabase secret", re.compile(r"\bsb_secret_[A-Za-z0-9_-]{16,}\b")),
    ("GitHub token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,})\b")),
]
def allowed(p):
    if p.as_posix() == ".nojekyll":
        return True
    if any(part.startswith(".") or part.lower() in excluded_dirs for part in p.parts):
        return False
    if p.suffix.lower() in excluded_extensions or p.name.lower() in {"package.json", "package-lock.json", "readme", "license", "makefile", "dockerfile"}:
        return False
    if re.search(r"(^|[._-])(secret|secrets|credentials|backup)([._-]|$)", p.name.lower()):
        return False
    return True
tracked = subprocess.check_output(["git","ls-files","-z"]).decode().split("\0")
paths = {Path(p) for p in tracked if p}
paths.add(Path("assets/vendor/supabase.mjs"))
paths.update(Path("assets/home-art").glob("Kypy_Homepage_Hero-*.webp"))
paths.update(Path("assets/brand").glob("kypyn-app-*.png"))
paths.add(Path("assets/brand/kypyn-apple-180.png"))
selected = []
issues = []
for p in sorted(paths):
    if not allowed(p):
        continue
    if p.is_absolute() or ".." in p.parts or not p.is_file() or p.is_symlink() or not p.resolve().is_relative_to(root):
        raise SystemExit(f"Unsafe or missing public path: {p}")
    if p.suffix.lower() in text_ext:
        content = p.read_text(encoding="utf-8", errors="replace")
        for label, pattern in patterns:
            if pattern.search(content):
                issues.append((p.as_posix(), label))
        # Legacy Supabase JWTs: public anon tokens are allowed; privileged roles are not.
        for match in re.finditer(r"\beyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+\b", content):
            try:
                payload = match.group(1)
                claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
                if isinstance(claims, dict) and claims.get("role") in {"service_role", "supabase_admin"}:
                    issues.append((p.as_posix(), "privileged JWT"))
            except (ValueError, UnicodeError, TypeError):
                pass
    selected.append(p)
if issues:
    for file, label in issues:
        print(f"Publication blocked: {file} ({label})")
    raise SystemExit("Possible credential in public build. Review without printing its value.")
for p in selected:
    dest = out / p
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(p, dest)
for required in ("index.html", "dashboard.html", "privacy.html", "terms.html", "assets/vendor/supabase.mjs", "manifest.webmanifest", "sw.js", "offline.html", "assets/brand/kypyn-app-192.png", "assets/brand/kypyn-app-512.png", "assets/brand/kypyn-app-maskable-512.png", "assets/brand/kypyn-apple-180.png"):
    if not (out / required).is_file():
        raise SystemExit(f"Missing required public file: {required}")
print(f"Staged {len(selected)} public files. Internal directories and credential-like files excluded.")
