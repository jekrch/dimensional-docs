---
dimensional: 0.5
layers:
  - name: Overview
    holds: what the team does at each step and why, in plain words
  - name: Mechanics
    holds: the specific checks, files, settings, commands and rules, as a team would set them up
  - name: Evidence
    holds: what the team measured, what it claims without numbers, and what it leaves open
budgets: [60, 450]
---

# Code review when agents write the code

Example · Layers: overview · mechanics · evidence

Claude writes about 90 percent of Claude Code's own code, more than people can read line by line. In October 2026 the team described how it reviews that code anyway.[@osmani2026] Machines do most of the reading, people look where a change is risky, and mistakes are quick to undo. Over the summer, merged changes doubled while the share reverted fell.

## Review exists to catch what could go wrong

Code review[^review] has two jobs: catch problems before they ship, and spread knowledge of the code. When agents[^agent] produce changes by the thousand, nobody can read every line. So the team replaced "did a person read this?" with a sharper question: what could go wrong with this change, and which check, automated or human, is best placed to catch it?

<details>
<summary>Mechanics</summary>

> <br>
>
> Review used to be a gate at the end of the road: the code was finished, then someone read it. On this team it runs continuously, "more like spellcheck while you write." By the time a person is asked to look, most changes have already been reviewed and fixed by Claude at least once.
>
> The two jobs get different answers. Catching problems moves mostly to automated layers, covered in the sections that follow. Spreading knowledge of the code moves to explainers written on request, covered near the end.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> The pressure is measured across Anthropic's main repository, its monorepo[^monorepo]. Changes landing there per day went from about 2,500 in May 2026 to more than 30,000 in September. Claude Code lives in a separate repository, which the article says is "seeing a lot of pressure too," without giving its own count.
>
> The 90 percent figure is presented as something the team has said before. The article doesn't say how it was counted.
>
> <br>

</details>

## Human time is the budget and reverts the guardrail

The scarce thing is people's attention. The goal is for most changes to merge with at most one person involved, who may be the author. Time saved on review is lost if it returns as time spent fixing what broke, so the rate of reverts[^revert] and incidents[^incident] is the guardrail. If it rises, the time was only moved.

<details>
<summary>Mechanics</summary>

> <br>
>
> The goal covers all the Claude Code repositories: the command-line tool, the desktop and web apps, and the mobile apps. Three numbers track the human time spent on review:
>
> - approvals by a person per pull request[^pr], at the median and the 95th percentile
> - comments left by people
> - how long a pull request waits on a person
>
> Revert and incident rates sit beside them. A drop in the first three only counts if the last two hold steady.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> From June to September 2026, merged pull requests to Claude Code more than doubled, and the share that had to be reverted fell by more than 40 percent. The article gives these as ratios only, with no counts of pull requests or reverts, and it publishes no values for the approval, comment or waiting-time measures it names.
>
> The period also saw every change described below at once, so the article can't say how much of the drop in reverts any single layer earned, and it doesn't try.
>
> <br>

</details>

## Every change passes several checks before a person

A change crosses a series of layers. Its agent tests its own work, automated tests run, AI reviewers read it, a security pass looks for holes, and only then does a person approve it, if the change needs one. Each layer misses some problems. Few get through all of them, and a quick rollback[^rollback] handles the rest.

<!-- dd:figure review-path -->
The path a change takes from an engineer's laptop to users, from the article's diagram of it. Pick a kind of change and whether its author is on the repository's trusted list, and see which steps run on their own, which need a person, and how many people must approve.
<!-- /dd:figure -->

<details>
<summary>Mechanics</summary>

> <br>
>
> | Stage | Step | Who | What it does |
> |---|---|---|---|
> | Before the pull request | Verification | Agent | Runs the tests, build and linter[^lint]; a second agent reviews the diff[^diff] in a fresh context |
> | Every pull request | Required CI[^ci] | Automated | Lint, type checks, tests on every platform, build and packaging; a red result blocks the merge |
> | Every pull request | Claude code review | Automated | Agents hunt for bugs in parallel, verifiers vote on each finding, survivors are ranked by severity |
> | Every pull request | Security review | Automated | A separate pass; an open finding from either review blocks the merge |
> | Every pull request | Risk-based approval | Person, scaled by risk | A classifier sets the tier: no person, one, or two; some paths always need a person |
> | Merging | Merge queue | Automated | Checks run again on the latest code with the change applied |
> | After the merge | Flag, used internally first | Automated | New behavior stays behind a flag, on for Anthropic staff first |
> | After the merge | Gradual release | Automated | The `latest` channel first; the `stable` channel trails it |
> | After the merge | Watch, fix forward or roll back | Person | The author and on-call watch; flags turn off fast, broken builds are reverted |
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> The article draws the layers as a stack of filters, each catching some problems and missing others, with rollback underneath. The diagram is qualitative. It gives no rate at which any layer catches problems, so the claim that few problems get through all of them rests on the team's experience.
>
> <br>

</details>

## The authoring agent proves its work before review

Before anyone else sees a change, the agent that wrote it must show that it works: run the tests, build the app, or compare a screenshot with the design. A second agent, starting fresh, then reads the change. When reviewers keep flagging the same mistake, the team fixes the instructions agents read, so the mistake stops recurring.

<details>
<summary>Mechanics</summary>

> <br>
>
> The two habits, giving Claude something it can run and having a fresh subagent review the diff, come from the team's published best-practices guide. Before opening a pull request, many engineers also run internal skills: one hunts for bugs, one simplifies the diff, one checks the behavior end to end. Changes to the interface are checked against the design guidelines.
>
> A comment the automated reviewer makes again and again gets fixed at its source: in a skill, as a lint rule, or in one of two instruction files.
>
> - **`CLAUDE.md`** states the stack, conventions, goals and non-goals. Every review loads it, so the team keeps it short and points to other documents for detail. The reviewer flags code that breaks a convention written there, and changes that leave a line in it out of date.
> - **`REVIEW.md`** is written by the code's owners to tell the reviewer what matters in their part of the code. Good ones are short. They say what failure looks like in that repository ("for docs it's 'it lies,' for config it's 'it misroutes'"), cap the nits, list paths to skip, ask for a file and line as evidence instead of a guess from a name, and ask for a summary that "starts with a count and says plainly when there's nothing to fix."
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> Boris Cherny, who created Claude Code, calls verification "probably the most important thing" for good results and estimates that it makes the final result "two to three times better." The article presents that as his estimate, not a measurement. The team also checks separately whether the reviewer follows each `REVIEW.md`, but reports no results from that check.
>
> <br>

</details>

## Several AI reviewers hunt bugs and vote on each

Every pull request gets an AI review before a person looks. Several agents search for bugs at once, and a separate group votes on each finding. Only findings enough of them agree on get posted. Each finding is labeled by severity, and bugs the change didn't introduce are marked so they don't look like the author's fault.

<details>
<summary>Mechanics</summary>

> <br>
>
> The review reads the diff against the whole repository and against what the pull request says it is for. It asks whether the change solves its problem, fits the system, or breaks something else, and on a bug fix it looks for the root cause.
>
> The same reviewer is sold as Code Review for Claude Code, generally available on Team and Enterprise plans. The `/code-review` command runs a lighter version locally. Admins set each repository to Quick, Standard or Deep; the article says Deep is worth it "where one missed bug costs more than the extra review time."
>
> Findings about style, diagnostics or cleanup alone are dropped before posting. The rest appear as inline comments sorted by severity and tagged **Important**, **Nit** or **Pre-existing**. Review agents also run nightly over code that has already merged, looking for old bugs.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> When the product launched as a research preview, the share of internal pull requests that got substantive review comments went from 16 percent to 54 percent. The article doesn't give the period behind either figure. Most pull requests over 1,000 lines get findings, and most small ones come back clean.
>
> The team A/B tested its filters on its own pull requests before keeping them, but doesn't publish those results.
>
> <br>

</details>

## Open findings and failing checks block the merge

Nothing merges[^merge] while a finding goes unanswered. The author fixes it or closes it with a reason, often with an agent fixing it overnight. A separate security review blocks the same way, as do the automated tests, lint and build. The pull request form also asks how the change was tested and how to undo it.

<details>
<summary>Mechanics</summary>

> <br>
>
> A false positive is cleared by closing its thread with a short reason. If a later commit fixes the problem, the finding clears on its own. The security review runs as an open-source GitHub Action or as the `/security-review` command, and Anthropic's support site covers setting it up.
>
> The pull request template asks how the change was tested and how to revert it. Claude can fill that in, but the person who asked for the change signs off on it.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> "A typical CLI pull request may run dozens of checks before anyone looks at it," the article says. It gives no false-positive rate for either review, so the cost of clearing wrong findings isn't stated.
>
> <br>

</details>

## Each change's risk sets how many people approve

A classifier[^classifier] reads each change and puts it in a risk tier. Low-risk changes, like docs or features hidden behind a flag[^flag], need no human approval once the checks pass. Ordinary changes need one person, the riskiest two. Some files, such as the build pipeline's own settings, always need a person, and an agent's approval never counts as one.

<details>
<summary>Mechanics</summary>

> <br>
>
> | Risk | Examples | Approvals by people |
> |---|---|---|
> | Low | Docs, copy, internal-only features, additive changes behind a flag | None once automated review and security checks are green |
> | Medium | Ordinary product changes, and sensitive areas such as caching, the auto-updater or system prompts | One |
> | High | The highest-risk code, plus a small set of paths that always need two | Two |
>
> Four rules sit on top of the tiers:
>
> - **The change sets the tier.** A second classifier asks whether this particular change needs another person even when its tier says no. Paths the owners list as sensitive, and every CI workflow file, always need a person.
> - **Lighter paths are for trusted authors.** Only people on the repository's trusted list, mostly the team that owns it, get them. Everyone else needs a second person to approve.
> - **The prompter is accountable.** On a pull request an agent wrote, the person directing the agent counts as one of the required reviewers, as if they had typed the code.
> - **An approval covers one commit.** If commits land that the system can't vouch for, such as an agent's push or a merge someone resolved by hand, the approval has to be given again.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> The article gives the tiers by example only. It doesn't say what the classifier looks at, how often it is wrong, or what share of pull requests falls in each tier, so how much work merges with no person approving isn't stated.
>
> <br>

</details>

## A queue, flags and staged releases limit the damage

Approved changes wait in a merge queue[^queue] that reruns every check against the latest code, so two changes that pass alone can't break each other. New behavior ships behind a flag to Anthropic staff first, then to an early channel, then to everyone. Flags turn off without a new release, and broken builds are reverted.

<details>
<summary>Mechanics</summary>

> <br>
>
> Public releases go to the `latest` channel first and the `stable` channel trails it. Claude Code has a weekly on-call rotation, and each incident review asks which layer should have caught the problem.
>
> Spotting a bad merge still depends on the author and on-call watching, with dashboards of revert and incident rates beside them. A colleague's argument sets the direction: "slowing down does lower your error rate, but mostly because you're doing less of everything." The team prefers getting faster at noticing and fixing problems.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> The team doesn't yet have circuit breakers that tighten approval automatically when revert or incident numbers move, and its engineers want them before more code moves to merging with no person approving. The claim that heavy internal use "often surfaces regressions before users do" comes without numbers.
>
> <br>

</details>

## Past incidents grade the reviewer every day

The team gathered old changes that caused incidents or had to be reverted, and had engineers who know that code confirm each bug and where it lived. The AI reviewer runs against this collection daily. A change to its instructions, tools or model is kept only if the score goes up, and every new incident adds a case.

<details>
<summary>Mechanics</summary>

> <br>
>
> Each case is a past pull request with the fix or revert that followed it, checked by an expert. The loop runs: an incident or revert becomes a checked case, the case joins the set, someone changes the reviewer, the daily run scores the change against every case, and the change stays only if the score rose.
>
> The set measures misses. Noise is measured two other ways. Every reviewer comment is sorted by how the author answered: fixed it, said it was wrong, said the code was intentional, or decided it didn't matter. The reviewer also runs on pull requests known to be clean, and the team counts how often it reports something "that would have led someone to make a harmful change." The written priority is catching real bugs first and cutting review rounds second.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> The article doesn't give the size of the incident set, the reviewer's score on it, or the share of comments in each of the four answers.
>
> <br>

</details>

## Agents answer every comment, so review rounds need a cap

A person can wave off a small comment in seconds. An agent makes another commit, triggering another review. One change went through more than fifty rounds overnight, and most of what the reviewer kept finding was old code it had already passed. The team capped the rounds, and changes now pass in fewer of them.

<!-- dd:figure review-rounds -->
Internal pull requests before and after the changes that make reviews converge. Passing after one round of review and fixes rose from 65 percent to 78 percent, needing five or more rounds fell from 8.9 percent to 1.5 percent, and the mean number of reviews to pass fell from 2.08 to 1.32.
<!-- /dd:figure -->

<details>
<summary>Mechanics</summary>

> <br>
>
> The team had grown used to several review rounds by default, which can be worth it on a risky change but not on every pull request. It now tracks rounds-to-pass alongside recall[^recall], and changed the reviewer in four ways:
>
> - **A round cap.** After three rounds, the reviewer asks the author to step back and reconsider the approach.
> - **Diff-only re-review.** After the first few passes, only the new changes are reviewed.
> - **The class of bug.** A finding names the kind of mistake, so the author fixes every instance instead of one line.
> - **No repeats.** A finding already posted isn't posted again.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> Running `git blame`[^blame] over what the reviewer kept flagging showed that about 59 percent of it was code that had been there since the reviewer's first pass. It was rarely finding new bugs, only a few more old ones each round.
>
> | Internal pull requests | Before | After |
> |---|---|---|
> | Pass after one round of review and fixes | 65% | 78% |
> | Need five or more rounds | 8.9% | 1.5% |
> | Mean reviews to pass | 2.08 | 1.32 |
>
> The article doesn't give the dates or the number of pull requests behind either column, or whether recall changed.
>
> <br>

</details>

## People still decide direction, risk and ownership

Pulling a senior engineer away to catch a routine slip costs far more than an automated review. People keep the decisions that need judgment: whether a change should exist at all, risky code such as billing and the auto-updater, designs others will copy, and whether the evidence convinces. A person answers for every change that ships, whoever typed it.

<details>
<summary>Mechanics</summary>

> <br>
>
> The evidence a reviewer reads is the test output, the command that ran and its result, a screenshot, and the AI reviewer's findings. The rule for a person approving: "If you can't say what the checks would miss, ask for a real review rather than a quick approval."
>
> Direction stays with people even where the volume problem is solved. One team that declared its review bottleneck solved still kept human review for changes from outside the team, so that someone asks "should we even do this?"
>
> <br>

</details>

## Explainers on demand replace reading every diff

People still need to learn the code, even when machines do most of the reading. Nobody on the team holds all of it in their head, and nobody is expected to. Before changing a part, engineers ask Claude to explain that slice, which takes minutes and matches the code as it is that day. Some ask Claude to draw it.

<details>
<summary>Mechanics</summary>

> <br>
>
> A typical question is "How does Claude Code retrieve managed settings?" The answer covers one slice of the code base, the part about to change. The article puts the tradeoff plainly: a one-line copy change teaches almost nothing, and an explainer for the module you are about to change teaches a lot.
>
> The team also works in open Slack channels, so people see what others are building while they build it.
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> The team has no formal process for spreading knowledge of the code, and the article offers no measure of whether understanding has suffered since people stopped reading most diffs.
>
> <br>

</details>

## Whoever lands a change fixes it, without blame

If a small or medium change breaks something, its author usually fixes it, knowing it best. That works because changes are small, nearly everything can be undone in minutes, and problems surface fast through telemetry[^telemetry] and the team's own use. Incident reviews look at the system that let the problem through. Work that shouldn't land gets closed early.

<details>
<summary>Mechanics</summary>

> <br>
>
> Blast radius[^blast] sets the bar: expensive code gets more people and more checks. Flags, reverts and staged releases undo most mistakes in minutes.
>
> Ownership is shared in the open channels. Anyone can see a thread, pick it up, or point a Claude at a gap, and feedback comes from people who don't own the code too.
>
> Agents make it cheap to start things, so some work shouldn't land at all. Usually someone in the channel asks why, cites an earlier decision, or proposes a simpler route, and the author closes or reshapes the pull request. The code was quick to write, so closing it isn't felt as a loss. The advice is to raise a different direction in the thread early, before it becomes a blocking comment on a finished pull request.
>
> <br>

</details>

## Other teams can assemble most of this today

Most of the pieces are available outside Anthropic. A team can start with short instruction files, AI and security review on one repository, written risk tiers that start strict, a merge queue with flags and staged releases, and an evaluation set built from its own incidents. Human time is the measure, with reverts and incidents as the guardrail.

<details>
<summary>Mechanics</summary>

> <br>
>
> **Before the pull request**
>
> - Give your agent checks it can run, listed in a short `CLAUDE.md`, plus hooks that run formatters and linters.
> - Run `/code-review` and `/security-review` locally, or a subagent review in a fresh context.
> - Add a `REVIEW.md`, and move comments reviewers keep repeating into it.
>
> **On every pull request**
>
> - Require CI, and add "Testing", "Risk" and "How to revert" sections to the pull request template.
> - Add an AI reviewer, Code Review for Claude Code or the Claude Code GitHub Action, on one repository. Tune its `REVIEW.md` for a few weeks, then widen.
> - Add automated security review, and require every review thread resolved before merge.
> - Match review effort to risk: Quick on routine changes, Deep where a missed bug is expensive.
> - Cap review rounds, and after the first few, re-review only the new diff.
>
> **Approval**
>
> - Write down risk tiers set by the change, not the author. Start strict and loosen with evidence.
> - Keep the lighter approval paths for trusted authors.
> - Use `CODEOWNERS` and branch protection so that auth, billing, CI and release workflows, and installers always need a person.
> - Never let a bot's approval stand in for a required person's, and dismiss approvals when new commits land.
>
> **Merge and after**
>
> - Use a merge queue, feature flags, internal use first, staged releases and one-step rollback.
> - Turn incidents and reverts into an evaluation set, and rescore the reviewer whenever its prompts, tools or model change.
> - Measure human time, with revert and incident rates as the guardrail.
>
> <br>

</details>

## The line for merging with no person keeps moving

The public review product posts findings and leaves approval to people. Inside Anthropic, owners choose which low-risk changes merge on automated checks alone, and that set keeps growing. When a review misses something, the team asks what the model didn't have in front of it and adds that to an instruction file, skill or check.

<details>
<summary>Mechanics</summary>

> <br>
>
> The fix for a miss lands in one of three places: `CLAUDE.md`, a skill, or a new automated check. The aim, in the article's words, is "less human time per change, and no more reverts than before."
>
> <br>

</details>

<details>
<summary>Evidence</summary>

> <br>
>
> The article ends by inviting teams that let agents open pull requests to say which checks they've automated, which still need a person, and what the team has wrong. The open gap it names itself is the circuit breaker: nothing yet tightens approval automatically when revert or incident rates rise.
>
> <br>

</details>

---

Source:

- [@osmani2026] Addy Osmani, Morgan Westlee Lunt and Qing Wang, [How the Claude Code team does code review](https://claude.dev/blog/solving-code-review-at-anthropic/), Claude blog, October 15, 2026.

Linked from it:

- [Code Review for Claude Code](https://code.claude.com/docs/en/code-review), Claude Code documentation: Quick, Standard and Deep reviews and `REVIEW.md`.
- [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices), Claude Code documentation: verification and fresh-context review.
- [Automated security reviews in Claude Code](https://support.claude.com/en/articles/11932705-automated-security-reviews-in-claude-code), Claude help center: the GitHub Action and `/security-review`.
- [Anthropic engineering blog](https://www.anthropic.com/engineering/redesigning-source-control), on redesigning source control: the monorepo's change volume.

[^review]: Having someone other than the author check a change to the code before it becomes part of the product.
[^agent]: An AI model that carries out a task on its own, here writing and changing code, running tools and responding to feedback.
[^monorepo]: A single repository that holds the code for many projects at once.
[^revert]: Undoing a change after it has been accepted, usually because it broke something.
[^incident]: A failure that affects people using the product, serious enough to need a response from the team.
[^pr]: A proposed change to the code, submitted for review before it is accepted. Usually shortened to PR.
[^rollback]: Returning the product to its last working version.
[^lint]: A tool that checks code for common mistakes and breaches of style rules without running it.
[^diff]: The lines a change adds, removes or alters, shown side by side with the old code.
[^ci]: Continuous integration: a service that builds the code and runs its automated tests on every proposed change.
[^merge]: To accept a change into the main copy of the code that the product is built from.
[^classifier]: A model that sorts things into categories; here, one that reads a change and decides how risky it is.
[^flag]: A switch in the code that turns a new behavior on or off for chosen users without releasing a new version.
[^queue]: A line that accepted changes wait in so they can be tested one after another against the latest code before they go in.
[^recall]: The share of real bugs a reviewer catches.
[^blame]: A git command that shows, for each line of a file, which commit last changed it.
[^telemetry]: Data the product reports about its own use and errors.
[^blast]: How much breaks, and for how many people, if a change goes wrong.
