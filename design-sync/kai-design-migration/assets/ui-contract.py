#!/usr/bin/env python3
"""ui-contract.py — Angular 템플릿 "행동 표식" 회귀 탐지기 (kai-design-migration)

디자인을 갈아엎는 동안 행동을 나르는 표식이 사라지지 않았는지 기계로 확인한다.
⚠️ 이것은 기능 보존의 "증명"이 아니라 누락 탐지 안전망의 한 층이다
   (빌드·테스트·라우트 계약·사람 검토와 함께 쓴다).

수집 대상 (.html · .ts 인라인 template · .ts 의 host/HostListener/코드 내비게이션):
  event     (click)="save()"                    twoway   [(ngModel)]="x"
  form      formControlName / [formControl] / formGroupName / formArrayName / [formGroup]
  route     routerLink · [queryParams] · fragment · queryParamsHandling · routerLinkActive
  state     [disabled] [readonly] [required] [hidden] [checked] [selected] [value] [selection] [class.x] [style.x]
  a11y      aria-* · [attr.aria-*] · role · tabindex · for · [attr.for] · id
  cond      @if/@else if/@switch/@case/@default · *ngIf · [ngSwitch] · *ngSwitchCase · [ngSwitchCase] · *ngSwitchDefault
  loop      @for(x of list) · @empty · *ngFor
  slot      ngTemplateOutlet · pTemplate · ng-content select · @defer/@placeholder/@loading/@error
  i18n      'key' | translate · i18n="..."         testid   data-testid
  host      @HostListener('x') · host: { '(x)': ... }   (ts)
  nav       router.navigate(...) · navigateByUrl · dialog/modal .open/.create  (ts)

같은 파일 안 등장 "개수"까지 센다 — 행마다 있던 같은 버튼 하나가 사라져도 잡힌다.

사용법:
  ui-contract.py snapshot <src> > before.json
  ui-contract.py diff before.json after.json [--ledger progress.md]
    LOST  = 어떤 파일에서 표식 개수가 줄었고, 그만큼이 다른 파일에서 늘지 않음 → 장부 승인 없으면 exit 1
    MOVED = 한 파일에서 줄고 다른 파일에서 같은 수만큼 늘어남 → 정보 (래퍼 분리면 정상)
  장부 형식 (한 줄 = 한 승인, 파일·개수 범위 한정):
    LOST-OK: <kind> <value> @ <src 기준 파일경로> x<N> — 사유
  파싱 경고(괄호 불균형 등)가 있으면 snapshot 이 stderr 에 파일을 나열하고 diff 가 실패한다.
"""
import json
import os
import re
import sys
from collections import Counter

SKIP_DIRS = {"node_modules", "dist", ".angular", ".git", "www", "android", "ios", "coverage"}
WS = re.compile(r"\s+")
ATTR_VAL = r"""(?:"([^"]*)"|'([^']*)')"""
HTML_COMMENT = re.compile(r"<!--.*?-->", re.S)


def norm(s):
    return WS.sub(" ", s.strip())


def nv(m, name_group=True):
    g = [x for x in m.groups() if x is not None]
    if name_group:
        return f"{g[0]}={norm(g[1]) if len(g) > 1 else ''}"
    return norm(g[0]) if g else ""


STATE_ATTRS = r"disabled|readonly|required|hidden|checked|selected|value|selection|ngClass|ngStyle|class\.[\w-]+|style\.[\w.-]+"
PATTERNS = [
    ("twoway", re.compile(r"\[\(([\w.\-]+)\)\]\s*=\s*" + ATTR_VAL), True),
    ("event", re.compile(r"(?<![\[\w])\(([\w.\-:]+)\)\s*=\s*" + ATTR_VAL), True),
    ("form", re.compile(r"\b(formControlName|formGroupName|formArrayName)\s*=\s*" + ATTR_VAL), True),
    ("form", re.compile(r"\[(formControl|formGroup|formControlName|formGroupName|formArrayName)\]\s*=\s*" + ATTR_VAL), True),
    ("route", re.compile(r"\[?(routerLink|queryParams|fragment|queryParamsHandling|routerLinkActive)\]?\s*=\s*" + ATTR_VAL), True),
    ("state", re.compile(r"\[(" + STATE_ATTRS + r")\]\s*=\s*" + ATTR_VAL), True),
    ("a11y", re.compile(r"\[attr\.((?:aria-[\w-]+)|role|tabindex|for|id)\]\s*=\s*" + ATTR_VAL), True),
    ("a11y", re.compile(r"(?<![\w\-.\[])(aria-[\w-]+|role|tabindex|for)\s*=\s*" + ATTR_VAL), True),
    ("cond", re.compile(r"\*ngIf\s*=\s*" + ATTR_VAL), False),
    ("cond", re.compile(r"\[ngSwitch\]\s*=\s*" + ATTR_VAL), False),
    ("cond", re.compile(r"\*ngSwitchCase\s*=\s*" + ATTR_VAL), False),
    ("cond", re.compile(r"\[ngSwitchCase\]\s*=\s*" + ATTR_VAL), False),
    ("loop", re.compile(r"\*ngFor\s*=\s*" + ATTR_VAL), False),
    ("slot", re.compile(r"\*?\[?ngTemplateOutlet\]?\s*=\s*" + ATTR_VAL), False),
    ("slot", re.compile(r"\bpTemplate\s*=\s*" + ATTR_VAL), False),
    ("slot", re.compile(r"<ng-content\s+select\s*=\s*" + ATTR_VAL), False),
    ("testid", re.compile(r"\bdata-testid\s*=\s*" + ATTR_VAL), False),
    ("i18n", re.compile(r"""['"]([\w.\-]+)['"]\s*\|\s*(?:translate|transloco)\b"""), False),
    ("i18n", re.compile(r"\bi18n(?:-[\w-]+)?\s*=\s*" + ATTR_VAL), False),
]
BARE = [  # 값 없는 표식
    ("cond", re.compile(r"\*ngSwitchDefault\b"), "*ngSwitchDefault"),
    ("cond", re.compile(r"@default\b"), "@default"),
    ("loop", re.compile(r"@empty\b"), "@empty"),
    ("slot", re.compile(r"@placeholder\b"), "@placeholder"),
    ("slot", re.compile(r"@loading\b"), "@loading"),
    ("slot", re.compile(r"@error\b"), "@error"),
]
BLOCK_KW = re.compile(r"@(if|else if|switch|case|for|defer)\s*\(")


def balanced(text, i):
    """text[i] 가 여는 괄호 다음 위치일 때, 문자열 리터럴을 건너뛰며 닫는 괄호 위치를 찾는다."""
    depth, j, quote = 1, i, None
    while j < len(text):
        c = text[j]
        if quote:
            if c == "\\":
                j += 2
                continue
            if c == quote:
                quote = None
        elif c in "'\"`":
            quote = c
        elif c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                return j
        j += 1
    return -1


def extract(text, warns):
    text = HTML_COMMENT.sub("", text)
    items = Counter()
    for kind, rx, named in PATTERNS:
        for m in rx.finditer(text):
            items[(kind, nv(m, named))] += 1
    for kind, rx, label in BARE:
        items[(kind, label)] += len(rx.findall(text))
    for m in BLOCK_KW.finditer(text):
        kw = m.group(1)
        end = balanced(text, m.end())
        if end < 0:
            warns.append(f"@{kw} 괄호 불균형")
            continue
        expr = text[m.end():end]
        if kw == "for":
            expr = expr.split(";")[0]  # track 등 표현 세부는 제외
        kind = {"for": "loop", "defer": "slot"}.get(kw, "cond")
        items[(kind, f"@{kw} " + norm(expr))] += 1
    return +items  # 0 개 제거


def scan_string(raw, i):
    """raw[i] 가 따옴표일 때 escape-aware 로 문자열 끝을 찾아 (내용, 끝다음) 반환."""
    q = raw[i]
    j = i + 1
    while j < len(raw):
        if raw[j] == "\\":
            j += 2
            continue
        if raw[j] == q:
            return raw[i + 1 : j], j + 1
        j += 1
    return None, len(raw)


TPL_KEY = re.compile(r"\btemplate\s*:\s*(?=['\"`])")
HOSTLISTENER = re.compile(r"@HostListener\(\s*['\"]([^'\"]+)['\"]")
HOST_EVENT = re.compile(r"""['"]\(([\w.:\-]+)\)['"]\s*:\s*['"]([^'"]*)['"]""")
NAV = re.compile(r"\b(navigate|navigateByUrl)\s*\(")
OPEN = re.compile(r"\.(open|create)\s*\(\s*([A-Z]\w+)")


def ts_parts(raw, warns):
    tpl = []
    for m in TPL_KEY.finditer(raw):
        s, _ = scan_string(raw, m.end())
        if s is None:
            warns.append("인라인 template 문자열 미종결")
        else:
            tpl.append(s)
    extra = Counter()
    for m in HOSTLISTENER.finditer(raw):
        extra[("host", f"HostListener {m.group(1)}")] += 1
    for hm in re.finditer(r"\bhost\s*:\s*\{", raw):
        block = raw[hm.end(): hm.end() + 2000].split("}")[0]
        for m in HOST_EVENT.finditer(block):
            extra[("host", f"({m.group(1)})={norm(m.group(2))}")] += 1
    for m in NAV.finditer(raw):
        end = balanced(raw, m.end())
        arg = raw[m.end():end] if end > 0 else "?"
        extra[("nav", f"{m.group(1)}({norm(arg)[:160]})")] += 1
    for m in OPEN.finditer(raw):
        extra[("nav", f"{m.group(1)}({m.group(2)})")] += 1
    return "\n".join(tpl), extra


def collect(src):
    result, warnings = {}, {}
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            if f.endswith(".spec.ts") or not f.endswith((".html", ".ts")):
                continue
            p = os.path.join(root, f)
            rel = os.path.relpath(p, src)
            try:
                raw = open(p, encoding="utf-8").read()
            except (UnicodeDecodeError, OSError):
                continue
            w = []
            if f.endswith(".html"):
                found = extract(raw, w)
            else:
                tpl, found = ts_parts(raw, w)
                if tpl:
                    found += extract(tpl, w)
            if w:
                warnings[rel] = w
            if found:
                result[rel] = sorted([k, v, n] for (k, v), n in found.items())
    return result, warnings


def cmd_snapshot(src):
    data, warns = collect(src)
    json.dump({"src": os.path.abspath(src), "files": data, "warnings": warns},
              sys.stdout, ensure_ascii=False, indent=1)
    total = sum(n for v in data.values() for _, _, n in v)
    print(f"\n[ui-contract] {len(data)} files, {total} occurrences, parse warnings {len(warns)}", file=sys.stderr)
    for f, w in warns.items():
        print(f"  ⚠️ {f}: {'; '.join(w)}", file=sys.stderr)


LEDGER = re.compile(r"LOST-OK:\s*(\w+)\s+(.+?)\s+@\s+(\S+)\s+x(\d+)")


def table(snap):
    t = {}
    for f, items in snap["files"].items():
        for k, v, n in items:
            t.setdefault((k, v), Counter())[f] += n
    return t


def cmd_diff(before_p, after_p, ledger_p=None):
    b_snap = json.load(open(before_p, encoding="utf-8"))
    a_snap = json.load(open(after_p, encoding="utf-8"))
    before, after = table(b_snap), table(a_snap)
    waivers = Counter()
    if ledger_p and os.path.exists(ledger_p):
        for m in LEDGER.finditer(open(ledger_p, encoding="utf-8").read()):
            waivers[(m.group(1), norm(m.group(2)), m.group(3))] += int(m.group(4))

    lost, approved, moved = [], [], []
    for item, bf in sorted(before.items()):
        af = after.get(item, Counter())
        drops = {f: bf[f] - af[f] for f in bf if bf[f] > af[f]}
        if not drops:
            continue
        gains = sum(max(0, af[f] - bf[f]) for f in af)
        uncovered = sum(drops.values()) - gains  # 다른 파일로 옮겨간 만큼은 상쇄
        if uncovered <= 0:
            moved.append((item, drops, [f for f in af if af[f] > bf[f]]))
            continue
        # 상쇄 안 된 감소를 파일별 장부 승인으로 덮는다
        left = uncovered
        for f, d in sorted(drops.items()):
            ok = min(d, waivers[(item[0], item[1], f)], left)
            left -= ok
        (approved if left == 0 else lost).append((item, drops, left or uncovered))

    # 원래부터 있던 경고는 기준선 — 이주가 새로 만든 경고만 실패로 본다
    warn_before = b_snap.get("warnings", {})
    warn_after = {f: w for f, w in a_snap.get("warnings", {}).items() if warn_before.get(f) != w}
    print(f"# ui-contract diff — 표식 종류 before {len(before)} / after {len(after)}")
    print(f"LOST(미승인) {len(lost)} · LOST(장부 승인) {len(approved)} · MOVED {len(moved)} · after 파싱 경고 {len(warn_after)}\n")
    if lost:
        print("## ❌ LOST — 복구하거나 장부에 `LOST-OK: <kind> <value> @ <파일> x<N> — 사유`")
        for (k, v), drops, n in lost:
            fs = ", ".join(f"{f}(-{d})" for f, d in drops.items())
            print(f"- [{k}] {v}    미승인 {n}개 ← {fs}")
        print()
    if approved:
        print("## ✅ 장부 승인된 LOST")
        for (k, v), drops, _ in approved:
            print(f"- [{k}] {v}    {', '.join(drops)}")
        print()
    if moved:
        print("## ↪ MOVED — 다른 파일로 이동 (래퍼 분리면 정상, 확인만)")
        for (k, v), drops, to in moved:
            print(f"- [{k}] {v}    {', '.join(drops)} → {', '.join(to)}")
    if warn_after:
        print("\n## ⚠️ 파싱 경고 — 추출이 불완전할 수 있어 관문 실패로 본다")
        for f, w in warn_after.items():
            print(f"- {f}: {'; '.join(w)}")
    sys.exit(1 if lost or warn_after else 0)


def main(argv):
    if len(argv) >= 3 and argv[1] == "snapshot":
        cmd_snapshot(argv[2])
    elif len(argv) >= 4 and argv[1] == "diff":
        ledger = argv[argv.index("--ledger") + 1] if "--ledger" in argv else None
        cmd_diff(argv[2], argv[3], ledger)
    else:
        print(__doc__)
        sys.exit(2)


if __name__ == "__main__":
    main(sys.argv)
