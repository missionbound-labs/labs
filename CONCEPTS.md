# World, mission, run

Three words these demos use, and how they fit with rules that allow and deny. This is how we think about it
now, not a standard. The last section says what a demo already shows and what is only an idea.

## Definitions

| Word | What it is | Has a goal? | Has a state? |
|---|---|---|---|
| **World** | What is possible for an agent: the tools that exist for it, and what each can be asked to do | no | no |
| **Mission** | A goal, a world for it, and the condition that ends it. A description | yes | no |
| **Run** | One start of a mission, with its own inputs. It reads, it writes, it ends | its mission's | yes |

If you know Kubernetes: a mission is the pod's description, a run is the pod.

A world is **closed** when the list of tools is the whole answer to "what can this agent do?". It is **open** when a
tool in it, such as a shell, can do more than its name says. A mission's world is always closed. A coding assistant
with a shell works in an open world, and has no mission in this sense.

```mermaid
flowchart LR
  M["Mission<br/>goal, world, end"] -->|pr = 7| R7["Run for #7<br/>its own state"]
  M -->|pr = 8| R8["Run for #8<br/>its own state"]
```

## Questions and answers

**Isn't a mission just a list of tools with a name?**
The list is its world. The mission adds what the work is for and when it is over. Two missions can share a world.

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
Its world should get narrower, and never wider again. Removing every tool that writes outside is too much, though: the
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
have a person review it. Then it is fixed. It can return "2 tests failed" in place of a stranger's text, which leaves less
to be steered by. The price: you now trust that code, so its calls have to stay under the ceiling as well.

**Can a mission bound what an agent says, and not only what it does?**
In part. No gateway can prove free text true. But a claim that rests on a fact of the run can be filled in by code: the agent
decides to report, and the gateway states the test result. The agent cannot misstate it there.

## In short

1. A world says what is possible. A mission says what for, and when it is over. A run is where things happen.
2. State belongs to the run.
3. In a closed world, absence does the work of deny.
4. Rights are settled before the start, and each step can only shorten the list.
5. During a run the world can only narrow.
6. Models help at design time, on drafts a person reviews. During a run, fixed rules decide.

## What the demos show today

| Idea | Where |
|---|---|
| A tool that is absent, compared with one that is denied | [Demo 01](demos/01-absent-tool/) |
| Narrow tools written in code | [Demo 02](demos/02-reviewer-cannot-approve/) |
| A mission as a file, and two runs of it; a model drafts, a person reviews | [Demo 21](demos/21-mission-run/) |
| A result stated by the gateway | An idea being tried in Demo 21 |
| A small part of a ceiling: the mission names a server, the owner of the machine says what that starts | [Demo 21](demos/21-mission-run/), `servers.json` |
| Rights intersected with a mission; a world that narrows during a run; code over several raw tools | Ideas. No demo yet |
