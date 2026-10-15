import {describe,it,expect} from 'vitest';
import {launchReasons} from '../../src/modules/content/launch-gates';
import {renderSafeMarkdown,parseSettings} from '../../src/modules/content/validation';
import {productJsonLd} from '../../src/modules/content/seo';

describe('launch and public safety',()=>{
 it('email settings reject URL-control punctuation before creating a mailto link',()=>{
  expect(()=>parseSettings({brandName:'Test',contactEmail:'foo?subject=unsafe@example.com'})).toThrow();
 });
 it('missing contact, policies and tax/shipping are actionable and never ready',()=>{
  const missing=launchReasons({contactEmail:null,publishedPolicyVersions:{},shippingConfigured:false,taxConfigured:false});
  expect(missing).toContain('CONTACT_EMAIL');expect(missing).toContain('PRIVACY_POLICY');expect(missing).toContain('SHIPPING_CONFIGURATION');expect(missing).toContain('TAX_CONFIGURATION');
 });
 it('markdown renders formatting without executable HTML or unsafe links',()=>{
  const html=renderSafeMarkdown('Hello **world** <script>alert(1)</script> [bad](javascript:alert(1)) [good](https://example.org/)');
  expect(html).toContain('<strong>world</strong>');expect(html).not.toContain('<script>');expect(html).not.toContain('href="javascript:');expect(html).toContain('href="https://example.org/"');
 });
 it('structured data escapes hostile strings and never offers unknown or indicative sourced prices',()=>{
  const data=productJsonLd({name:'</script><script>alert(1)</script>',description:'A & B',slug:'test',mode:'SOURCED_ON_REQUEST',priceMinor:null,priceIndicative:true},'https://example.org');
  expect(data).not.toContain('</script>');expect(data).not.toContain('offers');expect(JSON.parse(data).name).toContain('</script>');
 });
});
