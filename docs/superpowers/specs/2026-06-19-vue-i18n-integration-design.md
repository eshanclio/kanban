# vue-i18n Integration — Design

Date: 2026-06-19
Status: Approved direction; pending spec review

## Goal

Integrate `vue-i18n@11` into the Kanban app using the modern Composition API,
translate all UI chrome, and **lazy-load every locale file (including the
default `en`)** rather than bundling translations eagerly. All existing tests
and features must continue to work.

## Decisions

- **Library:** `vue-i18n@^11.4.6`, used directly. **No** `@intlify/unplugin-vue-i18n`.
  Because we are not precompiling messages, locale JSON is compiled at runtime,
  so we rely on vue-i18n's esm-bundler build (which ships the message compiler)
  and set its feature-flag `define`s in `vite.config.ts`.
- **API mode:** Composition API only — `createI18n({ legacy: false })`. Each
  component calls `useI18n()` in `<script setup>` and uses its `t()` in the
  template (no dependency on `globalInjection`, though it defaults to `true` so
  `$t` is also available). `useI18n()` with no options resolves the global scope,
  so all components share the global message catalog.
- **Locales:** `en` (default + `fallbackLocale`) and `de`.
- **Locale resolution:** Detect from the device/browser locale
  (`navigator.language`) on first load; persist the resolved locale to
  `localStorage`; on later loads read the cached value, falling back to
  re-detection. **No manual in-app switcher** (out of scope).
- **Lazy strategy (Approach C — fully lazy):** No locale is statically bundled
  into the main chunk. Each locale JSON is fetched via dynamic `import()` at
  runtime and registered with `setLocaleMessage`. The app bootstrap is async and
  awaits message loading before mounting. When the active locale is not `en`,
  both the active locale and `en` (fallback) are loaded.

## File structure

```
src/i18n/
  index.ts          # i18n instance + setup/detect/load/set helpers
  locales/
    en.json         # dynamically imported (default + fallback)
    de.json         # dynamically imported
```

## Module: `src/i18n/index.ts`

Public surface:

- `i18n` — the `createI18n({ legacy: false, locale, fallbackLocale: 'en',
  messages: {} })` instance. Starts with no messages.
- `SUPPORTED_LOCALES: readonly ['en', 'de']` and `Locale` type.
- `detectLocale(): Locale` — returns the persisted `localStorage` value if it is
  a supported locale; otherwise the first supported match of `navigator.language`
  (and its base, e.g. `de-AT` → `de`); otherwise `'en'`.
- `loadLocaleMessages(locale): Promise<void>` — idempotent; dynamic-imports
  `./locales/${locale}.json`, calls `setLocaleMessage`, and records the locale in
  a loaded set so repeat calls are no-ops.
- `setLocale(locale): Promise<void>` — ensures `en` (fallback) and the target
  locale are loaded, sets `i18n.global.locale.value`, persists to `localStorage`,
  and sets `document.documentElement.lang`.
- `setupI18n(): Promise<typeof i18n>` — convenience used by `main.ts`: resolves
  `detectLocale()`, calls `setLocale`, returns the instance.

Dynamic `import()` with a template literal lets Vite code-split each locale into
its own chunk fetched on demand.

## Bootstrap: `src/main.ts`

Becomes async:

```
const i18n = await setupI18n()
createApp(App).use(i18n).use(router).mount('#app')
```

(`await` at module top level is fine — `main.ts` is an ES module entry.)

## Vite config: `vite.config.ts`

Add feature-flag defines so the runtime-compiler build behaves correctly and is
quiet in production:

```
define: {
  __VUE_I18N_FULL_INSTALL__: true,
  __VUE_I18N_LEGACY_API__: false,
  __INTLIFY_PROD_DEVTOOLS__: false,
}
```

Add a Vitest `setupFiles` entry (see Testing).

## Message keys

Namespaced by feature. Initial key map (en values shown; de mirrors the shape):

- `app.title` — "Kanban"
- `nav.home`, `nav.settings`, `nav.boards` — sidebar/nav labels
- `board.title` — "Product Board" (the static board title in `BoardsView`)
- `board.addList`, `board.listTitlePlaceholder`, `common.add`, `common.cancel`
- `list.rename`, `list.delete`, `list.addIssue`, `list.empty` ("No issues yet")
- `list.deleteTitle` — interpolated: `Delete "{title}"?`
- `list.deleteWarning` — **pluralized** on issue count:
  `This removes the list and its {count} issue. This cannot be undone.` |
  `This removes the list and its {count} issues. This cannot be undone.`
- `issue.editTitle`, `issue.addTitle`, `issue.title`, `issue.titlePlaceholder`,
  `issue.description`, `issue.priority`, `issue.labels`, `common.save`,
  `common.delete`
- `priority.low`, `priority.medium`, `priority.high` — enum display

## Scope of translation

Translate **UI chrome only**: nav/sidebar labels, dialog labels & buttons,
list/board controls, empty states, and the **priority enum display**
(`low/medium/high` in `IssueDialog` select and `IssueCard` badge).

**Not translated** (user/domain data): board names and list titles, label names
(`Bug`, `Feature`, …), and issue title/description text in `seed.ts`. These are
content, not chrome. Note: the static `boardTitle` constant in `BoardsView`
*is* chrome and uses `board.title`.

## Components touched

- `BoardsView.vue` — `boardTitle` → `t('board.title')`.
- `AppSidebar.vue` — "Kanban", "Boards", "Home", "Settings" → keys. Board names
  stay as data.
- `BoardNav.vue` — receives a translated title via prop (no change needed beyond
  the caller passing a translated string).
- `IssueDialog.vue` — title (edit/add), field labels, placeholders, priority
  `SelectItem` labels, Save/Delete buttons.
- `KanbanBoard.vue` — "List title" placeholder, "Add"/"Cancel", "Add list".
- `KanbanList.vue` — "No issues yet", "Rename", "Delete list", "Add issue",
  delete dialog title (interpolated) + warning (pluralized), "Cancel"/"Delete".
- `IssueCard.vue` — priority badge → `t('priority.' + issue.priority)`.

## Testing

Constraint: with fully-lazy locales, `en` is no longer statically bundled, so
specs that render `$t` need messages available synchronously.

- **New `src/test/setup.ts`** (registered via `vite.config.ts` →
  `test.setupFiles`): `await setLocale('en')` (the real lazy loader; Vitest
  supports top-level `await` in setup files), then pushes the shared `i18n`
  instance onto **`@vue/test-utils`'** `config.global.plugins` — that is the
  config `@testing-library/vue` reads, since it renders via VTU's `mount`
  (`@testing-library/vue` itself exports no `config`). This makes English active
  for every `render()` and keeps the existing specs (`IssueDialog`, `KanbanList`,
  `KanbanBoard`, `BoardNav`, `IssueCard`, `BoardsView`) asserting English text
  **unchanged** — rendered output is identical. (Vitest isolates modules per
  file, so the plugin is pushed once per test file.)
- **New `src/i18n/i18n.spec.ts`:**
  - Key parity: `en` and `de` have identical key sets (no missing/extra keys).
  - `detectLocale`: returns persisted value when valid; maps `de-AT` → `de`;
    falls back to `en` for unsupported languages.
  - `loadLocaleMessages` is idempotent and registers messages.
  - After `setLocale('de')`, German strings resolve — including the interpolated
    delete title and both branches of the pluralized delete warning — then reset
    to `en` so locale state does not leak within the file.
- Existing `smoke.spec.ts` is unaffected.

## Dependencies

- add `vue-i18n@^11.4.6` (dependencies)

No new dev dependency required (`@testing-library/vue` already present).

## Risks / notes

- Runtime compilation increases bundle vs. precompiled, and requires the
  feature-flag defines to avoid prod warnings — accepted per the "use vue-i18n
  directly" decision.
- Async bootstrap means a brief pre-mount await while the first locale chunk
  loads. Acceptable; no loading UI added (scope).
- `crypto.randomUUID()` in seed is unrelated to i18n; untouched.
- Project is not a git repository, so the design doc is written but not
  committed.
