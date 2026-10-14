"""Generate ignored, local-only secrets; never overwrite credentials."""
from pathlib import Path
import secrets
root = Path(__file__).resolve().parent.parent
secret_dir = root / '.tools/secrets'
secret_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
for name in ('mysql-root', 'mysql-test'):
    path = secret_dir / name
    if not path.exists():
        path.write_text(secrets.token_hex(32))
        path.chmod(0o600)
password = (secret_dir / 'mysql-test').read_text()
path = root / '.env.test.local'
if not path.exists():
    path.write_text('TEST_PURPOSE=celestial-charms-foundation\nTEST_DATABASE_URL=mysql://cc_test:' + password + '@127.0.0.1:3318/celestial_charms_integration_test\nE2E_DATABASE_URL=mysql://cc_test:' + password + '@127.0.0.1:3318/celestial_charms_e2e_test\nAUTH_SECRET=' + secrets.token_hex(32) + '\nREVIEW_TOKEN_SECRET=' + secrets.token_hex(32) + '\n')
    path.chmod(0o600)
dev_secret = secret_dir / 'mysql-dev'
if not dev_secret.exists():
    dev_secret.write_text(secrets.token_hex(32))
    dev_secret.chmod(0o600)
dev_env = root / '.env.local'
if not dev_env.exists():
    dev_env.write_text('DATABASE_URL=mysql://cc_dev:' + dev_secret.read_text().strip() + '@127.0.0.1:3318/celestial_charms_development\nAUTH_SECRET=' + secrets.token_hex(32) + '\nREVIEW_TOKEN_SECRET=' + secrets.token_hex(32) + '\nAPP_URL=http://127.0.0.1:3100\nMEDIA_ROOT=./storage/media\nPRIVATE_STAGING_ROOT=./storage/staging\n')
    dev_env.chmod(0o600)
import sys
if '--provision' in sys.argv:
    import subprocess, json
    name = 'celestial-charms-foundation-mysql-test-1'
    labels = json.loads(subprocess.check_output(['docker','inspect','--format','{{json .Config.Labels}}',name],text=True))
    if labels.get('com.docker.compose.project.working_dir') != str(root) or labels.get('com.docker.compose.project') != 'celestial-charms-foundation':
        raise SystemExit('Refusing unowned database container.')
    password = dev_secret.read_text().strip()
    sql = "CREATE DATABASE IF NOT EXISTS celestial_charms_development CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs; CREATE USER IF NOT EXISTS 'cc_dev'@'%' IDENTIFIED BY '" + password + "'; GRANT ALL ON celestial_charms_development.* TO 'cc_dev'@'%';"
    result = subprocess.run(['docker','exec','-i',name,'sh','-c','read -r MYSQL_PWD < /run/secrets/mysql-root; export MYSQL_PWD; exec mysql -uroot'],input=sql,text=True,capture_output=True)
    if result.returncode:
        raise SystemExit('Local database provisioning failed; no credentials displayed.')
print('Local dev/test credentials ready (not displayed).')
