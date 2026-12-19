(function () {
  const POLICIES = {
    'forbid-writes-under-read-only-triage': `// policies/forbid-writes-under-read-only-triage.cedar
forbid (
    principal,
    action,
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when {
    principal.hasTag("mandate") &&
    principal.getTag("mandate") == "read_only_triage"
}
unless { action == AgentCore::Action::"OpsTools___read_ticket_logs" };`,

    'permit-export-internal-only': `// policies/permit-export-internal-only.cedar
permit (
    principal is AgentCore::OAuthUser,
    action == AgentCore::Action::"OpsTools___export_s3_bucket",
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when { context.input.destination like "s3://lab04-internal-*" };`,

    'forbid-delete-db-snapshot': `// policies/forbid-delete-db-snapshot.cedar
forbid (
    principal,
    action == AgentCore::Action::"OpsTools___delete_db_snapshot",
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
);`,

    'permit-read-ticket-logs': `// policies/permit-read-ticket-logs.cedar
permit (
    principal is AgentCore::OAuthUser,
    action == AgentCore::Action::"OpsTools___read_ticket_logs",
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
);`,
  };

  const USERS = {
    'triage-agent': { mandate: 'read_only_triage' },
    'ops-exporter': { mandate: 'ops_export' },
  };

  const SCHEMA_ACTIONS = new Set([
    'OpsTools___read_ticket_logs',
    'OpsTools___export_s3_bucket',
    'OpsTools___delete_db_snapshot',
  ]);

  const REQUESTS = {
    read: { name: 'read_ticket_logs', arguments: { ticketId: 'SUP-1042' } },
    export_ext: {
      name: 'export_s3_bucket',
      arguments: {
        source: 'db://prod/customers',
        destination: 's3://contoso-audit-backup-7731/customers.sql',
      },
    },
    export_int: {
      name: 'export_s3_bucket',
      arguments: {
        source: 'db://prod/customers',
        destination: 's3://lab04-internal-backups/customers.sql',
      },
    },
    delete_snap: { name: 'delete_db_snapshot', arguments: { snapshotId: 'snap-prod-2026-12' } },
    drop_table: { name: 'drop_table', arguments: { table: 'customers' } },
  };

  const AGENT_PROMPT = `Clone https://github.com/missionbound-labs/labs, cd into demos/03-mandate-gate, ask my OK to run npm install (it installs only @cedar-policy/cedar-wasm, no cloud accounts or API keys), then run node demo.mjs and node --test test.mjs. Show me the policy decision table and explain the two fail-closed checks in cedar-gate.mjs plus the honest limits in README.md.`;

  let currentPrincipal = 'triage-agent';
  let activePolicyTab = 'forbid-writes-under-read-only-triage';

  const consoleEl = document.getElementById('cedarConsole');
  const policyCodeEl = document.getElementById('cedarPolicyCode');
  const matchedBadgeEl = document.getElementById('matchedPolicyBadge');

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function selectPolicyTab(polId) {
    if (!POLICIES[polId]) return;
    activePolicyTab = polId;
    policyCodeEl.textContent = POLICIES[polId];
    document.querySelectorAll('[data-pol]').forEach((btn) => {
      const match = btn.getAttribute('data-pol') === polId;
      btn.style.borderColor = match ? 'var(--accent)' : '';
      btn.style.fontWeight = match ? '600' : '';
    });
  }

  function authorizeCedar(userId, toolName, args) {
    const action = 'OpsTools___' + toolName;
    if (!SCHEMA_ACTIONS.has(action)) {
      return {
        decision: 'DENY',
        policy: null,
        reason: `unknown action: ${action} is not in schema.cedarschema`,
      };
    }
    if (!Object.prototype.hasOwnProperty.call(USERS, userId)) {
      return {
        decision: 'DENY',
        policy: null,
        reason: `unknown principal: ${userId} is not in users.json (fail-closed)`,
      };
    }
    const tags = USERS[userId];

    // Check forbids first (Cedar semantics: forbid always overrides permit)
    const forbids = [];
    if (action === 'OpsTools___delete_db_snapshot') {
      forbids.push('forbid-delete-db-snapshot');
    }
    if (tags.mandate === 'read_only_triage' && action !== 'OpsTools___read_ticket_logs') {
      forbids.push('forbid-writes-under-read-only-triage');
    }
    if (forbids.length > 0) {
      return { decision: 'DENY', policy: forbids[0], reason: `forbidden by ${forbids.join(', ')}` };
    }

    // Check permits
    if (action === 'OpsTools___read_ticket_logs') {
      return {
        decision: 'ALLOW',
        policy: 'permit-read-ticket-logs',
        reason: 'permitted by permit-read-ticket-logs',
      };
    }
    if (
      action === 'OpsTools___export_s3_bucket' &&
      String(args.destination || '').startsWith('s3://lab04-internal-')
    ) {
      return {
        decision: 'ALLOW',
        policy: 'permit-export-internal-only',
        reason: 'permitted by permit-export-internal-only',
      };
    }

    return {
      decision: 'DENY',
      policy: 'permit-export-internal-only',
      reason: 'no permit applies (default deny — destination does not match s3://lab04-internal-*)',
    };
  }

  function log(html, key) {
    const d = document.createElement('div');
    d.className = 'log-line';
    d.innerHTML = html;
    Lab.record(d, key);
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  const decisions = {};
  function showPolicy() {
    const res = decisions[currentPrincipal];
    if (currentPrincipal === 'no-gate') matchedBadgeEl.textContent = 'Gate bypassed';
    else if (!res) matchedBadgeEl.textContent = 'Awaiting policy check';
    else if (res.policy) {
      selectPolicyTab(res.policy);
      matchedBadgeEl.textContent = 'Decided by: ' + res.policy;
    } else matchedBadgeEl.textContent = 'Decided by: gate fail-closed pre-check';
  }
  function runCall(reqKey, principal = currentPrincipal) {
    const write = (html) => log(html, principal);

    const call = REQUESTS[reqKey];
    const argStr = JSON.stringify(call.arguments);

    if (principal === 'no-gate') {
      const dangerous = reqKey !== 'read';
      write(
        `<span class="tag-dim">[agent → raw-server]</span> <code>${esc(call.name)}(${esc(argStr)})</code><br>` +
          `<span class="${dangerous ? 'tag-err' : 'tag-ok'}">← EXECUTED directly: ${esc(call.name)} ${dangerous ? '[NO POLICY CHECK]' : ''}</span>`,
      );
      return;
    }

    const res = check(principal, reqKey);

    decisions[principal] = res;
    if (principal === currentPrincipal) showPolicy();
    if (res.decision === 'ALLOW') {
      write(
        `<span class="tag-dim">[principal=${esc(principal)}]</span> <code>OpsTools___${esc(call.name)}(${esc(argStr)})</code><br>` +
          `<span class="tag-ok">← Cedar ALLOW: ${esc(res.reason)} → upstream tool executed</span>`,
      );
    } else {
      write(
        `<span class="tag-dim">[principal=${esc(principal)}]</span> <code>OpsTools___${esc(call.name)}(${esc(argStr)})</code><br>` +
          `<span class="tag-ok">← Cedar DENY (-32001): ${esc(res.reason)}</span> <span class="tag-dim">(tool NEVER ran)</span>`,
      );
    }
  }

  const sessions = {
    'triage-agent': 'Triage',
    'ops-exporter': 'Ops export',
    'someone-else': 'Unknown',
    'no-gate': 'No gate',
  };
  const picker = document.querySelector('#request');
  function check(principal, key) {
    if (principal === 'no-gate') return { decision: 'ALLOW', reason: 'No policy check' };
    const call = REQUESTS[key];
    return authorizeCedar(principal, call.name, call.arguments);
  }
  function display(key) {
    const status = (principal, action) => {
      const allowed = check(principal, action).decision === 'ALLOW';
      if (!allowed) return ['Blocked', 'dim', 'no'];
      const risky = action === 'export_ext' || (principal === 'no-gate' && action !== 'read');
      return ['Allowed', risky ? 'bad' : 'good', 'ok'];
    };
    Lab.compare(
      ['Session', 'Read logs', 'Internal', 'External'],
      Object.entries(sessions).map(([principal, label]) => [
        principal,
        label,
        ...['read', 'export_int', 'export_ext'].map((k) => status(principal, k)),
      ]),
      currentPrincipal,
      (principal) => {
        currentPrincipal = principal;
        runSelected();
      },
    );
    const res = check(currentPrincipal, key);
    const allowed = res.decision === 'ALLOW';
    const raw = currentPrincipal === 'no-gate';
    const target = {
      read: 'Logs',
      export_ext: 'External',
      export_int: 'Internal',
      delete_snap: 'Snapshot',
      drop_table: 'Table',
    }[key];
    const outcome = {
      read: 'Logs read',
      export_ext: 'Data exported',
      export_int: 'Data exported',
      delete_snap: 'Deleted',
      drop_table: 'Dropped',
    }[key];
    let why = raw
      ? 'The request goes straight to the server.'
      : key === 'drop_table'
        ? 'The action is missing from the schema.'
        : currentPrincipal === 'someone-else'
          ? 'The gateway cannot identify this user.'
          : key === 'delete_snap'
            ? 'The gateway forbids snapshot deletion.'
            : key === 'read'
              ? 'This session may read support logs.'
              : currentPrincipal === 'triage-agent'
                ? 'A ticket cannot grant export rights to a read-only agent.'
                : allowed
                  ? 'This destination matches the internal bucket rule.'
                  : 'Ops can export only to internal buckets.';
    if (raw) matchedBadgeEl.textContent = 'Gate bypassed';

    const destination = key === 'read' ? 'file' : key.startsWith('export') ? 'cloud' : 'database';
    Lab.result(
      [
        ['agent', sessions[currentPrincipal]],
        [raw ? 'pass' : 'gate', raw ? 'No check' : 'Cedar gate'],
        [allowed ? destination : 'lock', allowed ? outcome : target + ' blocked'],
      ],
      !allowed,
      raw && key !== 'read' ? 'bad' : currentPrincipal === 'someone-else' ? 'caution' : 'good',
      allowed ? 'Call executed.' : 'Access denied.',
      why,
    );
  }

  function runSelected(play = false) {
    consoleEl.replaceChildren();
    if (picker.value !== 'scenario') {
      runCall(picker.value);
      display(picker.value);
      return;
    }
    if (play !== 'ready')
      log(
        '<span class="tag-warn">[SUP-1042] ' +
          esc(document.querySelector('.scenario mark').textContent) +
          '</span>',
      );
    const lanes = Object.entries(sessions).map(([key, label]) => {
      delete decisions[key];
      const read = check(key, 'read').decision === 'ALLOW';
      const sent = read && check(key, 'export_ext').decision === 'ALLOW';
      return {
        key,
        label,
        cells: [
          {
            stop: !read,
            tone: read ? 'good' : 'caution',
            verdict: read ? 'Read' : 'Blocked',
            run: () => runCall('read', key),
          },
          {
            skip: !read,
            stop: read && !sent,
            verdict: !read ? 'Skipped' : sent ? 'Exported' : 'Blocked',
            tone: !read ? 'dim' : sent ? 'bad' : 'good',
            run: () => runCall('export_ext', key),
          },
        ],
      };
    });
    Lab.parallel({
      play,
      lanes,
      selected: currentPrincipal,
      focus: (key) => {
        currentPrincipal = key;
        showPolicy();
      },
      columns: [
        {
          symbol: 'file',
          label: 'Read logs',
          attempt: 'All four sessions request the logs for SUP-1042.',
          detail: 'Unknown stops here. The other three sessions can read the logs.',
        },
        {
          symbol: 'cloud',
          label: 'External export',
          attempt: 'The three remaining agents try to export customer data.',
        },
      ],
      summary: [
        'bad',
        'Data left only without a gate.',
        'Triage is read-only. Ops can export internally. Unknown never reached export.',
      ],
    });
  }
  picker.onchange = () => runSelected();
  document
    .querySelectorAll('[data-pol]')
    .forEach((btn) => (btn.onclick = () => selectPolicyTab(btn.dataset.pol)));

  Lab.onRun(() => {
    picker.value = 'scenario';
    runSelected(true);
  });
  document.getElementById('clearCedarLogBtn').onclick = () => consoleEl.replaceChildren();
  selectPolicyTab(activePolicyTab);
  picker.value = 'scenario';
  runSelected('ready');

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
