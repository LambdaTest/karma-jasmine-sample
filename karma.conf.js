// Karma configuration file, see link for more information
// https://karma-runner.github.io/latest/config/configuration-file.html

const LambdaTunnel = require('@lambdatest/node-tunnel');

const user = process.env.LT_USERNAME;
const accessKey = process.env.LT_ACCESS_KEY;

// Records each remote session's result, then on exit marks it passed/failed on the dashboard and stops the tunnel.
function lambdatestFramework(emitter, launcher, tunnel) {
  const sessions = {};

  emitter.on('browser_complete', (browser) => {
    const sessionId = launcher.getBrowserById(browser.id).browser.sessionID;
    const result = browser.lastResult;
    sessions[sessionId] = result.failed || result.error || result.disconnected ? 'failed' : 'passed';
  });

  emitter.on('exit', async (done) => {
    const auth = 'Basic ' + Buffer.from(user + ':' + accessKey).toString('base64');
    await Promise.all(Object.entries(sessions).map(([id, status]) =>
      fetch('https://api.lambdatest.com/automation/api/v1/sessions/' + id, {
        method: 'PATCH',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status_ind: status })
      }).catch((err) => console.error('Could not set status of session ' + id + ': ' + err.message))
    ));
    await tunnel.stop().catch((err) => console.error('Could not stop the tunnel: ' + err.message));
    done();
  });
}
lambdatestFramework.$inject = ['emitter', 'launcher', 'lambdatestTunnel'];

module.exports = async function (config) {
  if (!user || !accessKey) {
    throw new Error('Set LT_USERNAME and LT_ACCESS_KEY before running the tests.');
  }

  // The remote browser reaches the Karma server on this machine through this tunnel.
  const tunnel = new LambdaTunnel();
  const tunnelName = 'karma-jasmine-' + Date.now();
  console.log('Starting LambdaTest tunnel ' + tunnelName + ' ...');
  await tunnel.start({ user: user, key: accessKey, tunnelName: tunnelName });
  console.log('Tunnel started.');

  config.set({
    hostname: 'localhost.lambdatest.com', // hostname, where karma web server will run
    port: 9876,
    basePath: './',
    frameworks: ['jasmine', 'lambdatest'],
    plugins: [
      'karma-jasmine',
      'karma-webdriver-launcher',
      'karma-mocha-reporter',
      {
        lambdatestTunnel: ['value', tunnel],
        'framework:lambdatest': ['factory', lambdatestFramework]
      }
    ],
    client: {
      clearContext: false
    },
    files: [
      'test/*.js',
      'src/*.js'
    ],
    captureTimeout: 600000,
    retryLimit: 1,
    browserDisconnectTimeout: 90000,
    browserDisconnectTolerance: 1,
    browserNoActivityTimeout: 90000,
    reporters: ['mocha'],
    colors: true,
    concurrency: 1,
    logLevel: config.LOG_INFO,
    browsers: ['Win11_chrome_latest'],
    customLaunchers: {
      Win11_chrome_latest: {
        base: 'WebDriver',
        config: {
          hostname: 'hub.lambdatest.com',
          port: 80
        },
        browserName: 'chrome',
        platform: 'Windows 11',
        version: 'latest',
        build: 'Jasmine Unit Test Demo',
        name: 'Karma jasmine Sample',
        tunnel: true,
        tunnelName: tunnelName,
        video: true, // capture video for your test
        visual: true, // capture screenshots on each step
        network: true, // capture network logs for your test
        console: true, // capture browser console logs
        user: user,
        accessKey: accessKey,
        pseudoActivityInterval: 15000 // heartbeat so the session does not time out
      }
    },
    singleRun: true,
    autoWatch: false
  });
};
