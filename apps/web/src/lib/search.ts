// Validators of the address-bar parameters of a route (a bad value is dropped, never an error). Every value is a plain string.
export type SearchIn = Record<string, unknown>;

const UUID = /^[0-9a-f-]{36}$/i;
/** `?abono=1`, `?compra=1`: open a dialog of the screen on arrival (ronda-2 §12, D5 and D9). */
export const flag = (key: string) => (s: SearchIn): Record<string, string> => (s[key] === 1 || s[key] === '1' ? { [key]: '1' } : {});
/** `?f=<id>`: the id of a row to open, only when it looks like one. */
export const idSearch = (key: string) => (s: SearchIn): Record<string, string> => (typeof s[key] === 'string' && UUID.test(s[key] as string) ? { [key]: s[key] as string } : {});
const FIL_KEY = /^\d{1,2}:[0-9a-f-]{36}(,\d{1,2}:[0-9a-f-]{36})*$/i;
/** `?fil=<filKey>`: a shelf of a piece in other filaments (ronda 10 §2.5), only when it looks like one. */
export const filSearch = (key: string) => (s: SearchIn): Record<string, string> => (typeof s[key] === 'string' && (s[key] as string).length <= 480 && FIL_KEY.test(s[key] as string) ? { [key]: s[key] as string } : {});
