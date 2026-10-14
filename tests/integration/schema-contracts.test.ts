import { afterAll, beforeAll, expect, it } from 'vitest';
import type { RowDataPacket } from 'mysql2';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import type { AppDb } from '../../src/db/client';
let db: AppDb;
beforeAll(async () => { db = await getTestDb(); await resetTestDatabase(db); });
afterAll(async () => { await db.$client.end(); });
// Catches omitted foundational relations, nullable unknown quotes, FK and bounds drift.
it('has coherent foundation relations, not payment or booking tables', async () => {
 const [rows] = await db.$client.query<RowDataPacket[]>('SELECT TABLE_NAME name FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE()');
 expect(rows.map(r=>r.name)).toEqual(expect.arrayContaining(['role','user_role','category','product_category','collection','product_collection','media_asset','product_media','inventory_adjustment','content_page','business_setting','rate_limit_record','request_quote','quote_item']));
 expect(rows.map(r=>r.name)).not.toContain('payment');
 expect(rows.map(r=>r.name)).not.toContain('booking');
});
it('stores unknown shipping and tax as null and rejects orphan quote items', async () => {
 const [tables] = await db.$client.query<RowDataPacket[]>("SELECT TABLE_NAME name FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_request'");
 expect(tables).toHaveLength(1);
 await db.$client.execute("INSERT INTO order_request (id,reference,submission_key,fingerprint,contact_name,email,phone,state,pin_code,status,policy_version) VALUES ('snapshot-request','REF-SYNTHETIC','synthetic-key','synthetic-fingerprint','Synthetic contact','guest@example.invalid','9999999999','Delhi','110001','AWAITING_REVIEW','synthetic-v1')");
 await db.$client.execute("INSERT INTO request_quote (id,request_id,version,merchandise_minor) VALUES ('snapshot-quote','snapshot-request',1,100)");
 const [quotes] = await db.$client.query<RowDataPacket[]>("SELECT shipping_minor,tax_minor,total_minor FROM request_quote WHERE id='snapshot-quote'");
 expect(quotes).toMatchObject([{ shipping_minor:null,tax_minor:null,total_minor:null }]);
 await expect(db.$client.execute("INSERT INTO quote_item (id,quote_id,request_item_id,quantity,unit_price_minor) VALUES ('orphan','snapshot-quote','missing',1,100)")).rejects.toMatchObject({ code:'ER_NO_REFERENCED_ROW_2' });
});
