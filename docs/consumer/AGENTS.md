# AGENTS.md — using @controlium/framework

> **Scope of this file — read this first.**
> This file is for an AI agent (or developer) building a test suite that *consumes* the
> published `@controlium/framework` package. It is **not** guidance for developing
> `@controlium/framework` itself — if you are working inside this framework's own repo
> (`controlium/framework`), ignore everything below; it does not apply to that work. This
> file lives under `docs/consumer/` specifically so it isn't picked up as blanket
> repo-wide instructions while hacking on the framework's own source.

> **Status: early draft, expect this to change.** Controlium is young — this file captures
> the current convention and current framework capability, not a settled contract. Parts
> of it are explicitly marked as undecided or unimplemented below; don't fill those gaps
> from guesswork without flagging that you did so.

## Goal

Given this file, an agent should be able to build a **functional regression test suite**
for a consuming app, end-to-end, with minimal human intervention — not just produce files
that look plausible, but scaffold something that actually runs and actually exercises the
target app. If you finish scaffolding and haven't run the suite to confirm it passes, you
are not done.

## Step 0 — work out which scenario applies

There are three shapes of target app. **Check current framework capability against each
before proceeding** — see the capability table immediately below; don't assume all three
are equally buildable today.

| Scenario | What it means | Buildable today? |
|---|---|---|
| **API-only** | Target is a backend service (BFF, REST API, etc.) with no browser UI to drive. | **Yes.** `@controlium/framework`'s `API_AUTWrapper` covers this fully. See "API-only suites" below. |
| **Browser-only** | Target is a UI app driven through a real browser. | **No — not yet.** `@controlium/framework` has no browser/UI equivalent of `API_AUTWrapper` yet. `Browser_AUTWrapper` is a *named, planned* class that does not exist in code yet. **Do not attempt to scaffold a browser suite against this framework version.** Do not guess a component-registration/harness-class shape to fill the gap — the planned architecture is materially different (a `Browser_AUTWrapper` plus separate per-tool "Layer 3" plugin packages for Playwright/WebDriver/etc.), and guessing at that shape now will produce something that has to be thrown away. |
| **Mixed** | A browser app plus one or more backend apps it depends on, tested together. | **No — blocked on Browser-only above, and the suite-shape itself is still undecided.** Current intent (not yet designed in detail): one unified suite, with the backend(s) mocked at the HTTP layer rather than run live (e.g. a step like `A [BFF] listener is on '...'`, pointing requests at a mock instead of a live backend). Treat this as a placeholder, not a spec. |

If the target is Browser-only or Mixed, stop and say so rather than improvising — that's
the correct outcome right now, not a failure to find the right approach.

## API-only suites — the procedure that actually works today

Everything below is runner-agnostic — `@controlium/framework` never assumes Cucumber,
Jest, Vitest, or anything else drives the suite. Folder layout, step/test-file
organisation, config conventions, and editor tooling are each test-runner driver's own
concern — see that driver's own `docs/consumer/AGENTS.md` for those specifics. Today
the only driver that exists is `@controlium/cucumberdriver` (Cucumber-JS); a Jest/Vitest
driver may exist later without anything below needing to change.

### 1. Dependencies

The target app's test suite needs, as direct dependencies:
- `@controlium/framework`
- A test-runner driver for whichever runner the suite uses — see that driver's own
  `docs/consumer/AGENTS.md` for its exact dependency list (test-runner package,
  TypeScript tooling, etc.) and setup.

Published to an internal Verdaccio registry, not the public npm registry — confirm the
consuming project's `.npmrc` scopes `@controlium` to it before running `npm install`; if
there's no `.npmrc` doing that, ask rather than guessing a registry URL.

### 2. Bootstrapping an AUT

`API_AUTWrapper.create` starts and registers a local API-based AUT:

```ts
import { API_AUTWrapper } from '@controlium/framework';

let api: API_AUTWrapper<TargetAppHandle>; // TargetAppHandle = whatever the app's own bootstrap returns

api = await API_AUTWrapper.create({
  appName: '<TargetApp>',
  port: 0, // pick a free port, or the app's configured port
  bootstrapper: async (port) => {
    // Find how THIS app is actually started (its main.ts/bootstrap.ts/server entrypoint)
    // and call that directly — do not invent a generic bootstrapper. Framework's own
    // API_AUTWrapper.d.ts has worked examples for NestJS and raw Express/http.Server.
  },
  closeHandler: (handle) => { /* however this app's handle is closed */ },
  getUrlHandler: (handle) => { /* however this app's handle exposes its URL */ },
});
```

The bootstrapper/closeHandler/getUrlHandler are **app-specific by design** — read the
target app's actual entrypoint before writing these, don't guess a generic shape. See
`API_AUTWrapper`'s own class doc comment (`src/API_AUTWrapper.ts` in the framework repo,
or its shipped `.d.ts`) for full worked examples, including multiple simultaneous AUTs.

### 3. Lifecycle wiring

`@controlium/framework` exports four runner-agnostic lifecycle functions —
`LifecycleHooks.beforeSuite`/`beforeTest`/`afterTest`/`afterSuite`. A suite calls these
from whichever "before all"/"before each"/"after each"/"after all" hook its own
test-runner provides; framework has no opinion on what that mechanism looks like.

A test-runner driver typically ships a thin helper that wires all four for you — see
that driver's own AGENTS.md (today, `@controlium/cucumberdriver`'s own
`wireCucumberHooks` does exactly this for Cucumber-JS). Call the four functions by hand
only if the suite's driver doesn't provide that helper, or has a reason to wire them
itself.

### 4. Driving the AUT

Call `api.request(method, path, options)`, assert on `api.lastResponse`. Nothing here
assumes a particular test-file format or assertion style — whether the suite's own
tests are Gherkin features, plain test files, or anything else is the test-runner
driver's concern, not framework's.

### 5. Verify — do not skip this

Run the suite for real, through whichever command the chosen test-runner driver
provides (see that driver's own AGENTS.md for the exact invocation). Confirm it
actually passes against the real, locally-bootstrapped app — not just that files parse
or TypeScript compiles.

For proof the framework wiring itself fired correctly (not just that assertions
happened to pass), temporarily set `Log.logToConsole = true` and `Log.loggingLevel =
LogLevels.FrameworkDebug` (from `@controlium/utils`) around the suite's bootstrap code
and check for framework's own lifecycle markers in stdout.

## Not yet decided — don't treat these as settled

- **Browser-only and Mixed scenarios** — see the capability table above. Not buildable
  yet.
- Everything else — feature/test-file naming, step-definition organisation,
  multi-profile config conventions, editor intellisense, CI/reporting conventions — is
  a test-runner driver concern. See that driver's own AGENTS.md for what's settled
  there and what isn't.
