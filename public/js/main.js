// Application bootstrap — wires all modules together.

import * as darkMode    from './darkMode.js';
import * as banner      from './banner.js';
import * as providerCard from './providerCard.js';
import * as maintenance from './maintenance.js';
import * as history     from './history.js';
import * as currentIncidents from './currentIncidents.js';
import * as settings    from './settings.js';
import * as push        from './push.js';
import * as countdown   from './countdown.js';
import * as thisIsFine  from './thisIsFine.js';
import * as sources     from './sources.js';
import { fetchStatus }  from './api.js';
import { showToast }    from './ui.js';

const POLL_INTERVAL = 60; // seconds

async function refresh() {
  try {
    const data = await fetchStatus();
    banner.render(data);
    providerCard.renderAll(data.providers);
    currentIncidents.render(data);
    maintenance.render(data.providers);
  } catch (err) {
    showToast('Could not fetch status: ' + err.message, 'error');
  }
}

// After an incident is hidden/unhidden, refresh health, current and resolved lists.
document.addEventListener('incidents-changed', () => {
  refresh();
  history.reload();
});

document.addEventListener('this-is-fine-changed', refresh);

async function boot() {
  darkMode.init();
  settings.init();
  thisIsFine.initToggle();
  await push.registerSW();
  await refresh();
  history.init();
  sources.render();
  countdown.start(POLL_INTERVAL, refresh);
}

boot();
