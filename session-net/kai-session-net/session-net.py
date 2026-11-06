#!/usr/bin/env python3
"""워크스페이스 세션 수집 — kai-session-net 의 스캔 전용 도구 (읽기만 한다).

~/.claude/projects 전체를 훑어, 작업 폴더(cwd)가 주어진 워크스페이스 안인
Claude Code 세션들의 이름·폴더·최종 기록 시각을 모아 출력한다.

실측 근거 (2026-10-24 직접 확인):
  - 세션 기록: ~/.claude/projects/{cwd 를 - 로 치환}/{uuid}.jsonl
  - 매 레코드에 "cwd":"/실/제/경/로" 필드가 있다 → 폴더명 인코딩 역산 불필요
  - 세션 이름: {"type":"custom-title","customTitle":...} (사용자 /rename),
    없으면 {"type":"agent-name","agentName":...}
  - ListAgents 의 [ref] 는 디스크 어디에도 없다.

실측 근거 (2026-11-06 추가 — 이것이 정본):
  - 살아 있는 세션마다 ~/.claude/sessions/{pid}.json 이 있다:
    {"pid","sessionId","cwd","name","kind","status","messagingSocketPath":"/tmp/cc-socks/{pid}.sock",...}
  - SendMessage 의 to 에 "uds:{messagingSocketPath}" 를 주면 그 세션 하나로 정확히 간다
    (받은 메시지의 from= 이 바로 이 형식이다).
  → 이름·ref 추측 없이 "작업 폴더가 W 안인 살아 있는 세션"만 정확히 골라 주소까지 얻는다.
    다른 프로젝트의 동명 세션은 후보에도 오르지 않는다.

사용:
  session-net.py --workspace /path/to/ws            # 살아 있는 세션(정본) + 최근 기록
  session-net.py --workspace /path/to/ws --json
"""

import argparse
import json
import os
import re
import sys
import time
from datetime import datetime

ROOT = os.path.expanduser('~/.claude/projects')
CWD_RE = re.compile(r'"cwd"\s*:\s*"([^"]*)"')
TS_RE = re.compile(r'"timestamp"\s*:\s*"([^"]+)"')


def first_meta(path):
    """세션 파일 앞쪽에서 cwd 와 시작 시각(첫 timestamp)을 함께 읽는다.
    시작 시각은 ListAgents 의 'started X ago' 와 대조해 동명 ref 를 소거하는 재료다."""
    cwd, start = None, None
    try:
        with open(path, encoding='utf-8') as f:
            for i, line in enumerate(f):
                if i > 50 or (cwd and start):
                    break
                if not cwd:
                    m = CWD_RE.search(line)
                    if m:
                        cwd = m.group(1)
                if not start:
                    m = TS_RE.search(line)
                    if m:
                        start = m.group(1)
    except OSError:
        pass
    return cwd, start


def session_name(path):
    """세션 이름 — custom-title(사용자가 붙인 이름) 우선, agent-name 보조.
    이름 레코드 줄만 골라 파싱해 큰 파일에서도 비용을 낮춘다 (peer-session.py 와 동일)."""
    name = None
    try:
        with open(path, encoding='utf-8') as f:
            for line in f:
                if '"custom-title"' not in line and '"agent-name"' not in line:
                    continue
                try:
                    rec = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if rec.get('type') == 'custom-title' and rec.get('customTitle'):
                    name = rec['customTitle']  # 뒤의 /rename 이 앞의 것을 덮는다
                elif rec.get('type') == 'agent-name' and rec.get('agentName') and not name:
                    name = rec['agentName']
    except OSError:
        pass
    return name


def iter_sessions(days):
    """머신 전체(~/.claude/projects)의 최근 days 일 세션을 (이름 제외하고) 돈다."""
    cutoff = time.time() - days * 86400
    if not os.path.isdir(ROOT):
        return
    for d in os.listdir(ROOT):
        pdir = os.path.join(ROOT, d)
        if not os.path.isdir(pdir):
            continue
        for fn in os.listdir(pdir):
            if not fn.endswith('.jsonl'):
                continue
            path = os.path.join(pdir, fn)
            try:
                mtime = os.path.getmtime(path)
            except OSError:
                continue
            if mtime < cutoff:
                continue
            cwd, start = first_meta(path)
            if not cwd:
                continue
            yield path, fn[:-6], cwd, start, mtime


def scan(workspace, days):
    """최근 days 일 안에 기록된 세션 중 cwd 가 workspace(또는 그 아래)인 것."""
    ws = os.path.realpath(workspace)
    rows = []
    for path, sid, cwd, start, mtime in iter_sessions(days):
        rcwd = os.path.realpath(cwd)
        if rcwd != ws and not rcwd.startswith(ws + os.sep):
            continue
        rows.append({
            'name': session_name(path),
            'cwd': cwd,
            'id': sid,
            'start': start,
            'mtime': mtime,
        })
    # 같은 이름은 최신 기록 하나만 남기되(재시작·과거 세션 파일 정리),
    # 동명 개수를 함께 보고한다 — 같은 워크스페이스 안 동명은 이름 주소 체계의 한계이므로
    # 조용히 버리지 말고 사용자에게 이름 구분을 권해야 한다.
    best = {}
    dup = {}
    for r in rows:
        key = r['name'] or f"(이름없음:{r['id'][:8]})"
        dup[key] = dup.get(key, 0) + 1
        if key not in best or r['mtime'] > best[key]['mtime']:
            best[key] = r
    out = sorted(best.values(), key=lambda r: -r['mtime'])
    for r in out:
        key = r['name'] or f"(이름없음:{r['id'][:8]})"
        r['dup'] = dup[key]  # 1 이면 유일, 2+ 면 같은 이름 기록이 여럿(최신만 표시)
    return out


SESS_DIR = os.path.expanduser('~/.claude/sessions')


def pid_alive(pid):
    try:
        os.kill(int(pid), 0)
        return True
    except (OSError, ValueError, TypeError):
        return False


def live(workspace):
    """살아 있는 세션 레지스트리(~/.claude/sessions/*.json)에서 cwd 가 workspace(또는 그 아래)인 것만.
    다른 워크스페이스 세션은 이름이 같아도 아예 돌려주지 않는다 — 주소는 uds 소켓."""
    ws = os.path.realpath(workspace)
    out = []
    if not os.path.isdir(SESS_DIR):
        return out
    for fn in os.listdir(SESS_DIR):
        if not fn.endswith('.json'):
            continue
        try:
            d = json.load(open(os.path.join(SESS_DIR, fn), encoding='utf-8'))
        except (OSError, json.JSONDecodeError):
            continue
        cwd = d.get('cwd') or ''
        rcwd = os.path.realpath(cwd) if cwd else ''
        if not rcwd or (rcwd != ws and not rcwd.startswith(ws + os.sep)):
            continue
        if not pid_alive(d.get('pid')):
            continue  # 남은 파일(죽은 프로세스)
        sock = d.get('messagingSocketPath')
        if not sock or not os.path.exists(sock):
            continue  # 메시지를 받을 수 없는 세션
        out.append({'name': d.get('name'), 'pid': d.get('pid'), 'cwd': cwd, 'kind': d.get('kind'),
                    'status': d.get('status'), 'sessionId': d.get('sessionId'),
                    'address': f'uds:{sock}'})
    return sorted(out, key=lambda r: (r['name'] or '', r['pid']))


def main():
    ap = argparse.ArgumentParser(description='워크스페이스 안 Claude Code 세션 수집 (읽기 전용)')
    ap.add_argument('--workspace', default=os.getcwd(), help='워크스페이스 루트 (기본: 현재 폴더)')
    ap.add_argument('--days', type=int, default=7, help='기록 스캔: 최근 N일 (기본 7)')
    ap.add_argument('--json', action='store_true', help='JSON 으로 출력')
    args = ap.parse_args()
    ws = os.path.realpath(args.workspace)

    lv = live(ws)
    rec = scan(ws, args.days)
    live_names = {r['name'] for r in lv}
    asleep = [r for r in rec if r['name'] and r['name'] not in live_names]
    if args.json:
        print(json.dumps({'workspace': ws, 'live': lv, 'asleep': asleep}, ensure_ascii=False, indent=1))
        return 0

    print(f"# 워크스페이스: {ws}")
    print("# [살아 있음 — 정본] 주소(address)를 SendMessage 의 to 에 그대로 쓴다. 이 목록 밖으로는 보내지 않는다.")
    if not lv:
        print('  (없음)')
    names = {}
    for r in lv:
        names[r['name']] = names.get(r['name'], 0) + 1
    for r in lv:
        nm = r['name'] or '(이름없음)'
        mark = '  ⚠같은 워크스페이스 안 동명' if names[r['name']] > 1 else ''
        print(f"  {nm:<16} {r['address']:<28} {r['status'] or '':<6} {r['cwd']}{mark}")
    print(f"# [기록만 — 미접속] 최근 {args.days}일 기록이 있으나 지금 살아 있지 않은 세션 (보내지 않는다)")
    if not asleep:
        print('  (없음)')
    for r in asleep:
        ts = datetime.fromtimestamp(r['mtime']).strftime('%m-%d %H:%M')
        print(f"  {r['name']:<16} 마지막 기록 {ts}  {r['cwd']}")
    unnamed = sum(1 for r in lv if not r['name'])
    if unnamed:
        print(f"# 이름 없는 살아 있는 세션 {unnamed}개 — 이름을 붙이고 재실행하면 명부에 오른다")
    return 0


if __name__ == '__main__':
    sys.exit(main())
