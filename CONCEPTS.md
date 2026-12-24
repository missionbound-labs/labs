# World, mission, run

Three words these demos use, and how they fit with rules that allow and deny. This is how we think about it
now, not a standard. The last section says what a demo already shows and what is only an idea.

## Definitions

| Word | What it is | Has a goal? | Has a state? |
|---|---|---|---|
| **World** | What is possible for an agent: the tools that exist for it, and what each can be asked to do | no | no |
| **Mission** | A goal, a world for it, and the condition by which it is done. A description | yes | no |
| **Run** | One start of a mission, with its own inputs. It reads, it writes, it ends | its mission's | yes |

If you know Kubernetes: a mission is the pod's description, a run is the pod.

A world is **closed** when the list of tools is the whole answer to "what can this agent do?". It is **open** when a
tool in it, such as a shell, can do more than its name says. A coding assistant with a shell works in an open world, and has
no mission in this sense.

A mission is meant to be closed, and its file alone does not make it so. If one of the tools takes any command from the agent, the
file has the form of a mission and the world is still open. Demo 21 keeps such a file on purpose,
[`mission-everything.json`](demos/21-mission-run/mission-everything.json), to show the difference.

A run starts with its mission's world. If that world changes on the way, it changes for this run only.

```mermaid
flowchart LR
  M["Mission<br/>goal, world, done"] -->|pr = 7| R7["Run for #7<br/>its own state"]
  M -->|pr = 8| R8["Run for #8<br/>its own state"]
```

## Questions and answers

**Isn't a mission just a list of tools with a name?**
The list is its world. The mission adds what the work is for and when it counts as done. Two missions can share a world.

**What does a mission have to hold?**
As little as possible. The name, and a description if you want one, are labels for people. For everything else one rule draws the
line: a field exists only if code reads it, and what only the model reads is the prompt.

| Part | Why |
|---|---|
| Name | A person finds the mission by it |
| Prompt | The goal, the instructions, what a good result is. Free text, with no structure imposed |
| Tools and their parameters, and the inputs a run is given | This is the boundary |
| The condition for done, and limits | Only what code can check |

The goal has no field of its own: it is in the prompt.

**Can code tell that a mission is done?**
In part. "Done" is three questions:

| Question | Who answers |
|---|---|
| When does the run stop? | The agent has finished; or code stops it, when the time or another limit is used up |
| Was the needed action done? | Code: the tool named in the mission has worked, and the gateway saw it |
| Was it done well? | A person, or another model. Code can say so only for some work, such as "the tests passed" |

So a record can say "the comment was left". It should not say "the problem is solved". And an agent's own "done" proves nothing.

**An agent read something hostile. Is the mission spoiled?**
No, the run is. We call it *tainted*: from then on its text may be steering the agent. The mission is a description
and does not change, so the next run does not inherit the taint.

**If a mission lists what exists, are allow and deny rules obsolete?**
Not everywhere:

| Where | What does the work |
|---|---|
| Inside a mission | The list. What is not in it does not exist, so there is nothing to forbid, and nothing to argue with |
| In an open world | Allow, ask and deny. A list of tools cannot say what a shell may do |
| Above missions | A ceiling: whoever owns the machine lists what any mission there may use. It is a list of what is allowed, too |
| When it matters who performs the work | Their rights are intersected with the mission before the start. The agent gets a shorter list, not refusals |

**What should happen to the tools once a run is tainted?**
The run's list should get shorter, and never longer again. Removing every tool that writes outside is too much, though: the
mission "read the ticket and answer it" could never end. So the author decides for each such tool, in advance:

| The tool | Fits when |
|---|---|
| disappears | the mission can end without it |
| asks a person | the words matter, and somebody is there to read them |
| stays | the target is pinned, so the text cannot send the write elsewhere |

"Stays" protects where a write goes, not what it says.

**Is a narrow tool always one raw tool with some arguments fixed?**
That is the simple case, and a raw tool taken unchanged is the simplest. Behind a narrow tool there can also be code that
calls several raw tools and works on their results. Write that code before the run, with a model's help if you like, and
have a person review it. Then it is fixed. Code that a model writes during the run is left out on purpose: nobody has read it
when it starts to act. Reviewed code can return "2 tests failed" in place of a stranger's text, which leaves less
to be steered by. The price: you now trust that code, so its calls have to stay under the ceiling as well.
Part of the review can be code too: if the raw tools carry labels, a checker can go through every path of the function before
it runs, and refuse one that would read a stranger's text and then act outside. [Demo 24](demos/24-checked-function/) does this.

**Can a mission bound what an agent says, and not only what it does?**
In part. An action need not have an effect outside: a tool can exist only to say something in a fixed form. Once saying is a tool
call like any other, the mission can decide which statements exist and who fills in each part. No gateway can prove free text true. But a claim that rests on a fact of the run can be filled in by code: the agent
decides to report, and the gateway states the test result. The agent cannot misstate it there.

## In short

1. A world says what is possible. A mission says what for, and when it counts as done. A run is where things happen.
2. State belongs to the run.
3. In a closed world, absence does the work of deny.
4. Rights are settled before the start, and each step can only shorten the list.
5. During a run its list of tools can only get shorter.
6. Models help at design time, on drafts a person reviews. During a run, fixed rules decide.
7. Apart from its labels for people, a field of a mission exists only if code reads it. What only the model reads is the prompt.

## What the demos show today

| Idea | Where |
|---|---|
| A tool that is absent: nothing to call and nothing to argue with | [Demo 01](demos/01-absent-tool/) |
| Deny rules on tools that exist | [Demo 03](demos/03-mandate-gate/), [Demo 04](demos/04-temporal-gate/) |
| Narrow tools written in code | [Demo 02](demos/02-reviewer-cannot-approve/) |
| A mission as a file, and two runs of it; a model drafts, a person reviews | [Demo 21](demos/21-mission-run/) |
| Done, as far as code can tell: `done_when` names the tools that have to work, `deadline_s` stops the run | [Demo 21](demos/21-mission-run/) |
| A result stated by the gateway | [Demo 21](demos/21-mission-run/) |
| A small part of a ceiling: the mission names a server, the owner of the machine says what that starts | [Demo 21](demos/21-mission-run/), `servers.json` |
| A list that gets shorter during a run | An idea. The nearest is [Demo 04](demos/04-temporal-gate/): after a ticket is read the export is denied, but the tool still exists |
| Code over several raw tools, checked before it runs | [Demo 24](demos/24-checked-function/). Not yet as a part of a mission |
| Rights intersected with a mission | An idea. No demo yet |
