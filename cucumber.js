// A feature file, a scenario (file:line), a folder or a rerun file named on
// the command line of cucumber-js runs alone: `npx cucumber-js
// tests/features/friends.feature`. cucumber-js 12 adds the paths of the command
// line to the `paths` of this file instead of using them alone, so `paths` is
// left empty when the command line names any, as in webship-js.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  // Only when cucumber-js itself runs, not when another script reads this file.
  if (!/cucumber(-js|\.js)?$/.test(String(process.argv[1] || ''))) return [];
  const args = process.argv.slice(2);
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('-')) {
      if (OPTIONS_WITH_A_VALUE.has(args[i])) i += 1;
    } else {
      paths.push(args[i]);
    }
  }
  return paths;
}

// The default is the local DDEV site that .github/scripts/build-ddev-site.sh
// builds (project "fireflysteps"), never a site of somebody else: the suite signs
// in with the accounts below, makes records named "Webship test ..." with
// made-up amounts and removes each at the end of its scenario (TIDY_ONLY=1 of
// the build script removes what a stopped run left), and reads the rest.
// LAUNCH_URL points it at another site.
const launchUrl = (process.env.LAUNCH_URL || 'https://fireflysteps.ddev.site').replace(/\/+$/, '');

/**
 * An account of the users registry: the CMS_<HANDLE>_EMAIL and _PASSWORD variables replace its values. The site signs
 * in by email address and takes passwords of 16 characters or more.
 */
function account(handle) {
  const env = `CMS_${handle.toUpperCase()}`;
  return {
    email: process.env[`${env}_EMAIL`] || `${handle}@example.com`,
    password: process.env[`${env}_PASSWORD`] || 'dD.123123ddd.123123',
  };
}

module.exports = {
  default: {
    // The step timeout is webship-js's (45 s, set when it loads): WEBSHIP_STEP_TIMEOUT=<milliseconds> changes it; a `timeout` key here is ignored.
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions (auto HTML report on exit; disable: WEBSHIP_REPORT_DISABLE=1).
      'tests/step-definitions/**/*.js',                                  // This pack (a project lists node_modules/@webship-js/firefly-iii-steps/tests/step-definitions/**/*.js instead).
    ],
    // FEATURES=tests/features/session.feature,tests/features/cart.feature runs a subset too.
    paths: process.env.FEATURES ? process.env.FEATURES.split(',') : (commandLinePaths().length ? [] : ['tests/features/**/*.feature']),
    // CUCUMBER_TAGS=@budgets runs a lane. The default leaves out work in progress, the assertions that must fail
    // (tests/check-must-fail.js runs them) and the sign-up of the first account of a new site (@first-run: CI runs it
    // once, on the site it has just built with NO_ACCOUNTS=1).
    tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail and not @first-run',
    format: [
      '@cucumber/pretty-formatter',
      // REPORT_NAME=must-fail keeps the report of another run (tests/check-must-fail.js) apart.
      `json:tests/reports/${process.env.REPORT_NAME || 'cucumber_report'}.json`,
    ],
    formatOptions: {
      // Colours follow the terminal (GitHub Actions counts as one); FORCE_COLOR=1
      // or FORCE_COLOR=0 sets them. cucumber-js 12 deprecated `colorsEnabled`.
      theme: {
        'feature keyword': ['bold', 'blue'],
        'feature name': ['blue', 'underline'],
        'feature description': ['blueBright'],
        'scenario keyword': ['bold', 'magenta'],
        'scenario name': ['magenta', 'underline'],
        'step keyword': ['bold', 'green'],
        'step text': ['greenBright', 'italic'],
      },
    },
    worldParameters: {
      launchUrl,
      // Video of the browser: 'off', 'on', 'on-failure' or 'tag' (scenarios tagged @video; @no-video opts out).
      video: { mode: process.env.WEBSHIP_VIDEO || 'off', dir: './videos', size: { width: 1280, height: 720 }, filenamePattern: '{datetime}.{feature_file}.{scenario}.{status}.{ext}' },
      // JavaScript errors the page raises: 'warn' reports them, 'fail' fails the scenario, 'off' ignores them;
      // @js-fail, @js-warn and @js-off per scenario.
      // Left out, on every page of this release and not the fault of a step: the browser's "The source list for the
      // Content Security Policy directive 'connect-src' contains an invalid source: 'https://'" and the missing
      // translation file of the newer layout ("Failed to load resource ... status of 404" for /v3/i18n/en-US.json).
      javascript: { mode: process.env.WEBSHIP_JS_ERROR_MODE || 'warn', levels: ['error'], ignore: "invalid source: 'https://'|status of 404", beforeScenario: false, afterScenario: true },
      // The accounts that "I am a logged in user with ..." uses, by handle. They are configuration, not test data: the
      // build of the site creates them (.github/scripts/build-ddev-site.sh, or the Webship Workspace's builder) and a
      // feature never deletes one. administrator is the owner of the site (its first account: the system settings);
      // member an account without the owner's role. Each holds its own made-up money: an everyday account, a savings
      // account and a cash wallet.
      users: {
        administrator: account('administrator'),
        member: account('member'),
      },
      // The ceilings of the waits of the steps, in ms (webship-js's waitBudget; WEBSHIP_WAIT_LOOKUP, _STEP and _PAGE
      // win): lookup for an element a step is about to act on (and an account suggestion that may not come), step for
      // what a step waits to see (15 s: lists the page draws from the site's API), page for a page to come (a form
      // sent, a link followed, a download).
      timeouts: { lookup: 5000, step: 15000, page: 30000 },
      // How long a page is watched for its guided tour after it opens, in ms (FIREFLY_TOUR_WAIT wins): it shows a
      // moment after the page loads, or not at all.
      fireflyIii: { tourWait: Number(process.env.FIREFLY_TOUR_WAIT) || 1200 },
      minWaitTime: {
        page: 3000,
        before_scenario: 0,
        after_scenario: 0,
        before_step: 0,
        after_step: 0,
      },
      selectors: {
        css: {},
        xpath: {},
        filesPath: './tests/selectors/',
        files: [],
        offset: 60,
        breakpoints: {
          xs:   { width: 375,  height: 667  },
          sm:   { width: 576,  height: 800  },
          md:   { width: 768,  height: 1024 },
          lg:   { width: 992,  height: 768  },
          xl:   { width: 1200, height: 900, default: true },
          xxl:  { width: 1400, height: 900  },
          xxxl: { width: 1920, height: 1080 },
        },
      },
      screenshot: {
        dir: './screenshots',
        purge: false,
        onFailed: true,
        onEveryStep: false,
        alwaysFullscreen: false,
        failedPrefix: 'failed_',
        filenamePattern: '{datetime}.{feature_file}.feature_{step_line}.{ext}',
        filenamePatternFailed: '{failed_prefix}{datetime}.{feature_file}.feature_{step_line}.{ext}',
        infoTypes: '',
      },
    },
  },
};
