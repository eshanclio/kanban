# Kanban Board — Design Spec

**Date:** 2026-06-18
**Status:** Approved (design phase)

## Overview

A single-page Trello-like kanban board built with Vue 3, TypeScript, Tailwind CSS, and
shadcn-vue. A collapsible sidebar sits on the left; the right side holds a top navigation
bar and a horizontally scrollable kanban board of lists, each containing vertically
scrollable issue cards. Full CRUD on lists and issues, in-memory only (no persistence, no
drag-and-drop). The page is responsive.

## Goals

- Clean, idiomatic Vue 3 + shadcn-vue implementation of a kanban layout.
- CRUD for lists and issues via buttons/menus/dialogs (no drag-and-drop).
- Correct scrolling behavior: horizontal across lists, vertical within a list.
- Responsive across desktop and small screens.

## Non-Goals (YAGNI)

- Drag-and-drop reordering or moving.
- Persistence (localStorage / backend) — state is in-memory and resets on reload.
- Multiple functional boards — the sidebar lists boards for visual scaffolding, but only
  one board is active.
- Authentication, real-time sync, or any server.

## Tech Stack

- **Build:** Vite + Vue 3 (`<script setup>`) + TypeScript
- **Styling:** Tailwind CSS
- **Components:** shadcn-vue (Sidebar, ScrollArea, Card, Dialog, AlertDialog, Button, Input,
  Textarea, Badge, DropdownMenu, Select)
- **Routing:** Vue Router — a single `Boards` route is the only active view
- **State:** component-local state in the `BoardsView`, exposed to children via
  `provide`/`inject`. No Pinia, no global store.
- **Testing:** Vitest + Vue Testing Library

## Layout

```
┌────────────┬──────────────────────────────────────────────┐
│            │  Top nav: [☰] Board title          (h-14)     │
│  Sidebar   ├──────────────────────────────────────────────┤
│ (shadcn)   │  Kanban board  (flex-1, overflow hidden)      │
│            │  ┌─────────┐ ┌─────────┐ ┌─────────┐  ← horiz │
│ • Logo/hdr │  │ List    │ │ List    │ │ List    │  scroll  │
│ • Boards   │  │ ┌─────┐ │ │ ┌─────┐ │ │         │ (ScrollArea)
│   - Board1 │  │ │card │ │ │ │card │ │ │  + Add  │          │
│   - Board2 │  │ └─────┘ │ │ └─────┘ │ │  list   │          │
│ • Home     │  │ │card │ │ │  ↕ vert │ │         │          │
│ • Settings │  │ + Add   │ │  scroll │ │         │          │
│            │  └─────────┘ └─────────┘ └─────────┘          │
└────────────┴──────────────────────────────────────────────┘
```

- **Root** uses shadcn-vue `SidebarProvider` + `Sidebar` (collapsible) on the left and
  `SidebarInset` for the right content area.
- **Right area** is a flex column: top nav (fixed height, `h-14`) + board region (`flex-1`,
  `overflow-hidden`).
- **Board** is a horizontal `ScrollArea`; lists laid out with `flex gap-4`. Each list has a
  capped height (relative to viewport); its issues live in a vertical `ScrollArea` so the
  list header and "+ Add issue" footer stay pinned while cards scroll.
- **CRUD affordances** (top nav is intentionally minimal — title + sidebar toggle only):
  - "+ Add list" is a ghost column at the end of the board.
  - Each list header has a dropdown menu (rename / delete).
  - "+ Add issue" sits at the list footer.
  - Clicking a card opens an edit dialog.
- **Responsive:** sidebar auto-collapses to icon/off-canvas on small screens (shadcn Sidebar
  behavior); the board scrolls horizontally at all sizes.

## Data Model

```ts
type Priority = 'low' | 'medium' | 'high'

interface Label {
  id: string
  name: string
  color: string
}

interface Issue {
  id: string
  title: string
  description: string
  labels: Label[]
  priority: Priority
}

interface List {
  id: string
  title: string
  issues: Issue[]
}

// BoardsView holds: lists: List[]  (+ a fixed label palette for the label selector)
```

IDs are generated with `crypto.randomUUID()`. The board is seeded with a few example lists
and issues on load.

## Components

- `App.vue` → `<RouterView>`
- `BoardsView.vue` — owns `reactive` board state and CRUD methods (`addList`, `renameList`,
  `deleteList`, `addIssue`, `updateIssue`, `deleteIssue`); provides them via `provide`.
  Renders the sidebar shell + nav + board.
- `AppSidebar.vue` — shadcn Sidebar: header/logo, boards list (visual), nav items
  (Home, Settings).
- `BoardNav.vue` — `SidebarTrigger` + board title.
- `KanbanBoard.vue` — horizontal `ScrollArea`, maps lists, plus the "+ Add list" ghost column.
- `KanbanList.vue` — header (title + dropdown menu: rename / delete), vertical `ScrollArea`
  of cards, "+ Add issue" footer.
- `IssueCard.vue` — title, truncated description, label badges, priority badge; click → edit
  dialog.
- `IssueDialog.vue` — shadcn `Dialog` + form for add/edit (title, description, labels
  multi-select, priority).

## Edge Cases & UX

- **Empty board:** show only the "+ Add list" ghost column with a hint.
- **Empty list:** vertical scroll area shows a muted "No issues yet" placeholder.
- **Form validation:** title required (trimmed, non-empty); description/labels optional;
  priority defaults to `medium`.
- **Delete list:** confirm via `AlertDialog` (lists may contain issues). Delete issue:
  confirm in dialog.
- **Long text:** truncate titles/descriptions with ellipsis on cards; full text in the dialog.
- **Scroll:** horizontal scroll engages only when lists overflow; list height capped to
  viewport so inner vertical scroll engages on overflow.

## Testing

- **Vitest + Vue Testing Library** for unit/component tests:
  - CRUD methods on `BoardsView`: add/rename/delete list; add/update/delete issue.
  - Form validation: empty title rejected.
  - `IssueCard` renders all four fields (title, description, labels, priority).
- Keep tests focused on state logic and form validation rather than layout snapshots.
- Responsive behavior (sidebar collapse, both scroll axes) verified manually.
