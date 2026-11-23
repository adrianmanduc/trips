# Agent rule guidance

These files are the detailed, reviewable source for the small entry points in
`.cursor/rules/`.

Read only the rule relevant to the current task:

- `project-architecture.md`: structure, feature folders and boundaries.
- `typescript-react.md`: TypeScript and React source changes.
- `styling.md`: TSX and CSS styling.
- `testing.md`: tests and validation strategy.
- `workflow.md`: bounded implementation workflow.

`AGENTS.md` remains the portable baseline. The `.cursor/rules/*.mdc` files are
Cursor discovery bridges, not a second source of truth.

## Design skills

`.claude/skills/` holds vendored design skills for Claude Code. They are
unmodified upstream copies; update one by replacing its folder, not by editing
it. Project rules (`AGENTS.md`, `styling.md`) win where a skill disagrees.

| Skill | Upstream | Commit |
| --- | --- | --- |
| `frontend-design` | `anthropics/skills` (`skills/frontend-design`) | `e4bb5d9` |
| `impeccable` | `pbakaus/impeccable` (`.claude/skills/impeccable`), v4.10.0 | `b49177d` |
| `shadcn` | `shadcn-ui/ui` (`skills/shadcn`) | `055aa6b` |

Only the skills are installed. Impeccable's optional Claude Code hooks and
sub-agents are not. Its launcher (`scripts/impeccable`) downloads a
checksum-verified engine binary on first run.

ESLint, lint-staged and end-of-line conversion skip `.claude/skills/`.
