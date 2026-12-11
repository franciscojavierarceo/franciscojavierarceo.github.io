const predictionForm = document.querySelector('#prediction-form');
const predictionFeedback = document.querySelector('#prediction-feedback');
const recordedAnswer = document.querySelector('#recorded-answer');
const predictionReasons = {
  result: 'The result alone would omit the earlier context and the assistant call that its call_id refers to.',
  replay: 'Correct. Codex replayed earlier items and appended the test result with the same call_id as the assistant call.',
  pointer: 'This response used store:false. The next request could not recover its history from a saved response ID.',
  'wrong-id': 'The call_id joins the shell result to the exact assistant call. Changing it would break that link.',
};

predictionForm.addEventListener('submit', event => {
  event.preventDefault();
  const choice = new FormData(predictionForm).get('prediction');
  if (!Object.hasOwn(predictionReasons, choice)) return;
  predictionFeedback.textContent = predictionReasons[choice];
  recordedAnswer.hidden = false;
});

const form = document.querySelector('#lab-form');
const statusLine = document.querySelector('#run-status');
const errorLine = document.querySelector('#error');
const evidence = document.querySelector('#evidence');
const roundSummary = document.querySelector('#round-summary');
const startButton = document.querySelector('#start');
const continueButton = document.querySelector('#continue');
const resetButton = document.querySelector('#reset');
const checkButton = document.querySelector('#check');
const modeHelp = document.querySelector('#mode-help');
const localSetup = document.querySelector('#local-setup');
const hasLocalOrigin = location.protocol === 'http:' && location.hostname === '127.0.0.1';
const fieldsets = [...form.querySelectorAll('fieldset')];
const cents = new Intl.NumberFormat('en-US');
const dollars = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});

let server = null;
let run = null;
let completed = false;
let needsReset = false;
let busy = false;

function announce(message, state) {
  statusLine.dataset.state = state;
  statusLine.textContent = message;
}

function showError(message) {
  errorLine.textContent = message;
  errorLine.hidden = !message;
}

function updateControls() {
  const canStart = server?.ready && !run;
  const canContinue = Boolean(run) && !completed && !needsReset;
  startButton.disabled = busy || !canStart;
  continueButton.disabled = busy || !canContinue;
  startButton.classList.toggle('primary', !run);
  continueButton.classList.toggle('primary', canContinue);
  resetButton.hidden = !run;
  resetButton.disabled = busy;
  checkButton.hidden = !hasLocalOrigin || busy || Boolean(server?.ready);
  localSetup.hidden = Boolean(server?.ready);
  for (const fieldset of fieldsets) fieldset.disabled = !hasLocalOrigin || busy || Boolean(run);
  evidence.setAttribute('aria-busy', String(busy));
}

function readyMessage() {
  return server?.model ? `Ready on ${server.model}.` : 'Ready for a lookup.';
}

async function callLab(path, payload) {
  if (!hasLocalOrigin) {
    throw new Error('Open the lab from the local server URL to run the demo.');
  }
  const options = {cache: 'no-store', signal: AbortSignal.timeout(60_000)};
  if (payload !== undefined) {
    options.method = 'POST';
    options.headers = {'Content-Type': 'application/json'};
    options.body = JSON.stringify(payload);
  }
  let response;
  try {
    response = await fetch(`/lab/${path}`, options);
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('The local server took too long to respond.');
    throw new Error('The local lab server is unavailable.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'The local lab server could not finish this step.');
  if (!data || typeof data !== 'object') throw new Error('The lab server sent an unreadable response.');
  return data;
}

function setLane(lane, value, description) {
  const placeholder = document.querySelector(`#${lane}-placeholder`);
  const block = document.querySelector(`#${lane}-code`);
  const hasExcerpt = value != null;
  placeholder.textContent = description;
  placeholder.hidden = hasExcerpt;
  block.hidden = !hasExcerpt;
  block.querySelector('code').textContent = !hasExcerpt ? '' : typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  block.scrollTop = 0;
}

function showEvidence(data) {
  setLane('client', data.client, 'Client request and tool result.');
  setLane('gateway', data.gateway, 'Response state and output items.');
  setLane('engine', data.engine, 'Upstream evidence appears here when the local tap observes this call.');
  const call = data.gateway.output.find(item => item.type === 'function_call');
  const result = Array.isArray(data.client.input)
    ? data.client.input.find(item => item.type === 'function_call_output')
    : undefined;
  if (call || result) {
    const continuation = data.client.previous_response_id
      ? 'Saved response ID + matching tool result'
      : 'Earlier input + call + matching tool result';
    document.querySelector('#round-step').textContent = call ? 'Model requested ' + call.name : continuation;
    document.querySelector('#round-call-id').textContent = (call || result).call_id;
    roundSummary.hidden = false;
  }
}

async function checkServer() {
  busy = true;
  showError('');
  announce('Checking the local server…', 'checking');
  updateControls();
  try {
    server = await callLab('status');
    announce(server.ready ? readyMessage() : server.message || 'Local server unavailable.', server.ready ? 'ready' : 'offline');
  } catch (error) {
    server = null;
    announce('Local server unavailable.', 'offline');
    showError(error.message);
  } finally {
    busy = false;
    updateControls();
  }
}

form.addEventListener('change', () => {
  modeHelp.textContent = form.elements.mode.value === 'stored'
    ? 'Send the previous response ID with the lookup result.'
    : 'Replay the earlier input and call, then append the matching tool result with store:false.';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || run || !server?.ready) return;
  const selection = Object.fromEntries(new FormData(form));
  busy = true;
  showError('');
  announce('Asking the model for a lookup…', 'busy');
  updateControls();
  try {
    const response = await callLab('start', selection);
    if (typeof response.run !== 'string' || !response.run) throw new Error('The server returned no run ID.');
    run = response.run;
    showEvidence(response);
    announce(response.message || 'Lookup requested. Send the tool result to continue.', 'waiting');
  } catch (error) {
    announce('Lookup could not start.', 'error');
    showError(error.message);
  } finally {
    busy = false;
    updateControls();
  }
});

continueButton.addEventListener('click', async () => {
  if (busy || !run || completed || needsReset) return;
  busy = true;
  showError('');
  announce('Sending the lookup result…', 'busy');
  updateControls();
  try {
    const response = await callLab('continue', {run});
    if (!Number.isInteger(response.answer)) throw new Error('The model response did not include a verified amount in cents.');
    showEvidence(response);
    completed = true;
    const formatted = `${cents.format(response.answer)} cents (${dollars.format(response.answer / 100)})`;
    announce(`Verified ${formatted}.`, 'complete');
  } catch (error) {
    needsReset = true;
    announce('Reset to start another lookup.', 'error');
    showError(error.message);
  } finally {
    busy = false;
    updateControls();
  }
});

resetButton.addEventListener('click', () => {
  if (busy) return;
  run = null;
  completed = false;
  needsReset = false;
  roundSummary.hidden = true;
  setLane('client', null, 'Client request and tool result.');
  setLane('gateway', null, 'Response state and output items.');
  setLane('engine', null, 'Model execution evidence.');
  showError('');
  announce(readyMessage(), 'ready');
  updateControls();
  startButton.focus();
});

checkButton.addEventListener('click', checkServer);
window.addEventListener('hashchange', () => {
  if (hasLocalOrigin && location.hash === '#live' && !server?.ready && !busy) checkServer();
});
if (hasLocalOrigin && location.hash !== '#recorded') checkServer();
else updateControls();
