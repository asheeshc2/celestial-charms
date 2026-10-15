import {it,expect} from 'vitest';
import {rupeesToMinor} from '../../src/modules/catalog/components/FilterPanel';
it('converts rupee decimal to integer paise without rounding or unsafe values',()=>{
 expect(rupeesToMinor('125.50')).toBe('12550');
 expect(rupeesToMinor('0.01')).toBe('1');
 expect(rupeesToMinor('10000000')).toBe('1000000000');
 for(const invalid of ['125.505','-1','1e9','10000000.01',' 2','NaN'])expect(rupeesToMinor(invalid)).toBe('invalid');
 expect(rupeesToMinor('')).toBe('');
});
