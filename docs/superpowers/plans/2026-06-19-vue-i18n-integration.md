# vue-i18n Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate `vue-i18n@11` (Composition API) with fully lazy-loaded locale files (`en`, `de`) and translate all UI chrome, keeping every existing test and feature working.

**Architecture:** A single `src/i18n` module owns the i18n instance plus locale detection/loading helpers. No locale is statically bundled — each is fetched via dynamic `import()` at runtime (`en` included), and `main.ts` awaits the first load before mounting. Messages are compiled at runtime via vue-i18n's esm-bundler build (feature flags set in `vite.config.ts`). Components consume translations via `$t`/`useI18n`.

**Tech Stack:** Vue 3.5, Vite 8, TypeScript, vue-i18n 11.4.6, Vitest 4 + @testing-library/vue 8.

## Global Constraints

- vue-i18n version: `^11.4.6`. Do **not** add `@intlify/unplugin-vue-i18n`.
- Composition API only: `createI18n({ legacy: false })`; `useI18n()` in script, `$t` in templates.
- Supported locales: exactly `en` (default + `fallbackLocale`) and `de`.
- Every locale (including `en`) loads via dynamic `import()` — nothing statically bundled into the app entry.
- Translate UI chrome only. Do **not** translate seed/domain data: board names, list titles, label names, issue title/description in `src/data/seed.ts`.
- Project is **not a git repository**. Wherever a step says "Checkpoint", just stop and let the reviewer gate the task — do not run `git`.
- After each task run the full suite with `npm test`; it must stay green.

---

### Task 1: i18n foundation (module, locales, Vite config, test setup)

**Files:**
- Modify: `package.json` (add dependency)
- Create: `src/i18n/locales/en.json`
- Create: `src/i18n/locales/de.json`
- Create: `src/i18n/index.ts`
- Create: `src/test/setup.ts`
- Modify: `vite.config.ts`
- Modify: `src/main.ts`
- Test: `src/i18n/i18n.spec.ts`

**Interfaces:**
- Produces (from `@/i18n`):
  - `i18n` — the vue-i18n instance (`legacy: false`).
  - `SUPPORTED_LOCALES: readonly ['en','de']`, `type Locale = 'en' | 'de'`, `DEFAULT_LOCALE: Locale`.
  - `detectLocale(): Locale`
  - `loadLocaleMessages(locale: Locale): Promise<void>` — idempotent.
  - `setLocale(locale: Locale): Promise<void>`
  - `setupI18n(): Promise<typeof i18n>`
- Produces translation keys (used by Tasks 2–7): `app.title`, `nav.{home,settings,boards}`, `board.{title,addList,listTitlePlaceholder}`, `list.{rename,delete,addIssue,empty,deleteTitle,deleteWarning}`, `issue.{addTitle,editTitle,title,titlePlaceholder,description,priority,labels}`, `priority.{low,medium,high}`, `common.{save,delete,add,cancel}`.

- [ ] **Step 1: Install vue-i18n**

Run:
```bash
npm install vue-i18n@^11.4.6
```
Expected: `package.json` `dependencies` now lists `"vue-i18n": "^11.4.6"`; install succeeds.

- [ ] **Step 2: Create `src/i18n/locales/en.json`**

```json
{
  "app": { "title": "Kanban" },
  "nav": { "home": "Home", "settings": "Settings", "boards": "Boards" },
  "board": {
    "title": "Product Board",
    "addList": "Add list",
    "listTitlePlaceholder": "List title"
  },
  "list": {
    "rename": "Rename",
    "delete": "Delete list",
    "addIssue": "Add issue",
    "empty": "No issues yet",
    "deleteTitle": "Delete \"{title}\"?",
    "deleteWarning": "This removes the list and its {count} issue. This cannot be undone. | This removes the list and its {count} issues. This cannot be undone."
  },
  "issue": {
    "addTitle": "Add issue",
    "editTitle": "Edit issue",
    "title": "Title",
    "titlePlaceholder": "Issue title",
    "description": "Description",
    "priority": "Priority",
    "labels": "Labels"
  },
  "priority": { "low": "Low", "medium": "Medium", "high": "High" },
  "common": { "save": "Save", "delete": "Delete", "add": "Add", "cancel": "Cancel" }
}
```

- [ ] **Step 3: Create `src/i18n/locales/de.json`**

```json
{
  "app": { "title": "Kanban" },
  "nav": { "home": "Startseite", "settings": "Einstellungen", "boards": "Boards" },
  "board": {
    "title": "Produkt-Board",
    "addList": "Liste hinzufügen",
    "listTitlePlaceholder": "Listentitel"
  },
  "list": {
    "rename": "Umbenennen",
    "delete": "Liste löschen",
    "addIssue": "Aufgabe hinzufügen",
    "empty": "Noch keine Aufgaben",
    "deleteTitle": "„{title}“ löschen?",
    "deleteWarning": "Dadurch werden die Liste und ihre {count} Aufgabe entfernt. Dies kann nicht rückgängig gemacht werden. | Dadurch werden die Liste und ihre {count} Aufgaben entfernt. Dies kann nicht rückgängig gemacht werden."
  },
  "issue": {
    "addTitle": "Aufgabe hinzufügen",
    "editTitle": "Aufgabe bearbeiten",
    "title": "Titel",
    "titlePlaceholder": "Aufgabentitel",
    "description": "Beschreibung",
    "priority": "Priorität",
    "labels": "Labels"
  },
  "priority": { "low": "Niedrig", "medium": "Mittel", "high": "Hoch" },
  "common": { "save": "Speichern", "delete": "Löschen", "add": "Hinzufügen", "cancel": "Abbrechen" }
}
```

- [ ] **Step 4: Create `src/i18n/index.ts`**

```ts
import { nextTick } from 'vue'
import { createI18n } from 'vue-i18n'

export const SUPPORTED_LOCALES = ['en', 'de'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'

const STORAGE_KEY = 'locale'

export const i18n = createI18n({
  legacy: false,
  locale: DEFAULT_LOCALE,
  fallbackLocale: DEFAULT_LOCALE,
  messages: {},
})

function isSupported(value: string | null | undefined): value is Locale {
  return !!value && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

export function detectLocale(): Locale {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (isSupported(stored)) return stored
  const base = (navigator.language ?? '').toLowerCase().split('-')[0]
  if (isSupported(base)) return base
  return DEFAULT_LOCALE
}

const loaded = new Set<Locale>()

export async function loadLocaleMessages(locale: Locale): Promise<void> {
  if (loaded.has(locale)) return
  const messages = await import(`./locales/${locale}.json`)
  i18n.global.setLocaleMessage(locale, messages.default)
  loaded.add(locale)
  await nextTick()
}

export async function setLocale(locale: Locale): Promise<void> {
  await loadLocaleMessages(DEFAULT_LOCALE)
  if (locale !== DEFAULT_LOCALE) await loadLocaleMessages(locale)
  i18n.global.locale.value = locale
  localStorage.setItem(STORAGE_KEY, locale)
  document.documentElement.lang = locale
}

export async function setupI18n(): Promise<typeof i18n> {
  await setLocale(detectLocale())
  return i18n
}
```

- [ ] **Step 5: Create `src/test/setup.ts`** (installs i18n + preloads `en` for all component renders)

`@testing-library/vue` renders through `@vue/test-utils`' `mount`, so the global
plugin list lives on `@vue/test-utils`' `config` (NOT `@testing-library/vue`,
which does not export `config`). We load `en` via the real lazy loader (top-level
`await` — Vitest fully supports it in setup files) so there is no separately-typed
static JSON import to maintain. Vitest isolates modules per test file, so this
runs once per file (no duplicate plugin accumulation).

```ts
import { config } from '@vue/test-utils'
import { i18n, setLocale } from '@/i18n'

// Make English available + active before any component renders.
await setLocale('en')

// config.global.plugins is a required array; push so we don't clobber it.
config.global.plugins.push(i18n)
```

- [ ] **Step 6: Update `vite.config.ts`** — add feature-flag defines and `setupFiles`

```ts
/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  define: {
    __VUE_I18N_FULL_INSTALL__: true,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
```

- [ ] **Step 7: Update `src/main.ts`** to async bootstrap

Use an async bootstrap function (not top-level `await`) so the entry has no
dependency on the build target's top-level-await support.

```ts
import { createApp } from 'vue'
import './assets/index.css'
import App from './App.vue'
import { router } from './router'
import { setupI18n } from './i18n'

async function bootstrap() {
  const i18n = await setupI18n()
  createApp(App).use(i18n).use(router).mount('#app')
}

bootstrap()
```

- [ ] **Step 8: Write `src/i18n/i18n.spec.ts`** (failing first — module behaviors)

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import en from './locales/en.json'
import de from './locales/de.json'
import { detectLocale, loadLocaleMessages, setLocale, i18n, SUPPORTED_LOCALES } from './index'

function keyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k
    return typeof v === 'object' && v !== null
      ? keyPaths(v as Record<string, unknown>, path)
      : [path]
  })
}

describe('i18n', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('exposes exactly en and de', () => {
    expect([...SUPPORTED_LOCALES]).toEqual(['en', 'de'])
  })

  it('en and de have identical key sets', () => {
    const enKeys = keyPaths(en as Record<string, unknown>).sort()
    const deKeys = keyPaths(de as Record<string, unknown>).sort()
    expect(deKeys).toEqual(enKeys)
  })

  it('detectLocale prefers a valid persisted locale', () => {
    localStorage.setItem('locale', 'de')
    expect(detectLocale()).toBe('de')
  })

  it('detectLocale maps a regional browser locale to its base', () => {
    // jsdom navigator.language is read-only-ish; redefine for the test
    Object.defineProperty(navigator, 'language', { value: 'de-AT', configurable: true })
    expect(detectLocale()).toBe('de')
  })

  it('detectLocale falls back to en for unsupported languages', () => {
    Object.defineProperty(navigator, 'language', { value: 'fr-FR', configurable: true })
    expect(detectLocale()).toBe('en')
  })

  it('loadLocaleMessages registers messages and is idempotent', async () => {
    await loadLocaleMessages('de')
    expect(i18n.global.getLocaleMessage('de')).toMatchObject({ priority: { high: 'Hoch' } })
    await loadLocaleMessages('de') // no throw, no duplicate work
    expect(i18n.global.getLocaleMessage('de')).toMatchObject({ priority: { high: 'Hoch' } })
  })

  it('resolves German strings (incl. interpolation + plural) after setLocale("de")', async () => {
    await setLocale('de')
    expect(i18n.global.t('priority.high')).toBe('Hoch')
    expect(i18n.global.t('list.deleteTitle', { title: 'QA' })).toBe('„QA“ löschen?')
    // plural: t(key, named, plural) — singular vs plural branch
    expect(i18n.global.t('list.deleteWarning', { count: 1 }, 1)).toContain('1 Aufgabe entfernt')
    expect(i18n.global.t('list.deleteWarning', { count: 3 }, 3)).toContain('3 Aufgaben entfernt')
    await setLocale('en') // reset so locale state does not leak within this file
  })
})
```

- [ ] **Step 9: Run the i18n spec to verify it passes**

Run:
```bash
npx vitest run src/i18n/i18n.spec.ts
```
Expected: PASS (6 tests). If `import('./locales/${locale}.json')` fails to resolve, confirm the file names match the locale ids exactly.

- [ ] **Step 10: Run the full suite + typecheck**

Run:
```bash
npm test && npx vue-tsc -b
```
Expected: all existing specs still PASS (components still use hardcoded strings, now also have i18n installed globally — no behavior change); typecheck clean.

- [ ] **Step 11: Checkpoint** (no git — stop for review).

---

### Task 2: Translate `BoardsView` + board title

**Files:**
- Modify: `src/views/BoardsView.vue`
- Test: `src/views/BoardsView.spec.ts` (existing — must stay green)

**Interfaces:**
- Consumes: `useI18n` from `vue-i18n`; key `board.title`.

- [ ] **Step 1: Establish green baseline**

Run:
```bash
npx vitest run src/views/BoardsView.spec.ts
```
Expected: PASS.

- [ ] **Step 2: Replace the hardcoded board title in `src/views/BoardsView.vue`**

In `<script setup>`:

1. Change the existing `import { provide } from 'vue'` to `import { computed, provide } from 'vue'` (do not add a second `from 'vue'` line).
2. Add `import { useI18n } from 'vue-i18n'`.
3. Replace `const boardTitle = 'Product Board'` with:

```ts
const { t } = useI18n()
const boardTitle = computed(() => t('board.title'))
```

The template already binds `:title="boardTitle"`. `boardTitle` is a ref returned
from setup, so it is auto-unwrapped in the template and passes the string value to
`BoardNav`'s `title: string` prop. No template change needed.

- [ ] **Step 3: Verify the spec still passes**

Run:
```bash
npx vitest run src/views/BoardsView.spec.ts
```
Expected: PASS. If `BoardsView.spec.ts` asserts the literal text "Product Board", it still matches (en is preloaded in `src/test/setup.ts`).

- [ ] **Step 4: Full suite**

Run: `npm test`
Expected: all PASS.

- [ ] **Step 5: Checkpoint** (no git — stop for review).

---

### Task 3: Translate `AppSidebar`

**Files:**
- Modify: `src/components/AppSidebar.vue`

**Interfaces:**
- Consumes: keys `app.title`, `nav.boards`, `nav.home`, `nav.settings`.

- [ ] **Step 1: Edit `src/components/AppSidebar.vue`**

In `<script setup>`, change `navItems` to use translation-key references and add `useI18n`:
```ts
import { Home, KanbanSquare, Settings } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
// ...existing sidebar imports stay...

const { t } = useI18n()

const boards = [
  { name: 'Product Board', active: true },
  { name: 'Marketing', active: false },
]
const navItems = [
  { key: 'nav.home', icon: Home },
  { key: 'nav.settings', icon: Settings },
]
```
(Board names stay as data per the global constraint.)

In the template, replace the three chrome strings:
- `<span class="font-semibold">Kanban</span>` → `<span class="font-semibold">{{ t('app.title') }}</span>`
- `<SidebarGroupLabel>Boards</SidebarGroupLabel>` → `<SidebarGroupLabel>{{ t('nav.boards') }}</SidebarGroupLabel>`
- In the nav loop, change the key/label binding:
```html
<SidebarMenuItem v-for="item in navItems" :key="item.key">
  <SidebarMenuButton>
    <component :is="item.icon" class="h-4 w-4" />
    <span>{{ t(item.key) }}</span>
  </SidebarMenuButton>
</SidebarMenuItem>
```
Leave the boards `v-for` rendering `board.name` as-is.

- [ ] **Step 2: Full suite**

Run: `npm test`
Expected: all PASS (no AppSidebar spec asserts these strings; rendering English is unchanged).

- [ ] **Step 3: Checkpoint** (no git — stop for review).

---

### Task 4: Translate `IssueDialog`

**Files:**
- Modify: `src/components/IssueDialog.vue`
- Test: `src/components/IssueDialog.spec.ts` (existing — must stay green)

**Interfaces:**
- Consumes: keys `issue.editTitle`, `issue.addTitle`, `issue.title`, `issue.titlePlaceholder`, `issue.description`, `issue.priority`, `issue.labels`, `priority.{low,medium,high}`, `common.save`, `common.delete`.

- [ ] **Step 1: Establish green baseline**

Run:
```bash
npx vitest run src/components/IssueDialog.spec.ts
```
Expected: PASS.

- [ ] **Step 2: Add `useI18n` in `<script setup>`**

Add after the existing imports:
```ts
import { useI18n } from 'vue-i18n'
// ...
const { t } = useI18n()
```

- [ ] **Step 3: Replace template strings in `src/components/IssueDialog.vue`**

- Title: `{{ isEdit ? 'Edit issue' : 'Add issue' }}` → `{{ isEdit ? t('issue.editTitle') : t('issue.addTitle') }}`
- `<Label for="issue-title">Title</Label>` → `{{ t('issue.title') }}`
- `<Input id="issue-title" ... placeholder="Issue title" />` → `:placeholder="t('issue.titlePlaceholder')"`
- `<Label for="issue-description">Description</Label>` → `{{ t('issue.description') }}`
- `<Label for="issue-priority">Priority</Label>` → `{{ t('issue.priority') }}`
- Priority items:
  - `<SelectItem value="low">Low</SelectItem>` → `{{ t('priority.low') }}`
  - `<SelectItem value="medium">Medium</SelectItem>` → `{{ t('priority.medium') }}`
  - `<SelectItem value="high">High</SelectItem>` → `{{ t('priority.high') }}`
- `<Label>Labels</Label>` → `{{ t('issue.labels') }}`
- `<Button v-if="isEdit" variant="destructive" @click="emit('delete')">Delete</Button>` → `{{ t('common.delete') }}`
- `<Button :disabled="!canSave" @click="onSave">Save</Button>` → `{{ t('common.save') }}`

- [ ] **Step 4: Verify the spec still passes**

Run:
```bash
npx vitest run src/components/IssueDialog.spec.ts
```
Expected: PASS. The spec matches `/save/i`, `/delete/i`, `/title/i` — all satisfied by "Save", "Delete", "Title".

- [ ] **Step 5: Full suite**

Run: `npm test`
Expected: all PASS.

- [ ] **Step 6: Checkpoint** (no git — stop for review).

---

### Task 5: Translate `KanbanBoard`

**Files:**
- Modify: `src/components/KanbanBoard.vue`
- Test: `src/components/KanbanBoard.spec.ts` (existing — must stay green)

**Interfaces:**
- Consumes: keys `board.listTitlePlaceholder`, `common.add`, `common.cancel`, `board.addList`.

- [ ] **Step 1: Establish green baseline**

Run:
```bash
npx vitest run src/components/KanbanBoard.spec.ts
```
Expected: PASS.

- [ ] **Step 2: Add `useI18n` in `<script setup>`**

```ts
import { useI18n } from 'vue-i18n'
// ...
const { t } = useI18n()
```

- [ ] **Step 3: Replace template strings in `src/components/KanbanBoard.vue`**

- `<Input ... placeholder="List title" ... />` → `:placeholder="t('board.listTitlePlaceholder')"`
- `<Button size="sm" @click="commitAdd">Add</Button>` → `{{ t('common.add') }}`
- `<Button size="sm" variant="ghost" @click="cancelAdd">Cancel</Button>` → `{{ t('common.cancel') }}`
- `<Button v-else ... @click="startAdding"><Plus ... /> Add list</Button>` → keep the icon, change text to `{{ t('board.addList') }}`:
```html
<Button v-else variant="ghost" class="w-full justify-start" @click="startAdding">
  <Plus class="mr-2 h-4 w-4" /> {{ t('board.addList') }}
</Button>
```

- [ ] **Step 4: Verify the spec still passes**

Run:
```bash
npx vitest run src/components/KanbanBoard.spec.ts
```
Expected: PASS. No assertion edits needed — the spec matches `/add list/i` →
"Add list" (`board.addList`), `/list title/i` → "List title"
(`board.listTitlePlaceholder`), and the anchored `/^add$/i` → "Add"
(`common.add`); the anchor means it will not collide with "Add list" or
"Add issue".

- [ ] **Step 5: Full suite**

Run: `npm test`
Expected: all PASS.

- [ ] **Step 6: Checkpoint** (no git — stop for review).

---

### Task 6: Translate `KanbanList` (incl. interpolation + pluralization)

**Files:**
- Modify: `src/components/KanbanList.vue`
- Test: `src/components/KanbanList.spec.ts` (existing — must stay green)

**Interfaces:**
- Consumes: keys `list.empty`, `list.rename`, `list.delete`, `list.addIssue`, `list.deleteTitle` (param `title`), `list.deleteWarning` (plural, param `count`), `common.cancel`, `common.delete`.
- Note: `t(key, named, plural)` — for pluralization use `t('list.deleteWarning', { count: n }, n)`.

- [ ] **Step 1: Establish green baseline**

Run:
```bash
npx vitest run src/components/KanbanList.spec.ts
```
Expected: PASS.

- [ ] **Step 2: Add `useI18n` in `<script setup>`**

```ts
import { useI18n } from 'vue-i18n'
// ...
const { t } = useI18n()
```

- [ ] **Step 3: Replace template strings in `src/components/KanbanList.vue`**

- Empty state: `No issues yet` → `{{ t('list.empty') }}`
- Dropdown: `<DropdownMenuItem @click="startRename">Rename</DropdownMenuItem>` → `{{ t('list.rename') }}`
- `<DropdownMenuItem class="text-destructive" @click="confirmDeleteOpen = true">Delete list</DropdownMenuItem>` → `{{ t('list.delete') }}`
- Footer add button text `Add issue` → `{{ t('list.addIssue') }}` (keep the `<Plus />` icon):
```html
<Button variant="ghost" class="w-full justify-start" @click="openAdd">
  <Plus class="mr-2 h-4 w-4" /> {{ t('list.addIssue') }}
</Button>
```
- Delete dialog title:
```html
<AlertDialogTitle>{{ t('list.deleteTitle', { title: list.title }) }}</AlertDialogTitle>
```
- Delete dialog warning (pluralized on issue count):
```html
<AlertDialogDescription>
  {{ t('list.deleteWarning', { count: list.issues.length }, list.issues.length) }}
</AlertDialogDescription>
```
- `<AlertDialogCancel>Cancel</AlertDialogCancel>` → `{{ t('common.cancel') }}`
- `<AlertDialogAction @click="board.deleteList(list.id)">Delete</AlertDialogAction>` → `{{ t('common.delete') }}`

- [ ] **Step 4: Verify the spec still passes**

Run:
```bash
npx vitest run src/components/KanbanList.spec.ts
```
Expected: PASS. No assertion edits needed — `KanbanList.spec.ts` only asserts the
empty state via `/no issues yet/i` (→ "No issues yet", `list.empty`) and list/card
titles, which are data. It never asserts the delete dialog title or warning text,
so the new interpolated/pluralized strings are not under test here (the plural
mechanism is covered in `i18n.spec.ts`).

- [ ] **Step 5: Full suite**

Run: `npm test`
Expected: all PASS.

- [ ] **Step 6: Checkpoint** (no git — stop for review).

---

### Task 7: Translate `IssueCard` priority badge

**Files:**
- Modify: `src/components/IssueCard.vue`
- Test: `src/components/IssueCard.spec.ts` (existing — must stay green; asserts `/high/i`)

**Interfaces:**
- Consumes: keys `priority.low`, `priority.medium`, `priority.high`.

- [ ] **Step 1: Establish green baseline**

Run:
```bash
npx vitest run src/components/IssueCard.spec.ts
```
Expected: PASS.

- [ ] **Step 2: Add `useI18n` in `<script setup>`**

```ts
import { useI18n } from 'vue-i18n'
// ...
const { t } = useI18n()
```

- [ ] **Step 3: Replace the priority badge text in `src/components/IssueCard.vue`**

Replace:
```html
<Badge :variant="priorityVariant[issue.priority]" class="ml-auto capitalize">
  {{ issue.priority }}
</Badge>
```
with (drop `capitalize` — translated values are already cased):
```html
<Badge :variant="priorityVariant[issue.priority]" class="ml-auto">
  {{ t('priority.' + issue.priority) }}
</Badge>
```

- [ ] **Step 4: Verify the spec still passes**

Run:
```bash
npx vitest run src/components/IssueCard.spec.ts
```
Expected: PASS — `getByText(/high/i)` matches "High".

- [ ] **Step 5: Full suite + typecheck + build**

Run:
```bash
npm test && npx vue-tsc -b && npm run build
```
Expected: all specs PASS; typecheck clean; build succeeds and emits separate `en`/`de` locale chunks (visible in the Vite output / `dist/assets`).

- [ ] **Step 6: Checkpoint** (no git — stop for review).

---

## Self-Review Notes

- **Spec coverage:** library/version + no-unplugin (Task 1 steps 1, 6); Composition API `legacy:false` (Task 1 step 4); locales en+de (Task 1 steps 2–3); fully-lazy incl. en (Task 1 step 4 `loadLocaleMessages`/`setLocale`); detect + localStorage (Task 1 step 4 `detectLocale`/`setLocale`); async bootstrap (Task 1 step 7); feature flags (Task 1 step 6); keys (Task 1 steps 2–3); pluralization (Task 6 step 3); interpolation (Task 6 step 3); priority enum (Tasks 4 & 7); test setup keeping specs green (Task 1 step 5); key-parity/detect/load tests (Task 1 step 8); domain data untranslated (constraints + Task 3 note). All covered.
- **Type consistency:** `i18n`, `Locale`, `SUPPORTED_LOCALES`, `DEFAULT_LOCALE`, `detectLocale`, `loadLocaleMessages`, `setLocale`, `setupI18n` are defined in Task 1 and consumed verbatim in `main.ts` and `src/test/setup.ts`. `t()` call shapes match vue-i18n Composition API: `t(key)`, `t(key, named)`, `t(key, named, plural)`.
- **No git:** all "Commit" steps intentionally replaced with "Checkpoint" per the not-a-repo constraint.
