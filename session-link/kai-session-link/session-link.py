#!/usr/bin/env python3
"""워크스페이스 세션 보관 — kai-session-link 의 실행 도구.

Claude Code 세션 기록(~/.claude/projects/<인코딩된 cwd>/<uuid>.jsonl + <uuid>/)을
워크스페이스 폴더(<W>/.claude-sessions/)로 옮기고, 원래 자리에는 심볼릭 링크를 남긴다.
→ 기록의 수명이 프로젝트 폴더와 같아진다 (폴더를 지우면 기록도 지워진다).

실측 근거 (2026-10-29 직접 확인):
  - 링크된 jsonl 을 `claude -r <id>` 로 이어 열면 링크를 따라 읽고, 새 기록도
    링크 대상(원본)에 붙는다. 이어 쓴 뒤에도 링크는 그대로 남는다.
  - 매 레코드에 "cwd" 필드가 있다 → 폴더명 인코딩(/→-)은 손실이라 역산하지 않는다.
  - 세션 이름: custom-title(사용자 /rename · -n) > agent-name
  - 살아 있는 세션: ~/.claude/sessions/<pid>.json (pid 가 살아 있으면 실행 중)
  - 내장 디스크 → 외장 디스크 이동은 복사+삭제다. 실행 중인 세션을 옮기면
    그 사이 쓴 기록을 잃을 수 있으므로 실행 중인 세션은 절대 옮기지 않는다.

사용:
  session-link.py scan   [--workspace W] [--json]
  session-link.py link    [--workspace W] [--dry-run]
  session-link.py restore [--workspace W]
  session-link.py delete --workspace W --id <uuid 또는 앞 8자리> [--id ...] --yes
"""

import argparse
import filecmp
import json
import os
import re
import shutil
import sys
import time
from datetime import datetime

ROOT = os.path.expanduser('~/.claude/projects')
SESSIONS_DIR = os.path.expanduser('~/.claude/sessions')
STORE = '.claude-sessions'
CWD_RE = re.compile(r'"cwd"\s*:\s*"([^"]*)"')
UUID_RE = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
# 방금 쓰인 파일은 sessions/*.json 판정과 무관하게 건너뛴다 (이중 안전장치)
RECENT_SEC = 120


def first_cwd(path):
    """세션 파일 앞쪽에서 cwd 를 찾는다."""
    try:
        with open(path, encoding='utf-8', errors='ignore') as f:
            for i, line in enumerate(f):
                if i > 50:
                    break
                m = CWD_RE.search(line)
                if m:
                    return m.group(1)
    except OSError:
        pass
    return None


def session_name(path):
    """custom-title 우선, 없으면 agent-name. 이름 레코드 줄만 파싱해 큰 파일도 싸게 읽는다."""
    title, agent = None, None
    try:
        with open(path, encoding='utf-8', errors='ignore') as f:
            for line in f:
                if '"custom-title"' in line or '"agent-name"' in line:
                    try:
                        rec = json.loads(line)
                    except ValueError:
                        continue
                    if rec.get('type') == 'custom-title' and rec.get('customTitle'):
                        title = rec['customTitle']
                    elif rec.get('type') == 'agent-name' and rec.get('agentName'):
                        agent = rec['agentName']
    except OSError:
        pass
    return title or agent or ''


def live_session_ids():
    """지금 실행 중인 세션 id 집합."""
    ids = set()
    if not os.path.isdir(SESSIONS_DIR):
        return ids
    for fn in os.listdir(SESSIONS_DIR):
        if not fn.endswith('.json'):
            continue
        try:
            with open(os.path.join(SESSIONS_DIR, fn), encoding='utf-8') as f:
                d = json.load(f)
            os.kill(int(d['pid']), 0)
            ids.add(d['sessionId'])
        except (OSError, ValueError, KeyError, TypeError):
            continue
    return ids


def tree_size(path):
    """파일·폴더 크기 (링크는 따라가서 실제 크기를 잰다)."""
    if os.path.isfile(path):
        return os.path.getsize(path)
    total = 0
    for dirpath, _, files in os.walk(path, followlinks=True):
        for fn in files:
            try:
                total += os.path.getsize(os.path.join(dirpath, fn))
            except OSError:
                pass
    return total


def human(n):
    for unit in ('B', 'KB', 'MB', 'GB'):
        if n < 1024 or unit == 'GB':
            return f'{n:.0f}{unit}' if unit == 'B' else f'{n:.1f}{unit}'
        n /= 1024


def store_subdir(workspace, cwd):
    """세션 cwd 를 워크스페이스 기준 상대경로로 바꿔 보관 하위 폴더를 정한다."""
    rel = os.path.relpath(cwd, workspace)
    return '_root' if rel == '.' else rel


def in_workspace(cwd, workspace):
    return cwd == workspace or cwd.startswith(workspace + os.sep)


def collect(workspace):
    """워크스페이스(와 하위 폴더)에서 연 세션을 모두 모은다."""
    live = live_session_ids()
    now = time.time()
    rows = []
    for proj in sorted(os.listdir(ROOT)):
        pdir = os.path.join(ROOT, proj)
        if not os.path.isdir(pdir):
            continue
        for fn in os.listdir(pdir):
            if not fn.endswith('.jsonl'):
                continue
            sid = fn[:-6]
            if not UUID_RE.match(sid):
                continue
            jpath = os.path.join(pdir, fn)
            if not os.path.exists(jpath):
                # 링크가 끊겼다 (외장 디스크 분리 또는 대상 삭제)
                rows.append(dict(id=sid, name='', cwd='', proj_dir=pdir, status='broken',
                                 size=0, mtime=0, target=os.readlink(jpath)))
                continue
            cwd = first_cwd(jpath)
            if not cwd or not in_workspace(os.path.realpath(cwd), workspace) and not in_workspace(cwd, workspace):
                continue
            # 폴더 단위 링크(현행)와 파일 단위 링크(구판) 모두 "보관됨"이다
            linked = os.path.islink(pdir) or os.path.islink(jpath)
            mtime = os.path.getmtime(jpath)
            if linked:
                status = 'linked'
            elif sid in live:
                status = 'live'
            elif now - mtime < RECENT_SEC:
                status = 'recent'
            else:
                status = 'pending'
            sdir = os.path.join(pdir, sid)
            size = tree_size(jpath) + (tree_size(sdir) if os.path.isdir(sdir) else 0)
            rows.append(dict(id=sid, name=session_name(jpath), cwd=cwd, proj_dir=pdir,
                             status=status, size=size, mtime=mtime,
                             target=os.path.realpath(jpath) if linked else None))
    rows.sort(key=lambda r: r['mtime'], reverse=True)
    return rows


STATUS_LABEL = {
    'linked': '🔗 보관됨',
    'pending': '📦 옮길 대상',
    'live': '🟢 실행 중(건너뜀)',
    'recent': '⏳ 방금 쓰임(건너뜀)',
    'broken': '⚠️ 링크 끊김',
    'moved': '✅ 이번에 옮김',
    'failed': '❌ 실패',
}


def print_table(rows, workspace):
    total = sum(r['size'] for r in rows)
    print(f'워크스페이스: {workspace}')
    print(f'세션 {len(rows)}개 · 합계 {human(total)}\n')
    print('| 이름 | 세션 ID | 폴더 | 마지막 수정 | 크기 | 상태 |')
    print('|---|---|---|---|---|---|')
    for r in rows:
        when = datetime.fromtimestamp(r['mtime']).strftime('%Y-%m-%d %H:%M') if r['mtime'] else '-'
        folder = store_subdir(workspace, r['cwd']) if r['cwd'] else '-'
        print(f"| {r['name'] or '(이름 없음)'} | `{r['id']}` | {folder} | {when} | "
              f"{human(r['size'])} | {STATUS_LABEL.get(r['status'], r['status'])} |")


def same_tree(a, b):
    """두 폴더의 파일 내용이 전부 같은지 확인한다."""
    cmp = filecmp.dircmp(a, b)
    if cmp.left_only or cmp.right_only or cmp.funny_files:
        return False
    _, mismatch, errors = filecmp.cmpfiles(a, b, cmp.common_files, shallow=False)
    if mismatch or errors:
        return False
    return all(same_tree(os.path.join(a, d), os.path.join(b, d)) for d in cmp.common_dirs)


def swap_to_link(src, dst):
    """src 를 dst 를 가리키는 심볼릭 링크로 바꾼다."""
    if os.path.isdir(src) and not os.path.islink(src):
        bak = os.path.join(os.path.dirname(src), '.' + os.path.basename(src) + '.bak')
        os.rename(src, bak)
        try:
            os.symlink(dst, src)
        except OSError:
            os.rename(bak, src)
            raise
        shutil.rmtree(bak)
    else:
        # 파일은 임시 링크를 만든 뒤 rename 으로 원자적으로 덮어쓴다
        tmp = os.path.join(os.path.dirname(src), '.' + os.path.basename(src) + '.lnk')
        if os.path.lexists(tmp):
            os.remove(tmp)
        os.symlink(dst, tmp)
        os.rename(tmp, src)


def restore_path(link):
    """심볼릭 링크를 그 대상의 실제 복사본으로 되돌린다. 대상(보관본)은 검증 후 지운다."""
    target = os.path.realpath(link)
    parent = os.path.dirname(link)
    tmp = os.path.join(parent, '.' + os.path.basename(link) + '.restore')
    if os.path.lexists(tmp):
        raise RuntimeError(f'임시 경로가 이미 있음: {tmp}')
    if os.path.isdir(target):
        shutil.copytree(target, tmp, symlinks=True)
        if not same_tree(target, tmp):
            shutil.rmtree(tmp)
            raise RuntimeError(f'복원본 내용 불일치: {link}')
        os.remove(link)
        os.rename(tmp, link)
        shutil.rmtree(target)
    else:
        shutil.copy2(target, tmp)
        if not filecmp.cmp(target, tmp, shallow=False):
            os.remove(tmp)
            raise RuntimeError(f'복원본 내용 불일치: {link}')
        os.rename(tmp, link)
        os.remove(target)


def link_dir(pdir, workspace, rows, dry):
    """프로젝트 폴더 통째로 워크스페이스로 옮기고 링크를 건다.

    파일 단위 링크는 `claude -r` 목록에서 사라진다 (목록이 Dirent.isFile() 로 걸러
    링크를 버린다 — 2026-10-29 실측·소스 확인). 폴더를 링크하면 그 안의 파일은
    진짜 파일이라 목록에 보이고, 이후 새 세션도 자동으로 워크스페이스에 쌓인다.
    """
    if os.path.islink(pdir):
        return 'already'
    ids = {r['id'] for r in rows if r['proj_dir'] == pdir}
    live = live_session_ids()
    busy = [r for r in rows if r['proj_dir'] == pdir and r['status'] in ('live', 'recent')]
    # 폴더 안에는 워크스페이스 밖 cwd 의 세션이 있을 수 있다 — 그것도 실행 중이면 안 된다
    for fn in os.listdir(pdir):
        sid = fn[:-6] if fn.endswith('.jsonl') else None
        if sid and sid not in ids and (sid in live or time.time() - os.path.getmtime(os.path.join(pdir, fn)) < RECENT_SEC):
            busy.append(dict(id=sid))
    if busy:
        return 'busy:' + ','.join(b['id'][:8] for b in busy)
    if any(os.path.islink(os.path.join(pdir, fn)) for fn in os.listdir(pdir)):
        return 'filelinks'
    if dry:
        return 'pending'

    dst = os.path.join(workspace, STORE, os.path.basename(pdir))
    if os.path.lexists(dst):
        raise RuntimeError(f'보관 위치에 이미 있음: {dst}')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copytree(pdir, dst, symlinks=True)
    if not same_tree(pdir, dst):
        shutil.rmtree(dst)
        raise RuntimeError('복사본 내용 불일치')

    # 옮기는 사이에 세션이 열렸는지 마지막으로 확인한다
    if any(sid in live_session_ids() for sid in ids):
        shutil.rmtree(dst)
        return 'busy:race'
    swap_to_link(pdir, dst)
    return 'moved'


def ensure_gitignore(workspace):
    """워크스페이스가 git 저장소면 보관 폴더를 .gitignore 에 넣는다 (기록에 비밀값이 있다)."""
    if not os.path.isdir(os.path.join(workspace, '.git')):
        return None
    gi = os.path.join(workspace, '.gitignore')
    line = f'/{STORE}/'
    existing = ''
    if os.path.exists(gi):
        with open(gi, encoding='utf-8') as f:
            existing = f.read()
        if any(l.strip() in (line, STORE, STORE + '/', '/' + STORE) for l in existing.splitlines()):
            return 'exists'
    with open(gi, 'a', encoding='utf-8') as f:
        if existing and not existing.endswith('\n'):
            f.write('\n')
        f.write(f'\n# Claude Code 세션 기록 (kai-session-link) — 비밀값이 들어 있다\n{line}\n')
    return 'added'


def write_index(workspace, rows):
    """보관 폴더에 이름↔ID 색인을 남긴다 — 링크가 끊겨도 무엇이 무엇인지 알 수 있게."""
    store = os.path.join(workspace, STORE)
    if not os.path.isdir(store):
        return
    with open(os.path.join(store, 'INDEX.md'), 'w', encoding='utf-8') as f:
        f.write(f'# 세션 색인\n\n갱신 {datetime.now():%Y-%m-%d %H:%M} · kai-session-link 가 자동으로 쓴다\n\n')
        f.write('| 이름 | 세션 ID | 폴더 | 마지막 수정 | 크기 | 상태 |\n|---|---|---|---|---|---|\n')
        for r in rows:
            when = datetime.fromtimestamp(r['mtime']).strftime('%Y-%m-%d %H:%M') if r['mtime'] else '-'
            folder = store_subdir(workspace, r['cwd']) if r['cwd'] else '-'
            f.write(f"| {r['name'] or '(이름 없음)'} | `{r['id']}` | {folder} | {when} | "
                    f"{human(r['size'])} | {STATUS_LABEL.get(r['status'], r['status'])} |\n")
        f.write(f'\n이어 열기: 해당 폴더에서 `claude -r <세션 ID>`\n')


def resolve_ids(rows, wanted):
    found = []
    for w in wanted:
        hits = [r for r in rows if r['id'] == w or r['id'].startswith(w)]
        if len(hits) != 1:
            raise SystemExit(f'❌ ID "{w}" 에 맞는 세션이 {len(hits)}개입니다 (정확히 1개여야 함)')
        found.append(hits[0])
    return found


def delete_one(row, workspace):
    """원본(보관 폴더)과 링크를 함께 지운다. 실행 중인 세션은 지우지 않는다."""
    sid, pdir = row['id'], row['proj_dir']
    if sid in live_session_ids():
        return '🟢 실행 중이라 건너뜀'
    store = os.path.realpath(os.path.join(workspace, STORE))
    for name in (sid + '.jsonl', sid):
        p = os.path.join(pdir, name)
        if os.path.islink(p):
            target = os.path.realpath(p)
            # 보관 폴더 밖을 가리키는 링크면 대상은 건드리지 않는다
            if target.startswith(store + os.sep) and os.path.lexists(target):
                shutil.rmtree(target) if os.path.isdir(target) else os.remove(target)
            os.remove(p)
        elif os.path.isdir(p):
            shutil.rmtree(p)
        elif os.path.exists(p):
            os.remove(p)
    return '🗑️ 삭제됨'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('command', choices=['scan', 'link', 'restore', 'delete'])
    ap.add_argument('--workspace', default=os.getcwd())
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--id', action='append', default=[])
    ap.add_argument('--yes', action='store_true')
    a = ap.parse_args()

    workspace = os.path.realpath(a.workspace)
    if not os.path.isdir(workspace):
        raise SystemExit(f'❌ 워크스페이스가 없습니다: {workspace}')
    rows = collect(workspace)

    if a.command == 'scan':
        if a.json:
            print(json.dumps(rows, ensure_ascii=False, indent=1))
        else:
            print_table(rows, workspace)
        return

    if a.command == 'link':
        pdirs = sorted({r['proj_dir'] for r in rows})
        for pdir in pdirs:
            label = os.path.basename(pdir)
            try:
                res = link_dir(pdir, workspace, rows, a.dry_run)
            except Exception as e:  # 한 폴더가 실패해도 나머지는 계속한다
                print(f'❌ {label}: {e}', file=sys.stderr)
                continue
            if res == 'moved':
                print(f'✅ 옮기고 링크함: {label}')
            elif res == 'already':
                print(f'🔗 이미 링크됨: {label}')
            elif res == 'pending':
                print(f'📦 옮길 대상(dry-run): {label}')
            elif res == 'filelinks':
                print(f'⚠️ 파일 단위 링크(구판)가 있음 — 먼저 restore: {label}')
            elif res.startswith('busy'):
                print(f'⏸️ 실행 중인 세션이 있어 건너뜀 ({res[5:]}): {label}\n'
                      f'   → 이 폴더의 세션을 모두 닫고, 다른 폴더의 세션에서 --workspace 로 다시 실행')
        rows = collect(workspace)
        print()
        if not a.dry_run:
            gi = ensure_gitignore(workspace)
            if gi == 'added':
                print(f'✓ .gitignore 에 /{STORE}/ 추가\n')
            write_index(workspace, rows)
        print_table(rows, workspace)
        return

    if a.command == 'restore':
        # 폴더 단위 링크를 실제 폴더로 되돌린다
        for pdir in sorted({r['proj_dir'] for r in rows if os.path.islink(r['proj_dir'])}):
            if any(r['status'] == 'live' or r['id'] in live_session_ids()
                   for r in collect(workspace) if r['proj_dir'] == pdir):
                print(f'🟢 실행 중인 세션이 있어 건너뜀: {os.path.basename(pdir)}')
                continue
            try:
                restore_path(pdir)
                print(f'↩️ 폴더 복원: {os.path.basename(pdir)}')
            except Exception as e:
                print(f'❌ {pdir}: {e}', file=sys.stderr)
        rows = collect(workspace)
        # 파일 단위로 링크된 세션(구판)을 실제 파일로 되돌린다
        for r in rows:
            if r['status'] != 'linked':
                continue
            if r['id'] in live_session_ids():
                print(f"🟢 실행 중이라 건너뜀: {r['id']}")
                continue
            try:
                for name in (r['id'] + '.jsonl', r['id']):
                    p = os.path.join(r['proj_dir'], name)
                    if os.path.islink(p):
                        restore_path(p)
                r['status'] = 'pending'
                print(f"↩️ 복원: {r['name'] or '(이름 없음)'} `{r['id']}`")
            except Exception as e:
                print(f"❌ {r['id']}: {e}", file=sys.stderr)
        print()
        print_table(collect(workspace), workspace)
        return

    if a.command == 'delete':
        if not a.id:
            raise SystemExit('❌ --id 로 지울 세션을 지정하세요')
        targets = resolve_ids(rows, a.id)
        if not a.yes:
            for r in targets:
                print(f"삭제 예정: {r['name'] or '(이름 없음)'} `{r['id']}` {human(r['size'])}")
            print('\n실제로 지우려면 --yes 를 붙이세요')
            return
        for r in targets:
            print(f"{delete_one(r, workspace)}: {r['name'] or '(이름 없음)'} `{r['id']}` {human(r['size'])}")
        write_index(workspace, collect(workspace))


if __name__ == '__main__':
    main()
