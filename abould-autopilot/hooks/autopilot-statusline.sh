#!/bin/sh
# Live terminal status band for Abould Autopilot (inspired by Ponytail's band).
python3 -c '
import glob, json, os, time

cwd = os.getcwd()
files = glob.glob(os.path.join(cwd, "runs", "*", "state.json")) + glob.glob(os.path.join(cwd, "state.json"))
files = [f for f in files if os.path.exists(f) and time.time() - os.path.getmtime(f) < 86400]
if not files:
    print("abould-autopilot · idle")
    raise SystemExit(0)

latest = max(files, key=os.path.getmtime)
try:
    st = json.load(open(latest, encoding="utf-8"))
except Exception:
    print("abould-autopilot · active")
    raise SystemExit(0)

stage = st.get("stage", "?")
budget = st.get("budget") or {}
usd = float(budget.get("usd", 0) or 0)
tok = int(budget.get("tokens", 0) or 0)
tok_str = f"{tok/1000:.1f}k" if tok >= 1000 else str(tok)
bugs = st.get("bugs") or {}
open_bugs = sum(1 for b in bugs.values() if b.get("status") not in ("confirmed_fixed", "fixed", "parked"))
print(f"abould-autopilot [{stage}] · ${usd:.2f} · {tok_str} tok · open bugs: {open_bugs}")
'
