// @vitest-environment jsdom
import React from 'react';
import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,it,expect} from 'vitest';
import {EmptyState} from '../../src/components/EmptyState';
afterEach(cleanup);
it('offers shopper-facing empty state without publishing or admin instructions',()=>{
 render(React.createElement(EmptyState));
 expect(screen.getByRole('status').textContent).not.toMatch(/publish|admin/i);
 expect(screen.getByRole('link',{name:'Visit the shop'}).getAttribute('href')).toBe('/shop');
});
