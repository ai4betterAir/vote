"""Release smoke checks for the staged or published Kypyn website.
Read-only; no login, form submission, user data, or payment operations.
"""
import argparse, json, struct, time
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit
parser=argparse.ArgumentParser()
group=parser.add_mutually_exclusive_group(required=True)
group.add_argument("--directory",type=Path)
group.add_argument("--url")
args=parser.parse_args()
pages={
"index.html":"Kypyn",
"dashboard.html":"Dashboard",
"components/lockmate/index.html":"LockMate",
"components/lockmate/windows-guide.txt":"LOCKMATE WINDOWS PILOT",
"components/lockmate/android-guide.txt":"LOCKMATE ANDROID MANAGED-DEVICE PILOT",
"components/lockmate/LockMate.ps1":"LockMate Windows pilot",
"privacy.html":"Privacy Policy",
"terms.html":"Terms of Service",
"install.html":"Install Kypyn",
"offline.html":"You are offline",
"getting-started.html":"Getting started",
"help.html":"Help centre",
"feedback.html":"Feedback and feature suggestions",
"account-security.html":"Account security",
"membership.html":"Membership plans",
"billing.html":"Billing readiness",
"usage.html":"Usage and allowances",
"contact.html":"Contact &amp; Support",
"demo.html":"Kypyn",
}
blocked=["native/lockmate/android/app/src/main/AndroidManifest.xml","tests/security-release-check.sql","docs/disaster-recovery.md","scripts/stage-public-site.py","supabase/functions/kypyn-billing-sandbox/stripe-sandbox.mjs"]
base=args.url.rstrip("/")+"/" if args.url else None
if base and (urlsplit(base).scheme!="https" or urlsplit(base).hostname!="kypyn.fyi"):
    raise SystemExit("Only the canonical HTTPS production origin is permitted")
def get(path):
    if args.directory:
        f=args.directory/path
        return f.read_bytes()
    url=urljoin(base,path)
    with urlopen(Request(url,headers={"User-Agent":"Kypyn-release-check/1.0","Cache-Control":"no-cache"}),timeout=20) as r:
        if r.status!=200 or not r.url.startswith(base): raise RuntimeError("Unexpected status or origin")
        data=r.read(5_000_001)
        if len(data)>5_000_000: raise RuntimeError("Response too large")
        return data
def check():
    for path,marker in pages.items():
        assert marker in get(path).decode("utf-8"), "Page marker missing: "+path
    manifest=json.loads(get("manifest.webmanifest"))
    assert manifest["display"]=="standalone" and manifest["scope"]=="./" and manifest["start_url"]=="./index.html"
    icons={x["src"]:x["sizes"] for x in manifest["icons"]}
    expected={"assets/brand/kypyn-app-192.png":192,"assets/brand/kypyn-app-512.png":512,"assets/brand/kypyn-app-maskable-512.png":512,"assets/brand/kypyn-apple-180.png":180}
    for path,size in expected.items():
        if "apple" not in path: assert icons[path]==f"{size}x{size}"
        b=get(path)
        assert b[:8]==b"\x89PNG\r\n\x1a\n" and b[12:16]==b"IHDR" and struct.unpack(">II",b[16:24])==(size,size), "Invalid icon: "+path
    worker=get("sw.js").decode("utf-8")
    assert "kypyn-public-" in worker and "offline.html" in worker and "cache:'no-store'" in worker
    assert 'rel="manifest"' in get("index.html").decode("utf-8")
    for path in blocked:
        if args.directory:
            assert not (args.directory/path).exists(),"Internal file staged: "+path
        else:
            try: get(path)
            except HTTPError as e:
                if e.code not in (403,404,410): raise
            else: raise AssertionError("Internal file publicly reachable: "+path)
    print(f"PASS {len(pages)} public pages, 4 icon dimensions, manifest and worker, {len(blocked)} excluded internal paths")
if args.directory:
    check()
else:
    for attempt in range(3):
        try:
            check()
            break
        except (OSError,RuntimeError,AssertionError,ValueError,KeyError) as e:
            print(f"Public verification attempt {attempt+1} failed: {type(e).__name__}: {e}")
            if attempt==2: raise
            time.sleep(15)
