// One exact, case-sensitive ASCII grammar at both publication and acknowledgement edges.
export const POLICY_VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export function isPolicyVersion(value:unknown):value is string {
 return typeof value==='string' && POLICY_VERSION_PATTERN.test(value);
}
