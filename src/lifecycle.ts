import { Detokeniser, Log, Logger, LogLevels, Settings, Utils } from '@controlium/utils';

import { API_AUTWrapper } from './API_AUT/API_AUTWrapper.js';

/**
 * Builds a `cast` for a `Logger` boolean setting — accepts exactly `'yes'`/`'no'`/
 * `'true'`/`'false'` (case-insensitive, trimmed), the same case-insensitive-text
 * convention `Logger.loggingLevel`'s own setter already uses for level names. Deliberately
 * stricter than `Utils.isTrue` — that helper treats anything unrecognised as silently
 * `false`, which is exactly wrong here: a test author's typo in a Gherkin-authored value
 * (`'Given setting [Log panic mode] is 'Tru'`) must fail loudly, not quietly resolve to
 * the opposite of what they asked for.
 */
function castToStrictBoolean(settingName: string): (raw: unknown, source: string) => boolean {
  return (raw, source) => {
    const normalized = String(raw).toLowerCase().trim();
    if (normalized === 'yes' || normalized === 'true') {
      return true;
    }
    if (normalized === 'no' || normalized === 'false') {
      return false;
    }
    throw new Error(
      `Settings.get('${settingName}'): resolved value must be exactly one of 'Yes'/'No'/'true'/'false' (case-insensitive) — received ${Utils.describeValue(raw)} from ${source}.`
    );
  };
}

/**
 * Registered once, at module load, so every call site — {@link LifecycleHooks.beforeTest}
 * itself, and a driver's own mid-scenario "reset logging level to settings" step (e.g.
 * `@controlium/cucumber`'s `housekeeping/logging.steps.ts`) — resolves this exact recipe,
 * never a copy-pasted one that could drift. Env var name (`TEST_LOG_LEVEL`), npm config name
 * (`testLogLevel`), and default (`'Framework Debug'`) are deliberately plain, runner-neutral
 * names — nothing Cucumber- (or any other runner-) specific about any of them. Scope
 * `'perSuite'` — this recipe is supplied here, once, and never re-supplied per test.
 *
 * `Settings` pushes this straight into `Logger.loggingLevel` itself on every resolution
 * (`Logger` can never import `Settings` back to pull it) — see `@controlium/utils`'s
 * `Settings`, `LOGGER_PUSH_TARGETS`. This registration, and the four below it, are the
 * only five settings that push — every other registered setting is read-only as far as
 * `Settings` itself is concerned.
 */
Settings.get<string>(LogLevels.FrameworkInformation, 'Log Level', {
  processEnvName: 'TEST_LOG_LEVEL',
  npmPackageConfigName: 'testLogLevel',
  testRunnerParameterName: '$.logLevel',
  defaultValue: 'Framework Debug',
}, 'perSuite');

/**
 * Registered once, at module load — see `Log Level` above for why. Default `200`,
 * deliberately higher than `Logger`'s own built-in default of `55`, since a full
 * request/response dump at `TestInformation` (see `API_AUTWrapper`) routinely exceeds that
 * default, truncating exactly the detail that logging was asked for. `cast` enforces
 * `Logger.maxLines`'s own setter requirement (an integer `>= 3`) — an env var/npm config
 * value always comes back as a raw string, never an actual number, so it must be parsed and
 * validated here rather than trusted as-is. Pushed into `Logger.maxLines` on every
 * resolution — see `Log Level` above.
 */
Settings.get<number>(LogLevels.FrameworkInformation, 'Log Max Lines per message', {
  processEnvName: 'TEST_LOG_MAX_LINES',
  npmPackageConfigName: 'testLogMaxLines',
  testRunnerParameterName: '$.logMaxLines',
  defaultValue: 200,
  cast: (raw, source) => {
    const maxLines = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isInteger(maxLines) || maxLines < 3) {
      throw new Error(`Settings.get('Log Max Lines per message'): resolved value must be an integer >= 3 — received ${Utils.describeValue(raw)} from ${source}.`);
    }
    return maxLines;
  },
}, 'perSuite');

/**
 * Registered once, at module load — see `Log Level` above for why. Default `false`,
 * matching `Logger`'s own built-in default. Pushed into `Logger.logToConsole` on every
 * resolution — see `Log Level` above.
 */
Settings.get<boolean>(LogLevels.FrameworkInformation, 'Log output to console', {
  processEnvName: 'TEST_LOG_TO_CONSOLE',
  npmPackageConfigName: 'testLogToConsole',
  testRunnerParameterName: '$.logToConsole',
  defaultValue: false,
  cast: castToStrictBoolean('Log output to console'),
}, 'perSuite');

/**
 * Registered once, at module load — see `Log Level` above for why. Default `false`,
 * matching `Logger`'s own built-in default. Pushed into `Logger.panicMode` on every
 * resolution — see `Log Level` above.
 */
Settings.get<boolean>(LogLevels.FrameworkInformation, 'Log panic mode', {
  processEnvName: 'TEST_LOG_PANIC_MODE',
  npmPackageConfigName: 'testLogPanicMode',
  testRunnerParameterName: '$.logPanicMode',
  defaultValue: false,
  cast: castToStrictBoolean('Log panic mode'),
}, 'perSuite');

/**
 * Registered once, at module load — see `Log Level` above for why. Default `false`,
 * matching `Logger`'s own built-in default. Pushed into `Logger.throwErrorIfLogOutputFails`
 * on every resolution — see `Log Level` above.
 */
Settings.get<boolean>(LogLevels.FrameworkInformation, 'Log abort test if fails', {
  processEnvName: 'TEST_LOG_ABORT_IF_FAILS',
  npmPackageConfigName: 'testLogAbortIfFails',
  testRunnerParameterName: '$.logAbortIfFails',
  defaultValue: false,
  cast: castToStrictBoolean('Log abort test if fails'),
}, 'perSuite');

/**
 * Registered once, at module load — see `Log Level` above for why. No
 * `testRunnerParameterName` — a per-test timeout is normally a suite-wide constant set once
 * at startup, before any test runner's World/profile would exist to resolve against, not
 * something that varies per scenario. Every runner has some equivalent of "default timeout
 * for a test/step" (Cucumber-JS's `setDefaultTimeout`, Jest's `jest.setTimeout`, Vitest's
 * `testTimeout` config) — this registration resolves the *value*; applying it via whichever
 * runner-specific API is each driver's own job (e.g. `@controlium/cucumber`'s
 * `wireCucumberStepTimeout`), which passes its own env-var/npm-config naming via
 * `Settings.get`'s own name-only `overrides` parameter rather than adopting this
 * registration's generic defaults. `cast` enforces "positive finite number."
 */
Settings.get<number>(LogLevels.FrameworkInformation, 'Default Step Timeout', {
  processEnvName: 'TEST_STEP_TIMEOUT',
  npmPackageConfigName: 'testStepTimeout',
  defaultValue: 30000,
  cast: (raw, source) => {
    const timeoutMs = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new Error(`Settings.get('Default Step Timeout'): resolved value must be a positive finite number — received ${Utils.describeValue(raw)} from ${source}.`);
    }
    return timeoutMs;
  },
}, 'perSuite');

/**
 * The runner-agnostic lifecycle contract test-runner drivers wire into their runner's native
 * hooks. See `docs/design/test-runner-interface.md` for the design rationale: these are
 * plain static methods, not an interface anything must implement — a Cucumber suite calls
 * them from `BeforeAll`/`Before`/`After`/`AfterAll`, a Jest suite from
 * `beforeAll`/`beforeEach`/`afterEach`/`afterAll`, and so on. `@controlium/framework` never
 * imports or references any test runner's types.
 */
export class LifecycleHooks {
  /**
   * Called once before the whole test suite begins — i.e. before any test in it runs.
   *
   * Framework-suite-wide setup lives here. Currently just a logged marker: there is no
   * framework-wide state yet that needs suite-level setup, but the seam exists so a driver's
   * wiring can be verified end-to-end against a real test runner before there is one.
   */
  public static beforeSuite(): void {
    Log.writeLine(LogLevels.FrameworkInformation, 'Controlium framework: suite starting');
  }

  /**
   * Called once after the whole test suite ends — i.e. after every test in it has run.
   * See {@link beforeSuite}.
   */
  public static afterSuite(): void {
    Log.writeLine(LogLevels.FrameworkInformation, 'Controlium framework: suite ending');
  }

  /**
   * Called before each individual test, to ensure a clean start.
   *
   * Resets {@link Utils.resetPromiseCount} so a `Utils.timeoutPromise`-wrapped operation left
   * outstanding by a previous test (or anything that ran before this wiring was in place) can
   * never bleed into this test's own count. Logs at `FrameworkDebug` (rather than
   * `FrameworkInformation`, as {@link beforeSuite} does) since this fires once per test rather
   * than once per suite — deliberately quieter to avoid flooding output across a large suite,
   * but still there for anyone debugging whether per-test wiring is actually firing.
   *
   * Also runs two deliberately independent checks — each catches a failure mode the other
   * structurally can't, see their own doc comments for the full reasoning:
   * - {@link API_AUTWrapper.assertNoAUTsOrAPIsStillRegistered} — did the previous test's own
   *   `afterTest()` run to completion *at all*? Cheap, synchronous, in-memory; runs first.
   * - {@link API_AUTWrapper.assertNoManagedAUTPortsOpen} — given that it did, did it actually
   *   free up every port it claimed to?
   *
   * Throws (aborting this test, loudly) if either finds a problem: silently continuing would
   * let this test run against stale state left over from the last one, which this ecosystem's
   * test-atomicity requirement exists specifically to rule out. Deliberately unconditional,
   * not opt-in, for both — the whole point is catching this *before* it's ever relied on being
   * caught.
   *
   * Now async, for the same reason {@link afterTest} is — checking real socket connectivity is
   * inherently asynchronous — so a driver's `Before`/`beforeEach`-equivalent wiring must
   * `await` (or return) this.
   *
   * Also resolves all five `Logger`-owned settings fresh — `Log Level`, `Log Max Lines per
   * message`, `Log output to console`, `Log panic mode`, `Log abort test if fails` — via
   * `Settings.get(...)`, per-scenario, not once at suite start, since parallel workers must
   * each pick this up independently, not share one value resolved once for the whole run.
   * The returned value is discarded deliberately — `Settings` itself pushes each one
   * straight into its matching `Logger` property as soon as it resolves (`Logger` can
   * never import `Settings` back to pull a value itself; see `@controlium/utils`'s
   * `Settings`). Runs first, before this function's own "test starting" log line, so that
   * line (and everything else this test does) is already governed by the right level.
   * Resolving `testRunnerParameterName`-sourced settings correctly requires `Settings`'s
   * test-runner-parameters binding to already be bound to this test's own World/parameters
   * — a driver's `Before`/`beforeEach`-equivalent wiring must call
   * `Settings.setTestRunnerParameters(...)` *before* calling this function, not after.
   */
  public static async beforeTest(): Promise<void> {
    Settings.get<string>('Log Level');
    Settings.get<number>('Log Max Lines per message');
    Settings.get<boolean>('Log output to console');
    Settings.get<boolean>('Log panic mode');
    Settings.get<boolean>('Log abort test if fails');
    API_AUTWrapper.assertNoAUTsOrAPIsStillRegistered();
    await API_AUTWrapper.assertNoManagedAUTPortsOpen();
    Log.writeLine(LogLevels.FrameworkDebug, 'Controlium framework: test starting');
    Utils.resetPromiseCount();
  }

  /**
   * Called after each individual test, to ensure a clean end.
   *
   * Warns — rather than throwing — if any `Utils.timeoutPromise`-wrapped operation from this
   * test never settled, then resets the count regardless so the next test starts clean either
   * way. Deliberately a warning, not a failure: this hook reports what it found, it doesn't
   * decide the test failed because of it — that's a policy call for the suite (or its runner)
   * to make, not the framework. Logs at `FrameworkDebug` on the clean-exit path, matching
   * {@link beforeTest}.
   *
   * **Also owns clearing every per-test, framework-level ambient static** — currently
   * `Settings`'s test-runner-parameters binding, `Settings`'s own per-test registration/
   * override cache (`Settings.testClear()`), `Logger`'s output callback, `Detokeniser` (its
   * `enabled` toggle, escape char, and any registered callbacks — `Detokeniser.reset()`
   * already restores all of these; see its own doc comment), every registered
   * `API_AUTWrapper` (closed and deregistered via `closeAllAUTsAndAPIs()` — see its own doc
   * comment for why this is safe/automatic rather than left to each test to remember), and
   * any staged-but-unconsumed one-shot "next request" header override (see
   * `API_AUTWrapper.clearNextRequestHeaders()` — this one's genuinely load-bearing, not just
   * tidiness: that override is global, not scoped to any AUT instance, so a test that stages
   * one and never triggers the request it was meant for — or whose request throws before
   * `request()` gets to consume it — would otherwise leak it into the very next request made
   * by *any* AUT in whatever test runs next), and any future equivalent (e.g. a per-test
   * recorded-data store, or — once it exists — a `Browser_AUTWrapper` registry of its own,
   * closed here the same way). Every test must be isolated and runnable in any order, so
   * anything a test (or a driver's own `Before`-side wiring) can set ambiently for the
   * duration of one test MUST be cleared here, unconditionally — not left to each driver to
   * remember independently. `Settings`/`Logger`'s own *setters* stay driver-specific (they
   * need the runner's own World/test-runner-parameters, which this function structurally
   * never receives — see `docs/design/test-runner-interface.md`), but clearing needs nothing
   * runner-specific, so it belongs here, once, covering every current and future driver for
   * free.
   *
   * Ordering is deliberate: `Settings.clearTestRunnerParameters()` then `Settings.testClear()`
   * run first (matching the ordering a driver's own wiring previously handled by hand —
   * `testClear()` deliberately never clears the test-runner-parameters binding itself, since a
   * future driver might bind it once per *suite* rather than per test, so both calls are made
   * explicitly here rather than one subsuming the other), then `Detokeniser.reset()` (no
   * ordering constraint of its own — just grouped here with the other ambient-static resets
   * before any actual teardown work starts), then the `API_AUTWrapper` statics
   * (`closeAllAUTsAndAPIs()`, `clearNextRequestHeaders()`) so their own log lines are still
   * captured by whatever attach-style callback is active, then the active-resources
   * diagnostic log (see below) runs against the post-cleanup state, and
   * `Logger.clearOutputCallback()` runs last of all, so this function's own log lines above
   * are too.
   *
   * Now async — closing a real AUT is inherently asynchronous — so a driver's `After`/
   * `afterEach`-equivalent wiring must `await` (or return) this.
   */
  public static async afterTest(): Promise<void> {
    Settings.clearTestRunnerParameters();
    Settings.testClear();
    Detokeniser.reset();
    await API_AUTWrapper.closeAllAUTsAndAPIs();
    API_AUTWrapper.clearNextRequestHeaders();

    // Diagnostic visibility only, for now — purely logged, nothing acted on. Uses the
    // documented process.getActiveResourcesInfo() (Node 17.3+/18+), not the undocumented
    // process._getActiveHandles()/_getActiveRequests() — this is read-only reporting, not
    // manipulation, so the stable public API is the right tool; no need to accept the
    // undocumented-internals risk for something that doesn't touch the handles at all.
    // Logged *before* Logger.clearOutputCallback() below, deliberately, so this still flows
    // through whatever attach-style callback is active, same as every other log line here —
    // logging it after clearing the callback would make it console-only, inconsistent with
    // the rest of this function's own log lines.
    const activeResources = process.getActiveResourcesInfo();
    Log.writeLine(
      LogLevels.TestInformation,
      `Controlium framework: active resources at end of test: ${activeResources.length === 0 ? '(none)' : activeResources.join(', ')}`
    );

    const outstanding = Utils.promiseCount;
    if (outstanding > 0) {
      Log.writeLine(
        LogLevels.Warning,
        `Controlium framework: ${outstanding} promise(s) still outstanding at end of test — a Utils.timeoutPromise-wrapped operation may not have settled`
      );
    } else {
      Log.writeLine(LogLevels.FrameworkDebug, 'Controlium framework: test ending');
    }
    Utils.resetPromiseCount();

    Logger.clearOutputCallback();
  }
}
