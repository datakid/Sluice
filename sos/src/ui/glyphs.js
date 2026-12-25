const paths = {
  'library-actions':'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  undo:'M9 5 3 11l6 6M3 11h11q7 0 7 8',
  redo:'M15 5l6 6-6 6M21 11H10q-7 0-7 8',
  new:'M12 4v16M4 12h16',
  library:'M2 7V5q0-2 2-2h5l3 3h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2zM2 10h20',
  history:'M3 10a9 9 0 1 1 1 7M3 4v6h6M12 7v6l4 2',
  params:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  export:'M4 14v6h16v-6M12 15V3m-5 5 5-5 5 5',
  import:'M4 14v6h16v-6M12 3v12m-5-5 5 5 5-5',
  share:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  'copy-output':'M9 9h12v12H9zM15 5V3H3v12h2',
  'download-output':'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
  focus:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  bake:'M3 4v16M21 12H7m6-6-6 6 6 6',
  run:'M6 4v16l13-8z',
  list:'M9 6h12M9 12h9M9 18h12M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2',
  email:'M2 5h20v14H2zM2 6l10 7 10-7',
  sql:'M8 4H4v16h4M16 4h4v16h-4M10 9l4 3-4 3',
  table:'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
  words:'M4 20V9m6 11V4m6 16v-7m5 7H2',
  settings:'M2 5h4m5 0h11M2 12h12m5 0h3M2 19h6m5 0h9M6 5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M14 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M8 19a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0'
};

export function icon(name) {
  return `<svg class="glyph" width="16" height="16" viewBox="0 0 24 24" fill="${name === 'run' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

export function polish(root) {
  for (const name of Object.keys(paths)) {
    const button = root.querySelector(`#btn-${name}`);
    if (!button) continue;
    button.innerHTML = icon(name) + button.innerHTML.replace(/^[☰↶↷⇤▶]\s*/, '');
  }
  root.querySelector('#output-empty').insertAdjacentHTML('afterbegin', `<svg class="flow-mark" width="128" height="48" viewBox="0 0 128 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path opacity=".55" d="M7 12h23M15 20h21M3 28h12m6 0h11M9 36h16"/><path d="M40 24h9m30 0h8m-4-4 4 4-4 4" stroke-width="1.5"/><rect x="51" y="9" width="26" height="30" rx="8" fill="var(--c-verdigris-wash)" stroke-width="1.4"/><path d="M58 19h12m-12 5h12m-12 5h7M95 12h29M95 20h22M95 28h29M95 36h16"/><circle cx="70" cy="29" r="1.8" fill="var(--c-brand-gold)" stroke="none"/></svg>`);
}
