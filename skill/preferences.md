# Writing preferences

The protocol decides a document's structure. How it sounds, who it assumes, and how hard it goes are up to the writer, and a person who writes many documents with this skill shouldn't have to say the same things each time. They get saved as preferences and read before each document.

## Where they are kept

- **Personal:** `~/.claude/dimensional-docs/preferences.md`. Applies to everything this person writes.
- **Project (optional):** `.dimensional-docs/preferences.md` at a repository's root. This is a house style the whole team shares and commits. Where it differs from the personal file, it wins inside that repository.

Read both, if they exist, before choosing a layer model. A request in the current conversation beats either file ("make this one formal" means this one). When there's no filesystem to keep them on, use the session's own memory if it has one. Failing that, use them for this conversation only, and say so once.

Preferences shape the writing inside the protocol, never the protocol itself. A preference can set the voice, the reader assumed, word budgets (written into the document's `budgets:` front matter), a favourite layer model, or `blocks: plain`. A preference can't drop first layers, nest blocks, or make lint fail. If one asks for that, say which rule it runs into and save the nearest thing that fits.

## The file

Plain Markdown, short enough to read in a few seconds, written as instructions to the writer. Keep only the headings that have something under them:

```markdown
# Dimensional docs preferences

Updated 2026-12-01.

## Readers
Engineers on my team and new hires; assume they know TypeScript and Postgres, not our codebase.

## Complexity
First layers for a newcomer: no jargon, every term footnoted. Deeper layers can go fully technical.

## Voice
Plain and direct, first person plural ("we"). No marketing words, no exclamation marks. US spelling.

## Shape
Budgets [60, 300]. Prefer `decision` for proposals. Tables over lists for comparisons. `blocks: plain`.

## Avoid
Em dashes. Analogies to cooking. Opening a section with a question.
```

## The interview

Offer it in one line the first time the skill runs and neither file exists: "Want to take a minute to set how your docs should read? Otherwise I'll use the defaults." Run it when asked ("interview me", "set up my doc preferences", "redo my preferences"). Never hold up a document for it: if the person wants the document first, write it with the defaults and offer the interview after.

Ask at most six questions, in one or two rounds. Use a multiple-choice question tool if there is one, with a recommended default listed first and room for their own answer. Otherwise ask in one message the person can answer in a line each. Skip anything the conversation or an existing file already answers. Cover:

1. **Readers.** Who usually reads these: themselves, their team, people outside the team, the public, a mix?
2. **Complexity.** How much do readers know already? Should first layers suit a newcomer, with deeper layers going technical, or is every layer for practitioners?
3. **Voice.** Plain and direct, warm and conversational, or formal? First person ("I", "we") or none? Any spelling convention?
4. **Length.** First layers tight (about 60 words), the default (80), or roomier (100 or more)? How deep should the deeper layers go?
5. **Shape.** Prose or lists and tables where they fit? Diagrams and live figures: often, when they earn it, or rarely? Quoted blocks, or `blocks: plain` for files edited by hand?
6. **Avoid.** Words, habits, or styles they dislike seeing.

If they share a document they like, read it and take the answers from it, then ask only what's still open. Write the file, show it in a few lines, and say they can edit it by hand or ask for a change at any time. Ask whether it is personal or the project's house style only when they're in a repository and the answers sound like a team's.

## Keeping them current

Change the file when the person asks ("remember that", "from now on", "always", "never"). Also change it when a correction would plainly apply beyond this document. That covers anything about voice, reader, or habits ("too formal", "stop footnoting obvious terms", "our readers aren't engineers"), or the same correction made twice. Fix the current document first. Then save it if they asked, or say in one line what you'd save and ask before saving. Corrections that only fit this document ("this section is too long", "add the 429 case") are edits, not preferences, and aren't saved.

When saving, edit the line that covers the point instead of appending a contradiction, update the date, and keep the file short. Tell the person what changed in one line. If they say a saved preference was wrong, remove it.
