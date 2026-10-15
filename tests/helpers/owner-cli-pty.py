"""Guarded synthetic CLI rehearsal. Never emit input or transcript."""
import json, os, pty, select, sys, time
payload = json.load(sys.stdin)
action = sys.argv[1]
if action not in ('bootstrap','recover'):
    raise SystemExit(2)
pid, fd = pty.fork()
if pid == 0:
    os.execvpe('node', ['node', 'node_modules/tsx/dist/cli.mjs', 'scripts/'+action+'-owner.ts', '--test'], os.environ)
transcript = b''
steps = [('Owner email: ', payload['email']), ('Confirm operation: ', 'BOOTSTRAP OWNER' if action == 'bootstrap' else 'RECOVER OWNER'), ('New password: ', payload['password']), ('Confirm password: ', payload['password'])]
index = 0
status = None
deadline = time.monotonic()+30
while time.monotonic()<deadline:
    if select.select([fd], [], [], 0.1)[0]:
        try:
            data = os.read(fd, 4096)
        except OSError:
            data = b''
        transcript += data
        if index < len(steps) and steps[index][0].encode() in transcript:
            os.write(fd, steps[index][1].encode()+b'\n')
            index += 1
    ended, status = os.waitpid(pid, os.WNOHANG)
    if ended:
        break
else:
    os.kill(pid, 9)
    _, status = os.waitpid(pid, 0)
os.close(fd)
result = {'exitCode': os.waitstatus_to_exitcode(status), 'masked': transcript.count(b'*') >= 24, 'leaked': payload['password'].encode() in transcript, 'completed': index == len(steps)}
print(json.dumps(result))
