// Shared presentation. Each simulator computes its own outcomes and trace.
const Lab = (() => {
  const paths = {
    agent:
      '<rect x="3" y="6" width="18" height="14" rx="4"/><path d="M12 2v4M8 12v2m8-2v2M1 11v4m22-4v4"/>',
    gate: '<path d="M12 2 4 5v6c0 6 5 9 8 11 3-2 8-5 8-11V5zM8.5 12l2.5 2.5 5-5"/>',
    filter: '<path d="M3 4h18l-7 8v7l-4 2v-9Z"/>',
    pass: '<path d="M3 6h18M3 18h18M2 12h20"/>',
    file: '<path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7"/>',
    mail: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 6 9 7 9-7"/>',
    pr: '<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M6 8v8m12 0V9q0-4-4-4h-2m2-2-2 2 2 2"/>',
    cloud: '<path d="M7 19a5 5 0 0 1-2-9 7 7 0 0 1 13.7-1 5 5 0 0 1-.7 10z"/>',
    database:
      '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
    ok: '<path d="m5 12 4 4L19 6"/>',
    no: '<path d="m6 6 12 12M6 18 18 6"/>',
    eye: '<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    hidden: '<path d="m3 3 18 18M9 5Q17 3 22 12l-3 4M5 7l-3 5q6 10 14 6"/>',
    stop: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4v3"/>',
  };
  const icon = (key) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + paths[key] + '</svg>';
  const table = document.querySelector('.comparison');
  const flow = document.querySelector('.flow');
  const takeaway = document.querySelector('.takeaway');
  const trace = document.querySelector('.console');

  function compare(headings, rows, selected, choose) {
    cancel();
    // Keep the same buttons when a choice changes, to retain keyboard focus.
    const head = table.querySelector('.comparison-head');
    head.replaceChildren(
      ...headings.map((text) => {
        const el = document.createElement('span');
        el.textContent = text;
        return el;
      }),
    );
    rows.forEach(([key, label, ...cells]) => {
      let button = table.querySelector('[data-key="' + key + '"]');
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'comparison-row';
        button.dataset.key = key;
        button.onclick = () => choose(key);
        table.append(button);
      }
      button.setAttribute('aria-pressed', String(key === selected));
      button.setAttribute(
        'aria-label',
        [label, ...cells.map(([value], i) => headings[i + 1] + ' ' + value)].join(', '),
      );
      const title = document.createElement('strong');
      title.textContent = label;
      button.replaceChildren(
        title,
        ...cells.map(([value, tone, symbol]) => {
          const el = document.createElement('span');
          el.className = tone || '';
          if (symbol) el.innerHTML = icon(symbol);
          el.append(value);
          return el;
        }),
      );
    });
  }

  function result(nodes, stopped, tone, summary, why) {
    cancel();
    const parts = [];
    nodes.forEach(([symbol, label], index) => {
      if (index) {
        const line = document.createElement('span');
        line.className = 'wire' + (stopped && index === 2 ? ' cut' : '');
        line.setAttribute('aria-hidden', 'true');
        parts.push(line);
      }
      const node = document.createElement('div');
      node.className = 'node' + (index === 1 ? ' node-gate' : '') + (index === 2 && tone ? ' ' + tone : '');
      node.innerHTML = icon(symbol);
      node.append(label);
      parts.push(node);
    });

    flow.classList.remove('steps');
    table.hidden = false;
    const selected = table.querySelector('[aria-pressed="true"]');
    selectTrace(selected?.dataset.key, selected?.firstElementChild.textContent);
    flow.replaceChildren(...parts);
    caption(tone, summary, why);
  }

  const launch = document.querySelector('.run-scenario');
  const original = [...launch.childNodes];
  const controls = document.createElement('div');
  controls.className = 'playback';
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'btn btn-xs finish-run';
  skip.textContent = 'Show result';
  skip.hidden = true;
  launch.before(controls);
  controls.append(launch, skip);

  // Only one run can own the controls, trace and timers at a time.
  let active;
  function cancel() {
    if (!active) return;
    clearTimeout(active.timer);
    active = null;
    flow.classList.remove('paused');

    launch.replaceChildren(...original);
    if (document.activeElement === skip) launch.focus({ preventScroll: true });
    skip.hidden = true;
  }
  function setPause(paused) {
    active.paused = paused;
    flow.classList.toggle('paused', paused);
    launch.innerHTML = paused
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 3v18l15-9Z"/></svg>Resume'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="4" d="M8 5v14M16 5v14"/></svg>Pause';
  }
  function schedule(run, fn, delay) {
    run.next = fn;
    run.deadline = performance.now() + delay;
    run.timer = setTimeout(() => {
      if (active === run && !run.paused) fn();
    }, delay);
  }
  function onRun(start) {
    launch.onclick = () => {
      if (!active) return start();
      if (active.paused) {
        setPause(false);
        schedule(active, active.next, active.remaining);
      } else {
        clearTimeout(active.timer);
        active.remaining = Math.max(0, active.deadline - performance.now());
        setPause(true);
      }
    };
    skip.onclick = () => {
      if (!active) return;
      clearTimeout(active.timer);
      active.finish();
    };
  }

  // All lanes share a clock. Selecting a lane only changes its inspector.
  function parallel({ columns, lanes, selected, focus, summary, play }) {
    cancel();
    table.hidden = true;
    flow.classList.add('steps');
    flow.style.setProperty('--actions', columns.length);
    const header = document.createElement('div');
    header.className = 'lane-head';
    for (const text of [lanes.length + ' agents', ...columns.map((col) => col.label)]) {
      const cell = document.createElement('span');
      cell.textContent = text;
      header.append(cell);
    }
    const rows = lanes.map(({ key, label }) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'lane';
      row.title = 'Inspect ' + label + ' in the execution trace';
      const name = document.createElement('strong');
      name.textContent = label;
      row.append(name);
      const nodes = columns.map(({ symbol, outcome }) => {
        const node = document.createElement('span');
        if (outcome) node.dataset.outcome = 'true';
        node.className = 'step waiting';
        node.innerHTML = '<span class="station">' + icon(symbol) + '</span><strong>Waiting</strong>';
        row.append(node);
        return node;
      });
      row.onclick = () => inspect(key);
      return { row, nodes };
    });
    flow.replaceChildren(header, ...rows.map((entry) => entry.row));
    function inspect(key) {
      rows.forEach(({ row }, i) => row.setAttribute('aria-pressed', String(lanes[i].key === key)));
      selectTrace(key, lanes.find((l) => l.key === key).label);
      focus(key);
    }
    function describe() {
      rows.forEach(({ row, nodes }, i) => {
        const states = nodes.map(
          (node, j) => columns[j].label + ' ' + node.lastElementChild.textContent,
        );
        row.setAttribute('aria-label', [lanes[i].label, ...states].join(', '));
      });
    }
    inspect(selected);
    describe();
    if (play === 'ready') {
      caption('', 'Run all ' + lanes.length + ' agents together.', 'Select a row to inspect its trace.');
      return;
    }
    let index = 0;
    function settle() {
      const col = columns[index];
      lanes.forEach(({ cells }, i) => {
        const cell = cells[index];
        if (!cell.skip) cell.run?.();
        const node = rows[i].nodes[index];
        node.className = 'step ' + (cell.skip ? 'skipped' : cell.stop ? 'stopped' : 'done');
        const station = node.firstElementChild;
        station.innerHTML = icon(
          cell.skip ? 'no' : cell.absent ? 'hidden' : cell.stop ? 'lock' : col.symbol,
        );
        node.classList.toggle('absent', !!cell.absent);
        station.className = 'station ' + cell.tone;
        const status = node.lastElementChild;
        status.className = cell.tone;
        status.textContent = cell.verdict;
      });
      header.children[index + 1].classList.remove('live');
      index++;
      describe();
    }
    function finish() {
      while (index < columns.length) settle();
      cancel();
      caption(...summary);
    }
    if (!play) return finish();
    const run = { finish };
    active = run;
    setPause(false);
    skip.hidden = false;
    function advance() {
      if (index === columns.length) return finish();
      const col = columns[index];
      header.children[index + 1].classList.add('live');
      lanes.forEach(({ cells }, i) => {
        const cell = cells[index];
        const node = rows[i].nodes[index];
        if (cell.skip) {
          node.className = 'step skipped';
          node.firstElementChild.innerHTML = icon('no');
          node.lastElementChild.textContent = 'Skipped';
          return;
        }
        node.className = 'step current' + (cell.stop ? ' at-gate' : '');
        node.classList.toggle('absent', !!cell.absent);
        node.firstElementChild.innerHTML = icon(col.outcome ? col.symbol : 'agent');
        node.lastElementChild.textContent = col.outcome
          ? 'Checking…'
          : cell.absent
            ? 'Lookup…'
            : 'Trying…';
      });
      describe();
      caption('', 'Step ' + (index + 1) + ' of ' + columns.length + '.', col.attempt);
      schedule(
        run,
        () => {
          settle();
          if (index === columns.length) return finish();
          caption('', col.label + '.', col.detail);
          schedule(run, advance, 1450);
        },
        1400,
      );
    }
    advance();
  }
  function caption(tone, summary, why) {
    const headline = document.createElement('strong');
    headline.className = tone;
    headline.textContent = summary;
    takeaway.replaceChildren(headline, ' ' + why);
  }

  // Trace output remains available without competing with the visual result.
  trace.removeAttribute('aria-live');
  const count = document.querySelector('.trace-count');

  let traceKey, traceLabel;
  function record(node, key) {
    if (key) node.dataset.lane = key;
    trace.append(node);
  }
  function selectTrace(key, label) {
    traceKey = key;
    traceLabel = label;
    updateTrace();
  }
  function updateTrace() {
    let total = 0;
    for (const entry of trace.children) {
      entry.hidden = !!(traceKey && entry.dataset.lane && entry.dataset.lane !== traceKey);
      if (!entry.hidden) total++;
    }
    count.textContent =
      (traceLabel ? traceLabel + ' · ' : '') + total + (total === 1 ? ' entry' : ' entries');
    if (trace.closest('details').open) trace.scrollTop = trace.scrollHeight;
  }
  new MutationObserver(updateTrace).observe(trace, { childList: true });
  trace.closest('details').addEventListener('toggle', updateTrace);
  return { compare, result, parallel, onRun, record };
})();
