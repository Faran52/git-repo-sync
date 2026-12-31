# Testing Rules

Use these rules when touching tests, mocks, or test setup.

## Infrastructure

- Vitest in the `node` environment. There is no DOM: `document`, `window` and `localStorage` do not
  exist, and a module that needs them belongs in an application, not here. Tests colocate as
  `X.test.ts` beside their source.
- Vitest globals are available without import. Do not mix bare and imported styles in one file.
- The run has no setup file, since the starter has nothing to stub. The first global stub brings one:
  a `setupTests.ts` under `__mocks__/`, named in `setupFiles` in `vitest.config.ts`.
- Global mocks belong beside that setup file, registered from it, and exist
  for **determinism, not for gaps**: a fixed clock with `vi.useFakeTimers()`, a seeded random source.
- Test through the public entry where you can. `src/index.ts` is what a consumer imports, so a
  suite that reaches past it pins a path nobody else can see.
- A function that takes input from a consumer is tested at its edges: the empty value, the boundary,
  the value one past it, and the input its type admits but its contract refuses.

## Standard

- **Zero casts, including in tests.** No `as X`, `as unknown as X`, `as never`. Build a fixture the
  real types already satisfy: a schema's `parse`, a real store seeded by dispatching the producing
  action, `document.createElement(...)` for elements, `new Response(...)` for fetch. A type you can
  only satisfy with a cast means the test design is wrong, usually a stub standing where the real
  thing should be.
- **Behaviour and integration only.** Assert what a user or assistive technology observes: text,
  roles, labels, attributes, what appears and disappears. Never assert on a hashed CSS Module class
  name, and never on internal state. If the only difference a prop makes is a class name, there is
  nothing to test, say so and skip it.
- **State that matters must be observable.** If a state change shows up only as a hashed class, the
  fix is to expose it (`data-open={open}`), not to assert on the class and not to skip the branch.
- **Mock only external boundaries.** Libraries, network, timers, platform APIs. Never mock a module
  you own to make an assertion easier; that turns the test into a mirror of the implementation.
- **No jest-dom matchers.** `screen.getByX()` for presence, `queryByX(...) === null` for absence,
  typed element values for form state.
- **No comments.** The test name says what it pins.
- **No redundancy.** If two tests fail for the same edit, keep one.
- **One test file per source file under `src/`**, colocated, mirroring any split of the source. A
  data-only `constants.ts` or `config/` table, a pure re-export barrel, an ambient `.d.ts` and a
  component's `<Component>.styles.ts` (covered by the component's suite) have none, and nothing under
  `__mocks__/` has a suite: the suites that run through it are its check.
- **A test that cannot fail is not a test.** Break the code, watch it go red, then revert. Never
  leave the mutation in the tree.
- **Coverage: 100% line and branch** of the source you touched, reached with behaviour tests rather
  than contrived ones.
- **No coverage ignore comment** (`v8 ignore`, `c8 ignore`, `istanbul ignore`). A branch a type
  demands and reality cannot reach is dead code: delete it, or reshape the code so the type no
  longer demands it. The banned-pattern check rejects the comment.
