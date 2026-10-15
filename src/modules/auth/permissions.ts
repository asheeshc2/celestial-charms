import type { Actor } from '../shared/types';
export type Permission = 'catalog.read' | 'catalog.write' | 'inventory.read' | 'inventory.write' | 'requests.read' | 'requests.write' | 'settings.read' | 'settings.write' | 'staff.write' | 'audit.read' | 'reopen';
import { ServiceError } from '../../lib/errors';
const grants: Record<string, readonly Permission[]> = {
 OWNER: ['catalog.read','catalog.write','inventory.read','inventory.write','requests.read','requests.write','settings.read','settings.write','staff.write','audit.read','reopen'],
 CATALOG_MANAGER: ['catalog.read','catalog.write','inventory.read','inventory.write'],
 REQUEST_MANAGER: ['catalog.read','inventory.read','requests.read','requests.write'],
};
export function can(actor: Actor, permission: Permission): boolean { return actor.roles.some(role => grants[role]?.includes(permission) === true); }
export function assertPermission(actor: Actor, permission: Permission): void {
 if (!can(actor, permission)) throw new ServiceError('FORBIDDEN','This action is not permitted.');
}
