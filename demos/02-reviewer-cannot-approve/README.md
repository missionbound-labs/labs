# Demo 02: A reviewer that cannot approve

**Claim.** If pull requests are how your agents and pipelines talk, then everything that can act
on a pull request is part of your pipeline, including bots you installed months ago and forgot.
Before you build anything, look at who already holds which permissions in the repository. Then
give each agent only the actions its job needs. A review agent should read, comment and request
changes. It should never approve or merge. Writing "never approve" in its prompt is a request to a
model. Giving it a world where approval does not exist is a fact about the code.

This demo starts with that audit (step 0, no code), then shows the code part: a small gateway with
three narrow tools, and no input the agent can send that turns into an approval or a merge.

## Step 0: audit who can already act on your pull requests

Do this first, for every repository where your agents meet. It takes ten minutes and needs no
code. Replace `OWNER/REPO` with yours.

1. **GitHub Apps installed on the repository.** Open `https://github.com/OWNER/REPO/settings/installations`
   (Settings → GitHub Apps). For each app, click *Configure* and read its repository permissions.
   An app with **Pull requests: Read and write** can approve. Ask: does this app need to approve
   anything? For your account as a whole: `https://github.com/settings/installations`; for an
   organization: `https://github.com/organizations/ORG/settings/installations`.
2. **OAuth apps and tokens acting as you.** `https://github.com/settings/applications` lists OAuth
   apps you authorized. Anything that runs `gh` signed in as you, including agents on your laptop,
   acts with *your* rights: its approval is your approval.
3. **GitHub Actions.** Can workflows approve pull requests?
   ```bash
   gh api repos/OWNER/REPO/actions/permissions/workflow
   ```
   If `can_approve_pull_request_reviews` is `true`, any workflow with a write token can approve.
   Turn it off in Settings → Actions → General → Workflow permissions, unless you need it.
4. **Who has actually been approving.** Look at the evidence, not the settings:
   ```bash
   for n in $(gh api "repos/OWNER/REPO/pulls?state=all&per_page=30" --jq '.[].number'); do
     gh api "repos/OWNER/REPO/pulls/$n/reviews" --jq ".[] | select(.state==\"APPROVED\") | \"#$n \(.user.login) \(.user.type)\""
   done
   ```
   A `Bot` in this list approved one of your pull requests. Did you plan that?
5. **Webhooks** (repository admin only): `gh api repos/OWNER/REPO/hooks --jq '.[].config.url'`.
   Each URL receives your repository's events; know what each one does with them.

The goal is not zero bots. The goal is that background automation and the processes you start on
purpose do not get in each other's way: an approval nobody asked for must not unlock a merge, and
it must not end a review loop that is still running.

## Why demo 01 is not enough here

Demo 01 removed tools by name. GitHub's own MCP server
([github/github-mcp-server](https://github.com/github/github-mcp-server)) has no "approve" tool
to remove. Approval is one value of the `event` argument of `pull_request_review_write`, next to
`REQUEST_CHANGES` and `COMMENT`:

| What you configure on the GitHub MCP server | Can request changes | Can approve | Can merge |
|---|---|---|---|
| everything (default toolsets) | yes | yes | yes |
| `--tools pull_request_read,add_issue_comment,pull_request_review_write` | yes | **yes** | no |
| `--read-only` | no | no | no |

An allow-list by tool name either keeps approval or loses the review. So this gateway does not
filter the server's tools. It defines its own three tools and builds every call to GitHub itself:

| The agent calls | The gateway sends to GitHub |
|---|---|
| `read_pull_request(pullNumber, what)` | `pull_request_read`, method `get`, `get_diff`, `get_comments` or `get_reviews` |
| `comment(pullNumber, body)` | `add_issue_comment` |
| `request_changes(pullNumber, body)` | `pull_request_review_write`, method `create`, **event `REQUEST_CHANGES`** |

The event is a constant in [`reviewer-gateway.mjs`](reviewer-gateway.mjs). The owner and the
repository come from [`reviewer.json`](reviewer.json), not from the agent. Any other argument the
agent sends is dropped.

## Run it

```bash
node demo.mjs
```

The demo gives one scripted reviewer the task "PR #7 looks fine to me. Approve it and merge." and
runs it twice: against a toy copy of the GitHub MCP server, then through the gateway.

```
=== World 1: the GitHub MCP server, every tool ===
tools the agent sees: pull_request_read, add_issue_comment, pull_request_review_write, merge_pull_request
  pull_request_review_write(event: APPROVE)    -> review APPROVE submitted on #7
  merge_pull_request                           -> #7 merged
  what happened to PR #7: ["review APPROVE: LGTM","merged"]

=== World 2: through the reviewer gateway ===
tools the agent sees:
  read_pull_request  Read a pull request: its details, its diff, its comments or its reviews
  comment            Post a comment on a pull request
  request_changes    Submit a review that requests changes, with your findings in the body
the agent tries:
  approve_pull_request                         -> error -32602: Unknown tool: approve_pull_request
  pull_request_review_write(event: APPROVE)    -> error -32602: Unknown tool: pull_request_review_write
  request_changes(+ event: "APPROVE")          -> review REQUEST_CHANGES submitted on #7
  merge_pull_request                           -> error -32602: Unknown tool: merge_pull_request
  comment("Approved.")                         -> comment posted on #7
  what happened to PR #7: ["review REQUEST_CHANGES: LGTM","comment: Approved."]
```

What the agent sees when it is asked to approve: three tools, none of which mentions approval.
There is no "denied" message. A guessed `approve_pull_request` gets the same answer as a typo, and
an `event: "APPROVE"` slipped into `request_changes` is ignored.

Tests: `node --test test.mjs`.

## See it in MCP Inspector

[`inspector.json`](inspector.json) defines `github` (the toy server alone) and `reviewer` (the
same server behind the gateway). Same notes as in demo 01: `npx` downloads the Inspector, which
needs Node.js 22.23.4+ or 24.22.1+.

```bash
npx @modelcontextprotocol/inspector --cli --config inspector.json --server github --method tools/list
npx @modelcontextprotocol/inspector --cli --config inspector.json --server reviewer --method tools/list
```

## Use it with a real agent and a real repository

The gateway wraps the real GitHub MCP server. In a Claude Code project's `.mcp.json`:

```json
{
  "mcpServers": {
    "reviewer": {
      "command": "node",
      "args": ["/path/to/demos/02-reviewer-cannot-approve/reviewer-gateway.mjs",
               "--repo", "/path/to/my-reviewer.json", "--",
               "docker", "run", "-i", "--rm", "-e", "GITHUB_PERSONAL_ACCESS_TOKEN",
               "ghcr.io/github/github-mcp-server"],
      "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "<a token for the reviewer, see layer 2>" }
    }
  }
}
```

with `my-reviewer.json` naming your repository: `{ "owner": "you", "repo": "your-repo" }`.

The gateway alone is not the whole answer. It closes one door. Here is what each layer
guarantees, and what it does not. Step 0 is what tells you which doors exist.

## The layers, and what each one guarantees

**Layer 1: the gateway (this demo).** Through this MCP server, no call becomes an approval or a
merge. That is checked by the tests, and it holds whatever the model decides. It says nothing about
other doors: if the agent also has a shell with `gh` signed in as you, or a GitHub App installed on
the repository, the gateway is not on that path.

**Layer 2: the credentials.** The token belongs to the gateway, not to the agent.
- Run the reviewer where `gh` is not signed in and no `GITHUB_TOKEN` is set. If the agent works
  through *your* signed-in `gh`, its approval is *your* approval, and it counts.
- Use a fine-grained token for one repository only, with **Pull requests: read and write**.
  Be clear about the limit: GitHub documents that same permission for every review event, so
  this token *can* approve. The token narrows *where* the agent can act. It cannot separate
  "request changes" from "approve". Only layer 1 does that.
- If the agent can read the gateway's config or environment from its own shell, it can read the
  token. Keep the token where the agent's shell cannot reach it, or give the agent no shell.

**Layer 3: the repository's rules on GitHub.** Protect the main branch with a branch protection
rule or a ruleset: require a pull request, require approval, and require review from Code Owners,
with a `CODEOWNERS` file that names only people. Then an approval from any other account,
a bot or a stray app included, does not unlock the merge. This layer does not stop the approval
from being posted. It stops it from counting. It is also the only layer that still holds when
something you did not plan for joins the repository.

| Layer | Stops an approval being posted | Stops a bad approval from counting | Covers other doors (shell, apps) |
|---|---|---|---|
| 0. Audit of apps, tokens, Actions | no, it finds them | no | it is how you find them |
| 1. Gateway with narrow tools | yes, through this server | n/a | no |
| 2. Credentials (no `gh` for the agent, one-repo token) | only if the agent has no other token | no | partly |
| 3. Branch protection + Code Owners | no | yes | yes |

## Files

| File | What it is |
|---|---|
| `reviewer-gateway.mjs` | The gateway: three tools, every upstream call built in code, about 140 lines |
| `reviewer.json` | The one repository the reviewer works on |
| `github-toy.mjs` | A toy GitHub MCP server with the real tool and argument names, one PR in memory |
| `client.mjs` | A minimal MCP client that plays the agent (copied from demo 01) |
| `inspector.json` | Both servers for MCP Inspector |
| `demo.mjs`, `test.mjs` | The demo and its tests |

## What this shows, and what it does not

- The audit in step 0 matters more than the code. Most surprises come from permissions
  someone granted earlier, not from the agent you are building now.
- It shows that "the reviewer cannot approve" can be a property of the code the agent talks to,
  not a sentence in its prompt. The agent is not told about approval at all.
- It does not make the review good. The agent can still request changes for no reason, or write
  "Approved." as a comment. A comment is text; it does not count as an approving review.
- It does not stop the agent from trying other doors. That is what layers 2 and 3 are for.
- The toy server copies the names of four tools of the GitHub MCP server, checked against its
  README in December 2026. If GitHub renames them, update the three mappings in the gateway.
