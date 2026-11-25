# ue-agents

General-purpose subagents for Claude Code. Claude picks them by description, or you can ask
for one by name (`ue-agents:code-reviewer`).

| Agent | Use it for |
|---|---|
| `ue-agents:architect` | Planning features and systems, technical specifications, task breakdowns. |
| `ue-agents:code-reviewer` | Reviewing recent changes for quality, security and maintainability. |
| `ue-agents:debugger` | Root-cause analysis of errors, test failures and unexpected behaviour. |
| `ue-agents:research` | Researching SDKs and libraries: docs, changelogs, issues, migration guides. |
| `ue-agents:context-manager` | Keeping decisions and state coherent across long, multi-agent work. |
| `ue-agents:terraform-specialist` | Terraform modules, state, providers and drift. |
| `ue-agents:test-automator` | Building unit, integration and end-to-end test suites and CI test pipelines. |

`architect` and `research` run on Opus; the rest inherit the session's model.
