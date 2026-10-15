import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { ServiceError } from '../src/lib/errors';
export const TEST_SCHEMAS = [
  'celestial_charms_integration_test',
  'celestial_charms_e2e_test',
] as const;
export const CONTAINER = 'celestial-charms-foundation-mysql-test-1';
export const RESTORE_CONTAINER = 'celestial-charms-foundation-mysql-restore-1';
export function configurationError(): never {
  throw new ServiceError('CONFIGURATION', 'Unsafe local test target.');
}
// Never inspect/print container environment: it may contain credentials.
export function assertOwnedContainer(service: 'mysql-test' | 'mysql-restore' = 'mysql-test'): void {
  const container = service === 'mysql-test' ? CONTAINER : RESTORE_CONTAINER;
  const port = service === 'mysql-test' ? '3318' : '3319';
  const raw = execFileSync(
    'docker',
    [
      'inspect',
      '--format',
      '{{json .Config.Labels}}|{{json .NetworkSettings.Ports}}',
      container,
    ],
    { encoding: 'utf8' },
  );
  const [labels, ports] = raw
    .trim()
    .split('|')
    .map((value) => JSON.parse(value));
  if (
    labels['com.docker.compose.project'] !== 'celestial-charms-foundation' ||
    labels['com.docker.compose.service'] !== service ||
    labels['com.docker.compose.project.working_dir'] !== resolve('.') ||
    ports['3306/tcp']?.length !== 1 ||
    ports['3306/tcp'][0].HostIp !== '127.0.0.1' ||
    ports['3306/tcp'][0].HostPort !== port
  )
    configurationError();
}
