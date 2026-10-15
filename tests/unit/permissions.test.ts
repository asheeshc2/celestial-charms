import { expect, it } from 'vitest';
import { can, assertPermission, type Permission } from '../../src/modules/auth/permissions';
import { ServiceError } from '../../src/lib/errors';
import type { Actor } from '../../src/modules/shared/types';
it('request_manager_cannot_write_stock_or_catalog', () => {
 const actor: Actor = { id: 'fixture', roles: ['REQUEST_MANAGER'] };
 expect(can(actor, 'inventory.write')).toBe(false);
 expect(can(actor, 'catalog.write')).toBe(false);
 expect(() => assertPermission(actor, 'inventory.write')).toThrow(ServiceError);
});
it.each<Permission>(['catalog.read','catalog.write','inventory.read','inventory.write','requests.read','requests.write','settings.read','settings.write','staff.write','audit.read','reopen'])('owner_is_granted_%s', permission => {
 expect(can({id:'fixture',roles:['OWNER']}, permission)).toBe(true);
});
it.each<Permission>(['requests.read','requests.write','settings.read','settings.write','staff.write','audit.read','reopen'])('catalog_manager_is_denied_%s', permission => {
 expect(can({id:'fixture',roles:['CATALOG_MANAGER']},permission)).toBe(false);
 expect(() => assertPermission({id:'fixture',roles:['CATALOG_MANAGER']},permission)).toThrow(ServiceError);
});
it.each<Permission>(['catalog.read','catalog.write','inventory.read','inventory.write'])('catalog_manager_is_granted_%s', permission => expect(can({id:'fixture',roles:['CATALOG_MANAGER']},permission)).toBe(true));
it.each<Permission>(['catalog.read','inventory.read','requests.read','requests.write'])('request_manager_is_granted_%s', permission => expect(can({id:'fixture',roles:['REQUEST_MANAGER']},permission)).toBe(true));
it('empty_or_unknown_roles_fail_closed', () => {
 expect(can({id:'fixture',roles:[]},'catalog.read')).toBe(false);
 expect(can({id:'fixture',roles:['UNKNOWN' as never]},'staff.write')).toBe(false);
});
