import { Detokeniser, Log, Logger, Settings, Utils } from '@controlium/utils';

import { API_AUTWrapper } from './API_AUT/API_AUTWrapper';
import { LifecycleHooks } from './lifecycle';

describe('lifecycle', () => {

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('beforeSuite / afterSuite', () => {

    it('beforeSuite does not throw and logs', () => {
      const spy = vi.spyOn(Log, 'writeLine');
      expect(() => LifecycleHooks.beforeSuite()).not.toThrow();
      expect(spy).toHaveBeenCalled();
    });

    it('afterSuite does not throw and logs', () => {
      const spy = vi.spyOn(Log, 'writeLine');
      expect(() => LifecycleHooks.afterSuite()).not.toThrow();
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('beforeTest', () => {

    it('resets the outstanding promise count and logs', async () => {
      const resetSpy = vi.spyOn(Utils, 'resetPromiseCount');
      const logSpy = vi.spyOn(Log, 'writeLine');
      await LifecycleHooks.beforeTest();
      expect(resetSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(expect.any(Number), expect.stringContaining('test starting'));
    });

    afterEach(() => {
      delete process.env.TEST_LOG_LEVEL;
      delete process.env.TEST_LOG_MAX_LINES;
      Logger.loggingLevel = 'Framework Debug';
      Logger.maxLines = 55;
    });

    it('resolves and applies the logging level from settings', async () => {
      process.env.TEST_LOG_LEVEL = 'Test Information';
      await LifecycleHooks.beforeTest();
      expect(Logger.loggingLevel).toBe(Logger.Levels.TestInformation);
    });

    it('resolves and applies maxLines from settings', async () => {
      process.env.TEST_LOG_MAX_LINES = '500';
      await LifecycleHooks.beforeTest();
      expect(Logger.maxLines).toBe(500);
    });

    it('resolves logging level/maxLines before logging its own "test starting" line, so that line is already governed by the newly-resolved level', async () => {
      process.env.TEST_LOG_LEVEL = 'Test Information';
      // Loggers resolve relative to Logger.loggingLevel at call time — capture what it
      // already was by the point the "test starting" line itself is written.
      let levelAtLogTime: number | undefined;
      vi.spyOn(Log, 'writeLine').mockImplementation((level: number, text: string) => {
        if (text.includes('test starting')) levelAtLogTime = Logger.loggingLevel;
      });
      await LifecycleHooks.beforeTest();
      expect(levelAtLogTime).toBe(Logger.Levels.TestInformation);
    });
  });

  describe("Settings.get('Log Level')", () => {

    afterEach(() => {
      delete process.env.TEST_LOG_LEVEL;
      Settings.clearTestRunnerParameters();
    });

    it('applies the built-in default (Framework Debug) when no overriding source is set', () => {
      expect(Settings.get<string>('Log Level').value).toBe('Framework Debug');
    });

    it('resolves from the TEST_LOG_LEVEL env var', () => {
      process.env.TEST_LOG_LEVEL = 'Test Information';
      expect(Settings.get<string>('Log Level').value).toBe('Test Information');
    });

    it('resolves from test runner parameters ($.logLevel) when no env var is set', () => {
      Settings.setTestRunnerParameters({ sourceName: 'test', parameters: { logLevel: 'Warning' } });
      expect(Settings.get<string>('Log Level').value).toBe('Warning');
    });

    it('an env var takes precedence over test runner parameters', () => {
      process.env.TEST_LOG_LEVEL = 'Error';
      Settings.setTestRunnerParameters({ sourceName: 'test', parameters: { logLevel: 'Warning' } });
      expect(Settings.get<string>('Log Level').value).toBe('Error');
    });
  });

  describe("Settings.get('Log Max Lines per message')", () => {

    afterEach(() => {
      delete process.env.TEST_LOG_MAX_LINES;
    });

    it('applies the built-in default (200) when no overriding source is set', () => {
      expect(Settings.get<number>('Log Max Lines per message').value).toBe(200);
    });

    it('parses a numeric value that comes back as a string from an env var', () => {
      process.env.TEST_LOG_MAX_LINES = '500';
      expect(Settings.get<number>('Log Max Lines per message').value).toBe(500);
    });

    it('rejects a resolved value below 3', () => {
      process.env.TEST_LOG_MAX_LINES = '2';
      expect(() => Settings.get<number>('Log Max Lines per message')).toThrow(/must be an integer >= 3/);
    });

    it('rejects a non-numeric resolved value', () => {
      process.env.TEST_LOG_MAX_LINES = 'not-a-number';
      expect(() => Settings.get<number>('Log Max Lines per message')).toThrow(/must be an integer >= 3/);
    });
  });

  describe("Settings.get('Default Step Timeout')", () => {

    afterEach(() => {
      delete process.env.TEST_STEP_TIMEOUT;
      delete process.env.CUCUMBER_STEP_TIMEOUT;
    });

    it('applies the built-in default (30000) when no overriding source is set', () => {
      expect(Settings.get<number>('Default Step Timeout').value).toBe(30000);
    });

    it('applies a caller-supplied default value via overrides', () => {
      expect(Settings.get<number>('Default Step Timeout', { defaultValue: 5000 }).value).toBe(5000);
    });

    it('resolves from the TEST_STEP_TIMEOUT env var by default', () => {
      process.env.TEST_STEP_TIMEOUT = '12345';
      expect(Settings.get<number>('Default Step Timeout').value).toBe(12345);
    });

    it('a caller can override the env var name entirely via overrides (e.g. a driver with its own established convention)', () => {
      process.env.CUCUMBER_STEP_TIMEOUT = '98765';
      expect(Settings.get<number>('Default Step Timeout', { processEnvName: 'CUCUMBER_STEP_TIMEOUT' }).value).toBe(98765);
    });

    it('rejects a resolved value that is not a valid number', () => {
      process.env.TEST_STEP_TIMEOUT = 'not-a-number';
      expect(() => Settings.get<number>('Default Step Timeout')).toThrow(/must be a positive finite number/);
    });

    it('rejects a non-positive resolved value', () => {
      process.env.TEST_STEP_TIMEOUT = '0';
      expect(() => Settings.get<number>('Default Step Timeout')).toThrow(/must be a positive finite number/);
    });
  });

  describe('afterTest', () => {

    it('resets the outstanding promise count when nothing is outstanding', async () => {
      vi.spyOn(Utils, 'promiseCount', 'get').mockReturnValue(0);
      const resetSpy = vi.spyOn(Utils, 'resetPromiseCount');
      const logSpy = vi.spyOn(Log, 'writeLine');

      await LifecycleHooks.afterTest();

      expect(resetSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(expect.any(Number), expect.stringContaining('test ending'));
    });

    it('warns (but does not throw) when a promise is still outstanding, then resets', async () => {
      vi.spyOn(Utils, 'promiseCount', 'get').mockReturnValue(2);
      const resetSpy = vi.spyOn(Utils, 'resetPromiseCount');
      const logSpy = vi.spyOn(Log, 'writeLine');

      await expect(LifecycleHooks.afterTest()).resolves.not.toThrow();

      expect(logSpy).toHaveBeenCalledWith(expect.any(Number), expect.stringContaining('2 promise(s) still outstanding'));
      expect(resetSpy).toHaveBeenCalledTimes(1);
    });

    // afterTest owns clearing every per-test, framework-level ambient static — a driver's
    // own Before-side wiring only ever sets these, never clears them, so a test must never
    // be able to leak this state into whatever runs next regardless of which driver is in use.
    it('clears the test-runner-parameters binding', async () => {
      const clearSpy = vi.spyOn(Settings, 'clearTestRunnerParameters');
      await LifecycleHooks.afterTest();
      expect(clearSpy).toHaveBeenCalledTimes(1);
    });

    it("clears Settings' own per-test registration/override cache via testClear()", async () => {
      const clearSpy = vi.spyOn(Settings, 'testClear');
      await LifecycleHooks.afterTest();
      expect(clearSpy).toHaveBeenCalledTimes(1);
    });

    it('clears the Logger output callback', async () => {
      const clearSpy = vi.spyOn(Logger, 'clearOutputCallback');
      await LifecycleHooks.afterTest();
      expect(clearSpy).toHaveBeenCalledTimes(1);
    });

    it('resets Detokeniser (enabled toggle, escape char, callbacks) via its own reset()', async () => {
      const resetSpy = vi.spyOn(Detokeniser, 'reset');
      await LifecycleHooks.afterTest();
      expect(resetSpy).toHaveBeenCalledTimes(1);
    });

    it('end-to-end: a test turning Detokeniser off does not leak into the next test', async () => {
      Detokeniser.enabled = false;
      await LifecycleHooks.afterTest();
      expect(Detokeniser.enabled).toBe(true);
    });

    it('closes and deregisters every registered AUT via closeAllAUTsAndAPIs()', async () => {
      const closeAllSpy = vi.spyOn(API_AUTWrapper, 'closeAllAUTsAndAPIs').mockResolvedValue(undefined);
      await LifecycleHooks.afterTest();
      expect(closeAllSpy).toHaveBeenCalledTimes(1);
    });

    it('clears any staged-but-unconsumed one-shot next-request header override', async () => {
      const clearSpy = vi.spyOn(API_AUTWrapper, 'clearNextRequestHeaders');
      await LifecycleHooks.afterTest();
      expect(clearSpy).toHaveBeenCalledTimes(1);
    });

    it('clears Settings (test-runner-parameters binding, then its own registration/override cache) before its own logging, closes registered AUTs (and clears any pending override) next, logs the active-resources diagnostic and outstanding-promise state after that, and the Logger callback last — so its own log lines are still captured by whatever callback was active', async () => {
      const callOrder: string[] = [];
      vi.spyOn(Settings, 'clearTestRunnerParameters').mockImplementation(() => callOrder.push('clearTestRunnerParameters'));
      vi.spyOn(Settings, 'testClear').mockImplementation(() => callOrder.push('testClear'));
      vi.spyOn(API_AUTWrapper, 'closeAllAUTsAndAPIs').mockImplementation(async () => { callOrder.push('autclose'); });
      vi.spyOn(API_AUTWrapper, 'clearNextRequestHeaders').mockImplementation(() => { callOrder.push('nextreqclear'); });
      vi.spyOn(Log, 'writeLine').mockImplementation(() => callOrder.push('log') as unknown as void);
      vi.spyOn(Logger, 'clearOutputCallback').mockImplementation(() => callOrder.push('logger'));

      await LifecycleHooks.afterTest();

      expect(callOrder).toEqual(['clearTestRunnerParameters', 'testClear', 'autclose', 'nextreqclear', 'log', 'log', 'logger']);
    });
  });
});
