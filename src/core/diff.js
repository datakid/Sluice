export function diffLines(a, b) {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  const v = new Map();
  v.set(1, 0);
  const trace = [];

  for (let d = 0; d <= max; d++) {
    if (d === 256) return linearDiff(a, b);
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x;
      if (k === -d || (k !== d && v.get(k - 1) < v.get(k + 1))) {
        x = v.get(k + 1);
      } else {
        x = v.get(k - 1) + 1;
      }
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x += 1;
        y += 1;
      }
      v.set(k, x);
      if (x >= n && y >= m) return backtrack(a, b, trace, d);
    }
  }
  return [];
}

function linearDiff(a, b) {
  const ops = [];
  function lengths(start, end, left, right, reverse) {
    const row = new Uint32Array(right - left + 1);
    for (let i = 0; i < end - start; i++) {
      const line = a[reverse ? end - i - 1 : start + i];
      let diagonal = 0;
      for (let j = 1; j < row.length; j++) {
        const above = row[j];
        row[j] = line === b[reverse ? right - j : left + j - 1] ? diagonal + 1 : Math.max(above, row[j - 1]);
        diagonal = above;
      }
    }
    return row;
  }
  function partition(start, mid, end, left, right) {
    const forward = lengths(start, mid, left, right, false);
    const backward = lengths(mid, end, left, right, true);
    let best = 0, cut = -1;
    for (let j = 0; j <= right - left; j++) {
      const score = forward[j] + backward[right - left - j];
      if (score > best) {
        best = score;
        cut = left + j;
      }
    }
    return cut;
  }
  function visit(start, end, left, right) {
    while (start < end && left < right && a[start] === b[left]) {
      ops.push({ type: 'equal', line: a[start++] });
      left++;
    }
    const tail = end;
    while (start < end && left < right && a[end - 1] === b[right - 1]) { end--; right--; }
    const mid = Math.floor((start + end) / 2);
    let cut = -1;
    if (mid > start && left < right) {
      const candidates = new Set(b.slice(left, right));
      for (let i = start; i < end; i++) {
        if (!candidates.has(a[i])) continue;
        cut = partition(start, mid, end, left, right);
        break;
      }
    }
    if (cut >= 0) {
      visit(start, mid, left, cut);
      visit(mid, end, cut, right);
    } else {
      const match = end === start + 1 ? b.indexOf(a[start], left) : -1;
      if (match >= left && match < right) {
        while (left < match) ops.push({ type: 'add', line: b[left++] });
        ops.push({ type: 'equal', line: b[left++] });
      } else {
        while (start < end) ops.push({ type: 'remove', line: a[start++] });
      }
      while (left < right) ops.push({ type: 'add', line: b[left++] });
    }
    while (end < tail) ops.push({ type: 'equal', line: a[end++] });
  }
  visit(0, a.length, 0, b.length);
  return ops;
}

function backtrack(a, b, trace, d) {
  let x = a.length;
  let y = b.length;
  const ops = [];

  for (let depth = d; depth > 0; depth--) {
    const v = trace[depth];
    const k = x - y;
    const prevK = k === -depth || (k !== depth && v.get(k - 1) < v.get(k + 1)) ? k + 1 : k - 1;
    const prevX = v.get(prevK);
    const prevY = prevX - prevK;

    while (x > prevX && y > prevY) {
      ops.push({ type: 'equal', line: a[x - 1] });
      x -= 1;
      y -= 1;
    }
    if (x === prevX) {
      ops.push({ type: 'add', line: b[y - 1] });
      y -= 1;
    } else {
      ops.push({ type: 'remove', line: a[x - 1] });
      x -= 1;
    }
  }
  while (x > 0 && y > 0) {
    ops.push({ type: 'equal', line: a[x - 1] });
    x -= 1;
    y -= 1;
  }
  return ops.reverse();
}
