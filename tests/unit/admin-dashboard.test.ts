// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen,within} from '@testing-library/react';
import AdminPage from '../../src/app/admin/page';
const {actor,counts,gates}=vi.hoisted(()=>({
 actor:vi.fn(),counts:vi.fn(),gates:vi.fn(),
}));
vi.mock('../../src/modules/auth/page-actor',()=>({requirePageActor:actor}));
vi.mock('../../src/modules/auth/runtime',()=>({getAuthRuntime:()=>({db:{}})}));
vi.mock('../../src/modules/reports/queries',()=>({getDashboardCounts:counts}));
vi.mock('../../src/modules/content/launch-gates',()=>({getLaunchGates:gates}));
vi.mock('next/navigation',()=>({useRouter:()=>({replace:()=>{},refresh:()=>{}})}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('groups real counts and reports every launch blocker in readable language',async()=>{
 actor.mockResolvedValue({id:'synthetic-owner',roles:['OWNER']});
 counts.mockResolvedValue({publishedProducts:3,lowStock:2,lowCapacity:0,requestCounts:{AWAITING_REVIEW:5,IN_REVIEW:1,QUOTED:0,DECLINED:2,CANCELLED:0}});
 gates.mockResolvedValue({ready:false,missing:['CONTACT_EMAIL','PRIVACY_POLICY','TERMS_POLICY','SHIPPING_POLICY','DAMAGE_RETURNS_POLICY','SHIPPING_CONFIGURATION','TAX_CONFIGURATION']});
 render(await AdminPage());
 const activity=screen.getByRole('region',{name:'Actual activity'});
 const published=within(activity).getByText('Published products');
 expect(published.closest('div')?.textContent).toContain('3');
 expect(within(activity).getByText('Low capacity').closest('div')?.textContent).toContain('0');
 expect(within(activity).getByText('Awaiting review').closest('div')?.textContent).toContain('5');
 const launch=screen.getByRole('region',{name:'Launch configuration'});
 expect(within(launch).getAllByRole('listitem')).toHaveLength(7);
 expect(launch.textContent).toMatch(/contact email/i);
 expect(launch.textContent).toMatch(/shipping configuration/i);
 expect(launch.textContent).toMatch(/tax configuration/i);
 expect(launch.textContent).toMatch(/blocked/i);
 expect(document.body.textContent).not.toMatch(/AWAITING_REVIEW|CONTACT_EMAIL|SHIPPING_CONFIGURATION/);
 expect(document.body.textContent).toMatch(/not confirmed or paid orders/i);
});
it('does not invent zero counts or settings access for a catalog-only actor',async()=>{
 actor.mockResolvedValue({id:'synthetic-catalog',roles:['CATALOG_MANAGER']});
 counts.mockResolvedValue({publishedProducts:0,lowStock:1,lowCapacity:2});
 render(await AdminPage());
 expect(screen.queryByRole('link',{name:'Mail delivery'})).toBeNull();
 expect(screen.queryByRole('region',{name:'Launch configuration'})).toBeNull();
 expect(screen.queryByRole('heading',{name:'Requests by status'})).toBeNull();
 expect(document.body.textContent).toMatch(/Catalog manager/);
 expect(document.body.textContent).not.toMatch(/CATALOG_MANAGER/);
});
