---
name: ticket-questions
description: Before a ticket is planned, find the product decisions it needs and write them up as one issue comment for the owner, with screenshots for UI work. Run by the agent runner with the issue number.
disable-model-invocation: true
---

# Ticket questions

The argument is the issue number, `<N>`. You run under the agent runner's contract: you write the comment, the runner posts it. This step only reads: create no files except screenshots and server logs. Don't write the ticket's plan, even as a draft; a later step does that.

1. **Read the ticket.**
   - The issue and its comments: `gh issue view <N> --comments`.
   - Its parent, for the wider goal: `gh api repos/{owner}/{repo}/issues/<N>/parent --jq '.number,.title,.body'`. Skim the parent's other open sub-issues only if this one refers to them.
   - The code it touches: find it with `grep -n` and read line ranges.
2. **List the decisions.** A decision is a choice the owner would want to make: what the user sees or does, wording, scope, behaviour in edge cases, trade-offs between options. Don't ask what the code, the issue or the owner's comments already settle, or what is a plain implementation detail. Pick a recommended default for each, with a one-line reason.
3. **Screenshots, for UI work.** Show the owner the current state of what the ticket changes.
   - Start this worktree's app and seed it as the `e2e-test` skill's steps 1, 3 and 4 say (start the stack, seed, log in). Use seeded data only.
   - `mkdir -p .agent-screenshots`, then `bunx playwright-cli screenshot --filename=.agent-screenshots/<name>.png`, or pass an element ref to capture just that element. Check that each file exists.
   - Take at most five, each showing one thing a decision is about.
   - Leave the servers and the browser running; the runner stops them after the step.
4. **Return the result.**
   - Nothing to decide: `done`, with `summary` saying why in one line. No comment.
   - Otherwise `needs_human`, with `screenshots` and this `comment`:
     ```md
     <One or two lines: what the ticket asks, and what you found in the code that matters.>

     ### Decisions
     1. **<Short title>.** <The question.>
        - **A:** <option>
        - **B:** <option>

        Recommended: **A**, because <reason>.

        ![<caption>](screenshot:<file name>)

     ### Open questions
     - <Anything that isn't a choice between options, such as missing facts.>

     Reply with your choices, e.g. "1A, 2B", and anything to add.
     ```
     Leave out "Open questions" when there are none. Keep the whole comment readable in a minute.
