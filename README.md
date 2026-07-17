# Dupl — Claude Code Plugin

Detect duplicate projects across your engineering org before a single line of code is written.

When a developer starts a new Claude Code session and describes a project, Dupl checks it against your org's registry using semantic similarity. If a similar project already exists, the developer is told immediately — who owns it and what it is — before they proceed.

## Install

```bash
claude plugin install https://github.com/your-org/dupl-plugin
```

## Setup

Set two environment variables (add to `~/.bashrc`, `~/.zshrc`, or your system environment):

```bash
export DEDUP_API_URL=https://your-api.railway.app
export DEDUP_API_KEY=your-org-api-key
```

Get your API key from the Dupl admin dashboard. Contact hello@dupl.io to get started.

## Optional

Override the username reported to the dashboard (useful for SSO orgs where the OS username differs):

```bash
export DEDUP_USER_ID=firstname.lastname
```

## How it works

- On the first prompt of every new session, the hook sends the message to your Dupl API
- The API extracts the project intent and checks it against your org's active and completed projects using vector similarity
- If a match is found above your configured threshold, the session is blocked with the owner's name and project description
- Each session is only checked once — subsequent prompts in the same session pass through instantly

## Admin dashboard

Manage your org's project registry, update statuses, add notes, and configure detection sensitivity at your Dupl dashboard URL.
