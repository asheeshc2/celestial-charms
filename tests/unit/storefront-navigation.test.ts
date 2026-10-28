// @vitest-environment jsdom
import React from 'react';
import {renderToString} from 'react-dom/server';
import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {FilterPanel} from '../../src/modules/catalog/components/FilterPanel';
import {Header} from '../../src/components/Header';
import {CART_KEY,readCart,writeCart} from '../../src/modules/cart/browser-store';
const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const categories=[{name:'Crystals',slug:'crystals'},{name:'Herbs & Botanicals',slug:'herbs'}];
beforeEach(()=>{localStorage.clear();});
afterEach(()=>{cleanup();vi.restoreAllMocks();localStorage.clear();});
it('shows direct category destinations and search, keeping closed accounts out of utilities',()=>{
 render(React.createElement(Header,{categories,accountAvailable:false}));
 const nav=screen.getByRole('navigation',{name:'Shop by category'});
 expect(within(nav).getByRole('link',{name:'Shop all'}).getAttribute('href')).toBe('/shop');
 expect(within(nav).getByRole('link',{name:'Crystals'}).getAttribute('href')).toBe('/categories/crystals');
 expect(screen.queryByRole('link',{name:'Account'})).toBeNull();
 const search=screen.getByRole('search',{name:'Search catalog'});
 expect(search.getAttribute('action')).toBe('/shop');expect(search.getAttribute('method')).toBe('get');
 expect(within(search).getByRole('searchbox').getAttribute('maxlength')).toBe('120');
 expect(screen.getByRole('link',{name:'Cart, 0 items'})).toBeTruthy();
});
it('shows available account separately from product categories',()=>{
 render(React.createElement(Header,{categories,accountAvailable:true}));
 expect(screen.getByRole('link',{name:'Account'}).closest('nav')?.getAttribute('aria-label')).not.toBe('Shop by category');
});
it('keeps additional category destinations reachable and supports zero categories',()=>{
 const {rerender}=render(React.createElement(Header,{categories:[]}));
 expect(screen.getByRole('link',{name:'Shop all'})).toBeTruthy();
 rerender(React.createElement(Header,{categories:Array.from({length:100},(_,i)=>({name:`Category ${i}`,slug:`category-${i}`}))}));
 expect(screen.getByRole('link',{name:'All categories'}).getAttribute('href')).toBe('/shop#categories');
});
it('menu lists product types immediately, closes on Escape with focus restored and closes on navigation',()=>{
 render(React.createElement(Header,{categories}));
 const toggle=screen.getByRole('button',{name:'Open navigation'});fireEvent.click(toggle);
 const nav=screen.getByRole('navigation',{name:'Mobile navigation'});
 const link=within(nav).getByRole('link',{name:'Crystals'});link.focus();fireEvent.keyDown(link,{key:'Escape'});
 expect(screen.queryByRole('navigation',{name:'Mobile navigation'})).toBeNull();expect(document.activeElement).toBe(toggle);
 fireEvent.click(toggle);const destination=within(screen.getByRole('navigation',{name:'Mobile navigation'})).getByRole('link',{name:'Crystals'});destination.addEventListener('click',event=>event.preventDefault());fireEvent.click(destination);
 expect(screen.queryByRole('navigation',{name:'Mobile navigation'})).toBeNull();
});
it('renders a stable zero server count without accessing browser storage',()=>{
 const get=vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new Error('blocked')});
 expect(renderToString(React.createElement(Header))).toContain('Cart, 0 items');expect(get).not.toHaveBeenCalled();
});
it('counts normalized quantities on mount, after successful writes and acknowledgement clears',()=>{
 localStorage.setItem(CART_KEY,JSON.stringify({version:1,lines:[{variantId:id,quantity:2},{variantId:id,quantity:3},{variantId:other,quantity:1}]}));
 render(React.createElement(Header));expect(screen.getByRole('link',{name:'Cart, 6 items'})).toBeTruthy();
 act(()=>writeCart(localStorage,[{variantId:id,quantity:7}]));expect(screen.getByRole('link',{name:'Cart, 7 items'})).toBeTruthy();
 act(()=>writeCart(localStorage,[]));expect(screen.getByRole('link',{name:'Cart, 0 items'})).toBeTruthy();
});
it('emits a change only after storage succeeds, preserving the badge and exceptions on write failure',()=>{
 writeCart(localStorage,[{variantId:id,quantity:2}]);render(React.createElement(Header));
 const events:number[]=[];const listener=()=>events.push(readCart(localStorage)[0]?.quantity??0);
 window.addEventListener('celestial-charms-cart-changed',listener);
 try{
  act(()=>writeCart(localStorage,[{variantId:id,quantity:3}]));expect(events).toEqual([3]);
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('quota')});
  expect(()=>writeCart(localStorage,[])).toThrow('quota');expect(events).toEqual([3]);
  expect(screen.getByRole('link',{name:'Cart, 3 items'})).toBeTruthy();
 }finally{window.removeEventListener('celestial-charms-cart-changed',listener);}
});
it('reacts to other-tab changes and clear but ignores session or unrelated storage',()=>{
 render(React.createElement(Header));localStorage.setItem(CART_KEY,JSON.stringify({version:1,lines:[{variantId:id,quantity:4}]}));
 act(()=>window.dispatchEvent(new StorageEvent('storage',{key:'unrelated',storageArea:localStorage})));expect(screen.getByRole('link',{name:'Cart, 0 items'})).toBeTruthy();
 act(()=>window.dispatchEvent(new StorageEvent('storage',{key:CART_KEY,storageArea:sessionStorage})));expect(screen.getByRole('link',{name:'Cart, 0 items'})).toBeTruthy();
 act(()=>window.dispatchEvent(new StorageEvent('storage',{key:CART_KEY,storageArea:localStorage})));expect(screen.getByRole('link',{name:'Cart, 4 items'})).toBeTruthy();
 localStorage.clear();act(()=>window.dispatchEvent(new StorageEvent('storage',{key:null,storageArea:localStorage})));expect(screen.getByRole('link',{name:'Cart, 0 items'})).toBeTruthy();
});
it.each(['bad json',JSON.stringify({version:2,lines:[]}),JSON.stringify({version:1,lines:[{variantId:id,quantity:100}]})])('tolerates malformed persisted carts: %s',raw=>{
 localStorage.setItem(CART_KEY,raw);render(React.createElement(Header));expect(screen.getByRole('link',{name:'Cart, 0 items'})).toBeTruthy();
});
it('does not crash when access to localStorage itself is denied',()=>{
 vi.spyOn(window,'localStorage','get').mockImplementation(()=>{throw new Error('denied')});
 expect(()=>render(React.createElement(Header))).not.toThrow();expect(screen.getByRole('link',{name:'Cart, 0 items'})).toBeTruthy();
});

it('retains the persisted count when normalized write validation rejects a quantity',()=>{
 writeCart(localStorage,[{variantId:id,quantity:1}]);render(React.createElement(Header));
 expect(()=>writeCart(localStorage,[{variantId:id,quantity:100}])).toThrow();
 expect(screen.getByRole('link',{name:'Cart, 1 item'})).toBeTruthy();
});
it('removes listeners on unmount and collapses mobile disclosure after resize',()=>{
 const {unmount}=render(React.createElement(Header,{categories}));
 fireEvent.click(screen.getByRole('button',{name:'Open navigation'}));
 act(()=>window.dispatchEvent(new Event('resize')));expect(screen.queryByRole('navigation',{name:'Mobile navigation'})).toBeNull();
 unmount();expect(()=>writeCart(localStorage,[])).not.toThrow();
});

it('does not advertise client-only controls as usable until hydration attaches their handlers',()=>{
 const query={sort:'featured' as const,page:1,pageSize:12};
 const server=document.createElement('div');server.innerHTML=renderToString(React.createElement(React.Fragment,null,React.createElement(Header),React.createElement(FilterPanel,{query})));
 expect(server.querySelector<HTMLButtonElement>('button[aria-controls="mobile-navigation"]')!.disabled).toBe(true);
 expect(server.querySelector<HTMLSelectElement>('select[name="sort"]')!.disabled).toBe(true);
 expect([...server.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent?.includes('Show filters'))!.disabled).toBe(true);
 render(React.createElement(React.Fragment,null,React.createElement(Header),React.createElement(FilterPanel,{query})));
 expect((screen.getByRole('button',{name:'Open navigation'}) as HTMLButtonElement).disabled).toBe(false);
 expect((screen.getByLabelText('Sort by') as HTMLSelectElement).disabled).toBe(false);
});

it('keeps mobile navigation open for viewport height changes, closing only in desktop layout',()=>{
 vi.spyOn(window,'innerWidth','get').mockReturnValue(390);
 render(React.createElement(Header,{categories}));fireEvent.click(screen.getByRole('button',{name:'Open navigation'}));
 act(()=>window.dispatchEvent(new Event('resize')));expect(screen.getByRole('navigation',{name:'Mobile navigation'})).toBeTruthy();
});
