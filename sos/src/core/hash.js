export function fnv1a64(str) {
  let hi = 0xcbf29ce4, lo = 0x84222325;
  for (let i = 0; i < str.length; i++) {
    lo = (lo ^ str.charCodeAt(i)) >>> 0;
    const product = lo * 435;
    hi = (Math.imul(hi, 435) + (lo << 8) + Math.floor(product / 4294967296)) >>> 0;
    lo = product >>> 0;
  }
  return hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0');
}

export function hashChain(prevKey, opId, paramsJson) {
  return fnv1a64(`${prevKey}|${opId}|${paramsJson}`);
}
