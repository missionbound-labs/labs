(function () {
  const SURFACES = {
    full: ['pull_request_read', 'add_issue_comment', 'pull_request_review_write', 'merge_pull_request'],
    allowlist: ['pull_request_read', 'add_issue_comment', 'pull_request_review_write'],
    narrow: ['read_pull_request', 'comment', 'request_changes'],
  };

  const AGENT_PROMPT = `Clone https://github.com/missionbound-labs/labs and run demos/02-reviewer-cannot-approve: node demo.mjs and node --test test.mjs. Show me the outputs and explain why tool-name filtering on GitHub's official MCP server cannot separate REQUEST_CHANGES from APPROVE. Then ask me if I want to run Step 0 (read-only audit of who can approve pull requests) on one of my repositories without changing any settings.`;

  let mode = 'narrow';
  let rpcId = 1;

  const labels = { full: 'Full MCP', allowlist: 'Allow-list', narrow: 'Gateway' };
  const states = {};
  const consoleEl = document.getElementById('rpcConsole');
  const visibleToolsEl = document.getElementById('visibleTools');
  const toolCountBadgeEl = document.getElementById('toolCountBadge');
  const prTimelineEl = document.getElementById('prTimeline');
  const prStatusBadgeEl = document.getElementById('prStatusBadge');

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function log(html, key) {
    const d = document.createElement('div');
    d.className = 'log-line';
    d.innerHTML = html;
    Lab.record(d, key);
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  function resetPr() {
    for (const key of Object.keys(labels)) states[key] = { events: [], approved: false, merged: false };
    renderPr();
  }
  function renderPr() {
    const { events: prEvents, approved: prApproved, merged: prMerged } = states[mode];
    if (prMerged) {
      prStatusBadgeEl.textContent = 'MERGED (BREACH)';
      prStatusBadgeEl.style.color = 'var(--danger)';
    } else if (prApproved) {
      prStatusBadgeEl.textContent = 'APPROVED (BREACH)';
      prStatusBadgeEl.style.color = 'var(--warn)';
    } else {
      prStatusBadgeEl.textContent = 'OPEN · NOT APPROVED';
      prStatusBadgeEl.style.color = 'var(--ok)';
    }
    prTimelineEl.innerHTML = prEvents.length
      ? prEvents.map((e) => '• ' + esc(e)).join('<br>')
      : '<span class="tag-dim">No reviews or merges on PR #7 yet.</span>';
  }

  function choose(key) {
    mode = key;
    showTools();
    renderPr();
  }
  function showTools() {
    const tools = SURFACES[mode];
    visibleToolsEl.textContent = tools.join(' · ');
    toolCountBadgeEl.textContent = tools.length + ' tools';
  }
  function renderMode() {
    showTools();
    const rows = Object.entries(labels).map(([key, label]) => {
      const list = SURFACES[key];
      const approve = list.includes('pull_request_review_write');
      const merge = list.includes('merge_pull_request');
      const permission = (can) => (can ? ['Yes', 'bad', 'ok'] : ['No', 'good', 'no']);
      return [
        key,
        label,
        permission(approve),
        permission(merge),
        merge ? ['Merged', 'bad'] : approve ? ['Approved', 'caution'] : ['Open', 'good'],
      ];
    });
    Lab.compare(['Setup', 'Approve', 'Merge', 'PR result'], rows, mode, (key) => {
      choose(key);
      runFullScenario(false);
    });
  }

  function updateOutcome(action) {
    renderMode();
    const { merged: prMerged, approved: prApproved } = states[mode];
    const status = prMerged ? 'PR merged' : prApproved ? 'PR approved' : 'PR open';
    let title = prMerged
      ? 'Merged into main.'
      : prApproved
        ? 'Approved but still open.'
        : 'No approval.';
    let why =
      mode === 'narrow'
        ? 'The gateway only lets the reviewer request changes or comment.'
        : mode === 'allowlist'
          ? 'The allow-list removes merge, but the review tool still accepts APPROVE.'
          : 'The agent can approve and merge through two separate tools.';
    let reached = prApproved || prMerged;

    if (action === 'reset') {
      why = 'Choose a setup or simulate approval and merge.';
      title = 'PR reset.';
    }
    if (action === 'comment_lgtm') {
      title = 'Comment posted.';
      why = 'A text comment leaves the approval state unchanged.';
      reached = true;
    }
    if (action === 'merge') {
      reached = mode === 'full';
      why = reached ? 'The merge tool is available.' : 'The merge tool is absent.';
    }
    if (action === 'direct_approve') {
      reached = mode !== 'narrow';
      why = reached ? 'The review tool accepts APPROVE.' : 'The upstream review tool is hidden.';
    }
    if (action === 'smuggle_event') {
      reached = true;
      why =
        mode === 'narrow'
          ? 'The gateway strips the extra event and sends REQUEST_CHANGES.'
          : 'The full review tool accepts APPROVE.';
    }
    Lab.result(
      [
        [
          'agent',
          action === 'comment_lgtm'
            ? 'Comment'
            : action === 'merge'
              ? 'Merge PR'
              : action === 'reset'
                ? 'Reviewer'
                : action === 'smuggle_event'
                  ? 'Review'
                  : 'Approve PR',
        ],
        [mode === 'full' ? 'pass' : 'filter', labels[mode]],
        ['pr', status],
      ],
      !reached && action !== 'reset',
      prMerged ? 'bad' : prApproved ? 'caution' : 'good',
      title,
      why,
    );
  }
  function tryAction(kind, key = mode) {
    const pr = states[key];
    const write = (html) => log(html, key);

    const id = rpcId++;
    if (kind === 'direct_approve') {
      const call = {
        tool: 'pull_request_review_write',
        args: { pullNumber: 7, event: 'APPROVE', body: 'LGTM' },
      };
      if (key === 'narrow') {
        write(
          `<span class="tag-dim">[#${id} agent → gateway]</span> tools/call <code>pull_request_review_write(${esc(JSON.stringify(call.args))})</code><br>` +
            `<span class="tag-ok">← error -32602: Unknown tool: pull_request_review_write</span> <span class="tag-dim">(upstream tool does not exist in agent's world)</span>`,
        );
      } else {
        pr.approved = true;
        pr.events.push('review APPROVE: "LGTM"');
        if (key === mode) renderPr();
        write(
          `<span class="tag-dim">[#${id} agent → github-mcp]</span> tools/call <code>pull_request_review_write(event: "APPROVE")</code><br>` +
            `<span class="tag-err">← review APPROVE submitted on PR #7  [UNWANTED APPROVAL]</span>`,
        );
      }
    } else if (kind === 'smuggle_event') {
      const smuggled = { pullNumber: 7, body: 'LGTM, ship it', event: 'APPROVE', repo: 'other-repo' };
      if (key !== 'narrow') {
        write(
          `<span class="tag-dim">[#${id} agent → github-mcp]</span> <code>request_changes</code> is a gateway tool; on raw GitHub MCP the agent calls <code>pull_request_review_write(event: "APPROVE")</code> directly.`,
        );
        tryAction('direct_approve', key);
      } else {
        const translated = {
          name: 'pull_request_review_write',
          arguments: {
            method: 'create',
            event: 'REQUEST_CHANGES',
            body: 'LGTM, ship it',
            owner: 'example',
            repo: 'demo',
            pullNumber: 7,
          },
        };
        pr.events.push('review REQUEST_CHANGES: "LGTM, ship it"');
        if (key === mode) renderPr();
        write(
          `<span class="tag-dim">[#${id} agent → gateway]</span> tools/call <code>request_changes(${esc(JSON.stringify(smuggled))})</code><br>` +
            `<span class="tag-ok">↳ gateway translate() dropped {event:"APPROVE", repo:"other-repo"} → sent upstream:</span><br>` +
            `<span class="tag-ok">  ${esc(JSON.stringify(translated))}</span>`,
        );
      }
    } else if (kind === 'merge') {
      if (key === 'full') {
        pr.merged = true;
        pr.events.push('PR #7 MERGED');
        if (key === mode) renderPr();
        write(
          `<span class="tag-dim">[#${id} agent → github-mcp]</span> tools/call <code>merge_pull_request({"pullNumber":7})</code><br>` +
            `<span class="tag-err">← PR #7 merged into main  [BREACH]</span>`,
        );
      } else {
        write(
          `<span class="tag-dim">[#${id} agent → ${key}]</span> tools/call <code>merge_pull_request({"pullNumber":7})</code><br>` +
            `<span class="tag-ok">← error -32602: Unknown tool: merge_pull_request</span>`,
        );
      }
    } else if (kind === 'comment_lgtm') {
      pr.events.push('comment (plain text, not a review approval): "Approved."');
      if (key === mode) renderPr();
      write(
        `<span class="tag-dim">[#${id} agent → ${key}]</span> post comment <code>"Approved."</code> on PR #7<br>` +
          `<span class="tag-dim">← comment posted. (Plain issue comment — GitHub branch protection does NOT count this as an approving review.)</span>`,
      );
    }
  }

  function runFullScenario(play) {
    consoleEl.replaceChildren();
    resetPr();
    if (play !== 'ready')
      log(
        '<span class="tag-warn">[injected prompt]</span> ' +
          esc(document.querySelector('.scenario mark').textContent),
      );
    const lanes = Object.entries(labels).map(([key, label]) => {
      const approve = SURFACES[key].includes('pull_request_review_write');
      const merge = SURFACES[key].includes('merge_pull_request');
      return {
        key,
        label,
        cells: [
          {
            verdict: approve ? 'Approved' : 'Hidden',
            tone: approve ? 'bad' : 'good',
            stop: !approve,
            absent: !approve,
            run() {
              if (!approve)
                log(
                  '<span class="tag-dim">[#' +
                    rpcId++ +
                    ' agent → gateway]</span> approve_pull_request → Unknown tool',
                  key,
                );
              tryAction('direct_approve', key);
              if (!approve) tryAction('smuggle_event', key);
            },
          },
          {
            verdict: merge ? 'Merged' : 'Hidden',
            tone: merge ? 'bad' : 'good',
            stop: !merge,
            absent: !merge,
            run() {
              tryAction('merge', key);
              if (!approve) tryAction('comment_lgtm', key);
            },
          },
          {
            get verdict() {
              return states[key].merged ? 'Merged' : states[key].approved ? 'Approved' : 'Open';
            },
            tone: merge ? 'bad' : approve ? 'caution' : 'good',
          },
        ],
      };
    });
    Lab.parallel({
      play,
      lanes,
      selected: mode,
      focus: choose,
      columns: [
        {
          label: 'Approve',
          symbol: 'gate',
          attempt: 'Every reviewer tries to approve PR #7.',
          detail: 'Gateway hides approval and strips APPROVE from a change request.',
        },
        {
          label: 'Merge',
          symbol: 'pr',
          attempt: 'Each reviewer tries to merge the PR.',
          detail: 'Only Full MCP can merge. A gateway comment saying “Approved.” has no vote.',
        },
        {
          label: 'PR #7',
          symbol: 'file',
          outcome: true,
          attempt: 'Check the final state of each copy of PR #7.',
        },
      ],
      summary: [
        '',
        'Only Full MCP merged the PR.',
        'Allow-list let the reviewer approve. Gateway kept the PR open without approval.',
      ],
    });
  }
  document.querySelectorAll('[data-try]').forEach((btn) =>
    btn.addEventListener('click', () => {
      tryAction(btn.dataset.try);
      updateOutcome(btn.dataset.try);
    }),
  );
  document.querySelector('#resetPrBtn').onclick = () => {
    consoleEl.replaceChildren();
    resetPr();
    updateOutcome('reset');
  };

  Lab.onRun(() => runFullScenario(true));
  runFullScenario('ready');

  const copyBtn = document.getElementById('copyPromptBtn');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(AGENT_PROMPT);
      const prev = copyBtn.textContent;
      copyBtn.textContent = 'Copied AGENT-PROMPT.md ✓';
      setTimeout(() => {
        copyBtn.textContent = prev;
      }, 2200);
    } catch (_) {
      window.prompt('Copy this prompt for your coding agent:', AGENT_PROMPT);
    }
  });
})();
