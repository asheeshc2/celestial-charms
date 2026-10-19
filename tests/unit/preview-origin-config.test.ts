import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';

function allowedDevOrigins(nodeEnv: 'development' | 'production' | 'test', appUrl: string) {
  return JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', "import config from './next.config.ts'; process.stdout.write(JSON.stringify(config.allowedDevOrigins ?? []));"], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: nodeEnv, APP_URL: appUrl, PLAYWRIGHT_CAPTURE_SMTP: 'false' },
    encoding: 'utf8',
  })) as string[];
}

describe('preview-only Next dev HMR origin', () => {
  it('allows the exact preview loopback hostname in dev', () => {
    expect(allowedDevOrigins('development', 'http://127.0.0.1:3102')).toEqual(['127.0.0.1']);
  });
  it('does not broaden another development origin', () => {
    expect(allowedDevOrigins('development', 'http://127.0.0.1:3101')).toEqual([]);
  });
  it('does not broaden production', () => {
    expect(allowedDevOrigins('production', 'http://127.0.0.1:3102')).toEqual([]);
  });
});
