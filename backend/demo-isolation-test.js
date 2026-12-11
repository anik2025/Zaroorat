const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');

const SERVER = path.join(__dirname, 'server.js');

function disposableWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-isolation-'));
  const demoDir = path.join(root, 'database', 'demo');
  fs.mkdirSync(demoDir, { recursive: true });
  return {
    root,
    db: path.join(demoDir, 'kotamitra.db'),
    data: path.join(demoDir, 'businesses.json'),
    sessions: path.join(demoDir, 'sessions.json')
  };
}

function baseEnv(workspace, overrides = {}) {
  return {
    ...process.env,
    NODE_ENV: 'test',
    KOTAMITRA_TEST_ROOT: workspace.root,
    ...overrides,
    PORT: String(overrides.PORT || 0)
  };
}

function spawnServer(workspace, overrides = {}) {
  return spawn(process.execPath, [SERVER], {
    env: baseEnv(workspace, overrides),
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function collectOutput(child) {
  let output = '';
  child.stdout.on('data', chunk => { output += chunk.toString(); });
  child.stderr.on('data', chunk => { output += chunk.toString(); });
  return () => output;
}

function waitForOutput(child, pattern, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    let output = '';
    const onData = chunk => {
      output += chunk.toString();
      if (pattern.test(output)) {
        cleanup();
        resolve(output);
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for server startup. Output: ${output}`));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      child.stdout.off('data', onData);
      child.stderr.off('data', onData);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('error', error => { cleanup(); reject(error); });
    child.once('exit', code => {
      if (code !== null) {
        cleanup();
        reject(new Error(`Server exited before startup with code ${code}. Output: ${output}`));
      }
    });
  });
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      child.kill();
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

function getHealth(port) {
  return new Promise((resolve, reject) => {
    const request = http.get(`http://127.0.0.1:${port}/api/health`, response => {
      response.resume();
      response.once('end', () => resolve(response.statusCode));
    });
    request.once('error', reject);
  });
}

async function runChildScenario(name, workspace, env, expectedCode, expectedMessage) {
  let child;
  try {
    child = spawnServer(workspace, { ...env, TEST_EXIT_ON_STARTUP: 'true' });
    const outputPromise = new Promise(resolve => {
      let output = '';
      child.stdout.on('data', chunk => { output += chunk.toString(); });
      child.stderr.on('data', chunk => { output += chunk.toString(); });
      child.once('close', code => resolve({ code, output }));
    });
    const result = await outputPromise;
    if (result.code !== expectedCode) throw new Error(`${name}: expected exit ${expectedCode}, got ${result.code}. ${result.output}`);
    if (expectedMessage && !result.output.includes(expectedMessage)) throw new Error(`${name}: expected ${expectedMessage}. ${result.output}`);
  } finally {
    await stopServer(child);
    fs.rmSync(workspace.root, { recursive: true, force: true });
  }
  console.log(`✓ ${name}`);
}

async function validHealthScenario() {
  const workspace = disposableWorkspace();
  let child;
  try {
    child = spawnServer(workspace, {
      KOTAMITRA_DEMO_MODE: 'true',
      KOTAMITRA_DB_PATH: workspace.db,
      KOTAMITRA_DATA_FILE: workspace.data,
      KOTAMITRA_DEMO_DATA_FILE: workspace.data,
      KOTAMITRA_SESSIONS_FILE: workspace.sessions,
      KOTAMITRA_DB_BACKEND: 'sqlite',
      PORT: 0
    });
    const outputPromise = waitForOutput(child, /KotaMitra backend running at http:\/\/127\.0\.0\.1:(\d+)/);
    const output = await outputPromise;
    const match = output.match(/127\.0\.0\.1:(\d+)/);
    const status = await getHealth(Number(match[1]));
    if (status !== 200) throw new Error(`Valid demo health expected 200, got ${status}`);
  } finally {
    await stopServer(child);
    fs.rmSync(workspace.root, { recursive: true, force: true });
  }
  console.log('✓ Valid demo startup and GET /api/health = 200');
}

async function symlinkScenario() {
  const workspace = disposableWorkspace();
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kotamitra-outside-'));
  const outsideDb = path.join(outsideDir, 'outside.db');
  let created = false;
  try {
    fs.writeFileSync(outsideDb, 'not-a-real-database');
    try {
      fs.symlinkSync(outsideDb, workspace.db, 'file');
      created = true;
    } catch (error) {
      if (process.platform === 'win32' && ['EPERM', 'EACCES'].includes(error.code)) {
        console.log('⚠ Symlink scenario skipped: Windows denied symlink creation permissions.');
        return;
      }
      throw error;
    }
    if (!created) throw new Error('Symlink was not created');
    await runChildScenario('Symlink database rejection', workspace, {
      KOTAMITRA_DEMO_MODE: 'true',
      KOTAMITRA_DB_PATH: workspace.db,
      KOTAMITRA_DATA_FILE: workspace.data,
      KOTAMITRA_DEMO_DATA_FILE: workspace.data,
      KOTAMITRA_SESSIONS_FILE: workspace.sessions
    }, 1, 'FATAL: Demo mode database path must not be a symlink');
  } finally {
    fs.rmSync(outsideDir, { recursive: true, force: true });
    if (!created) fs.rmSync(workspace.root, { recursive: true, force: true });
  }
}

async function nonDemoDefaultScenario() {
  const workspace = disposableWorkspace();
  let child;
  try {
    child = spawnServer(workspace, {
      KOTAMITRA_DEMO_MODE: 'false',
      KOTAMITRA_DB_BACKEND: 'sqlite',
      PORT: 0
    });
    await waitForOutput(child, /KotaMitra backend running/);
    if (!fs.existsSync(path.join(workspace.root, 'database', 'data', 'kotamitra.db'))) {
      throw new Error('Non-demo default DB was not created under injected temporary root');
    }
  } finally {
    await stopServer(child);
    fs.rmSync(workspace.root, { recursive: true, force: true });
  }
  console.log('✓ Non-demo default DB resolved inside disposable injected root');
}

async function run() {
  const scenarios = [
    async () => {
      const workspace = disposableWorkspace();
      await runChildScenario('Production DB lexical rejection', workspace, {
        KOTAMITRA_DEMO_MODE: 'true',
        KOTAMITRA_DB_PATH: path.resolve(__dirname, '..', 'database', 'data', 'kotamitra.db'),
        KOTAMITRA_DATA_FILE: workspace.data,
        KOTAMITRA_SESSIONS_FILE: workspace.sessions
      }, 1, 'FATAL: Demo mode requires isolated database at database/demo/kotamitra.db');
    },
    async () => {
      const workspace = disposableWorkspace();
      await runChildScenario('Missing DB path rejection', workspace, {
        KOTAMITRA_DEMO_MODE: 'true',
        KOTAMITRA_DB_PATH: '',
        KOTAMITRA_DATA_FILE: workspace.data,
        KOTAMITRA_SESSIONS_FILE: workspace.sessions
      }, 1, 'FATAL: Demo mode requires an explicit KOTAMITRA_DB_PATH');
    },
    async () => {
      const workspace = disposableWorkspace();
      await runChildScenario('Traversal DB path rejection', workspace, {
        KOTAMITRA_DEMO_MODE: 'true',
        KOTAMITRA_DB_PATH: `${workspace.root}${path.sep}database${path.sep}demo${path.sep}..${path.sep}..${path.sep}escape.db`,
        KOTAMITRA_DATA_FILE: workspace.data,
        KOTAMITRA_SESSIONS_FILE: workspace.sessions
      }, 1, 'FATAL: Demo mode database path must not contain directory traversal sequences');
    },
    async () => {
      const workspace = disposableWorkspace();
      await runChildScenario('Production DATA_FILE rejection', workspace, {
        KOTAMITRA_DEMO_MODE: 'true',
        KOTAMITRA_DB_PATH: workspace.db,
        KOTAMITRA_DATA_FILE: path.resolve(__dirname, '..', 'database', 'data', 'businesses.json'),
        KOTAMITRA_SESSIONS_FILE: workspace.sessions
      }, 1, 'FATAL: Demo mode DATA_FILE must be database/demo/businesses.json');
    },
    async () => {
      const workspace = disposableWorkspace();
      await runChildScenario('Production SESSIONS_FILE rejection', workspace, {
        KOTAMITRA_DEMO_MODE: 'true',
        KOTAMITRA_DB_PATH: workspace.db,
        KOTAMITRA_DATA_FILE: workspace.data,
        KOTAMITRA_SESSIONS_FILE: path.resolve(__dirname, '..', 'database', 'data', 'sessions.json')
      }, 1, 'FATAL: Demo mode SESSIONS_FILE must be database/demo/sessions.json');
    },
    validHealthScenario,
    symlinkScenario,
    nonDemoDefaultScenario
  ];
  for (const scenario of scenarios) await scenario();
  console.log('All isolation tests passed!');
}

run().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
