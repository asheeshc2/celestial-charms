"""Verified worktree-local Linux x64 Node; never modifies host runtimes."""
import hashlib
import os
from pathlib import Path
import platform
import subprocess
import sys
import tarfile
import urllib.request

root = Path(__file__).resolve().parent.parent
version = '24.21.0'
name = f'node-v{version}-linux-x64'
runtime = root / '.tools' / name
if platform.system() != 'Linux' or platform.machine() not in ('x86_64', 'amd64'):
    raise SystemExit('This pinned runtime supports Linux x64 only; use an isolated Node24 container on other platforms.')
if not (runtime / 'bin/node').is_file():
    download = root / '.tools/node-download'
    download.mkdir(parents=True, exist_ok=True)
    base = f'https://nodejs.org/dist/v{version}/'
    checksums = urllib.request.urlopen(base + 'SHASUMS256.txt', timeout=60).read().decode()
    archive = download / (name + '.tar.xz')
    if not archive.exists():
        urllib.request.urlretrieve(base + archive.name, archive)
    expected = next(line.split()[0] for line in checksums.splitlines() if line.endswith(archive.name))
    if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
        raise SystemExit('Node archive checksum mismatch; refusing extraction.')
    (download / 'SHASUMS256.txt').write_text(checksums)
    with tarfile.open(archive) as bundle:
        bundle.extractall(root / '.tools', filter='data')
    print('Official Node archive checksum verified.', flush=True)
if subprocess.check_output([str(runtime / 'bin/node'), '--version'], text=True).strip() != 'v' + version:
    raise SystemExit('Local runtime does not match the pinned Node version.')
env = os.environ.copy()
env['PATH'] = str(runtime / 'bin') + os.pathsep + env['PATH']
env['NEXT_TELEMETRY_DISABLED'] = '1'
env['BETTER_AUTH_TELEMETRY'] = '0'
env.pop('NODE_ENV', None)
command = sys.argv[1:] or ['node', '--version']
if command[0] == '--':
    command = command[1:]
raise SystemExit(subprocess.call(command, cwd=root, env=env))
