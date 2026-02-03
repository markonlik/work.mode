const scenarioListEl = document.getElementById('scenarioList');
const scenarioTitleEl = document.getElementById('scenarioTitle');
const scenarioNameEl = document.getElementById('scenarioName');
const openAppsEl = document.getElementById('openApps');
const whitelistEl = document.getElementById('whitelist');
const addScenarioBtn = document.getElementById('addScenario');
const deleteScenarioBtn = document.getElementById('deleteScenario');
const runScenarioBtn = document.getElementById('runScenario');
const closeAllBtn = document.getElementById('closeAll');

let config = null;
let activeScenarioId = null;

function lineListToArray(value) {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function arrayToLineList(list) {
  return (list || []).join('\n');
}

function setActiveScenario(id) {
  activeScenarioId = id;
  const scenario = config.scenarios.find((item) => item.id === id);
  if (!scenario) return;

  scenarioTitleEl.textContent = scenario.name;
  scenarioNameEl.value = scenario.name;
  openAppsEl.value = arrayToLineList(scenario.openApps);
  whitelistEl.value = arrayToLineList(scenario.whitelist);

  renderScenarioList();
}

function renderScenarioList() {
  scenarioListEl.innerHTML = '';
  config.scenarios.forEach((scenario) => {
    const item = document.createElement('div');
    item.className = 'scenario-item' + (scenario.id === activeScenarioId ? ' active' : '');
    item.innerHTML = `
      <span>${scenario.name}</span>
      <span class="meta">${scenario.openApps?.length || 0} apps</span>
    `;
    item.addEventListener('click', () => setActiveScenario(scenario.id));
    scenarioListEl.appendChild(item);
  });
}

function updateScenarioFromForm() {
  const scenario = config.scenarios.find((item) => item.id === activeScenarioId);
  if (!scenario) return;

  scenario.name = scenarioNameEl.value.trim() || 'Scenario';
  scenario.openApps = lineListToArray(openAppsEl.value);
  scenario.whitelist = lineListToArray(whitelistEl.value);
  scenarioTitleEl.textContent = scenario.name;
}

function saveConfig() {
  updateScenarioFromForm();
  config.selectedScenarioId = activeScenarioId;
  return window.workmode.saveConfig(config);
}

function createScenario() {
  const id = `scenario-${Date.now()}`;
  const scenario = {
    id,
    name: 'Новый сценарий',
    openApps: [],
    whitelist: []
  };
  config.scenarios.push(scenario);
  setActiveScenario(id);
  saveConfig();
}

function deleteScenario() {
  if (config.scenarios.length <= 1) return;
  const index = config.scenarios.findIndex((item) => item.id === activeScenarioId);
  if (index < 0) return;
  config.scenarios.splice(index, 1);
  const nextScenario = config.scenarios[Math.max(0, index - 1)];
  setActiveScenario(nextScenario.id);
  saveConfig();
}

async function init() {
  config = await window.workmode.getConfig();
  if (!config || !config.scenarios.length) return;
  setActiveScenario(config.selectedScenarioId || config.scenarios[0].id);
}

scenarioNameEl.addEventListener('input', () => {
  updateScenarioFromForm();
  renderScenarioList();
});

openAppsEl.addEventListener('input', () => {
  updateScenarioFromForm();
  renderScenarioList();
});

whitelistEl.addEventListener('input', () => {
  updateScenarioFromForm();
});

addScenarioBtn.addEventListener('click', createScenario);

deleteScenarioBtn.addEventListener('click', deleteScenario);

runScenarioBtn.addEventListener('click', async () => {
  updateScenarioFromForm();
  await saveConfig();
  const scenario = config.scenarios.find((item) => item.id === activeScenarioId);
  await window.workmode.runScenario(scenario);
});

closeAllBtn.addEventListener('click', async () => {
  updateScenarioFromForm();
  await saveConfig();
  const scenario = config.scenarios.find((item) => item.id === activeScenarioId);
  await window.workmode.closeAllExcept(scenario);
});

init();
