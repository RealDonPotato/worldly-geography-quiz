const TOTAL_SECONDS = 900;
const svgNS = 'http://www.w3.org/2000/svg';
const mapGroup = document.getElementById('countries');
const labelsGroup = document.getElementById('labels');
const europeGroup = document.getElementById('europeCountries');
const oceaniaGroup = document.getElementById('oceaniaCountries');
const europeLabelsGroup = document.getElementById('europeLabels');
const oceaniaLabelsGroup = document.getElementById('oceaniaLabels');
const input = document.getElementById('guessInput');
const form = document.getElementById('guessForm');
const submit = document.getElementById('submitButton');
const guessed = new Set();
const byAnswer = new Map();
const fuzzyAnswers = [];
const playableCodes = new Set(('AFG ALB DZA AND AGO ATG ARG ARM AUS AUT AZE BHS BHR BGD BRB BLR BEL BLZ BEN BTN BOL BIH BWA BRA BRN BGR BFA BDI CPV KHM CMR CAN CAF TCD CHL CHN COL COM COD COG CRI CIV HRV CUB CYP CZE DNK DJI DMA DOM ECU EGY SLV GNQ ERI EST SWZ ETH FJI FIN FRA GAB GMB GEO DEU GHA GRC GRD GTM GIN GNB GUY HTI HND HUN ISL IND IDN IRN IRQ IRL ISR ITA JAM JPN JOR KAZ KEN KIR PRK KOR KWT KGZ LAO LVA LBN LSO LBR LBY LIE LTU LUX MDG MWI MYS MDV MLI MLT MHL MRT MUS MEX FSM MDA MCO MNG MNE MAR MOZ MMR NAM NRU NPL NLD NZL NIC NER NGA MKD NOR OMN PAK PLW PAN PNG PRY PER PHL POL PRT QAT ROU RUS RWA KNA LCA VCT WSM SMR STP SAU SEN SRB SYC SLE SGP SVK SVN SLB SOM ZAF SSD ESP LKA SDN SUR SWE CHE SYR TJK TZA THA TLS TGO TON TTO TUN TUR TKM TUV UGA UKR ARE GBR USA URY UZB VUT VAT VEN VNM YEM ZMB ZWE PSE TWN').split(' '));
let features = [];
let running = false;
let remaining = TOTAL_SECONDS;
let clock = null;

const aliasesByCode = {
  USA: ['United States', 'US', 'America'],
  GBR: ['UK', 'Britain', 'Great Britain', 'England', 'Scotland', 'Wales'],
  ARE: ['UAE'], COD: ['DR Congo', 'DRC', 'Congo Kinshasa'],
  COG: ['Congo Brazzaville'], KOR: ['Republic of Korea'],
  PRK: ['DPRK', 'Democratic People’s Republic of Korea'],
  CIV: ['Côte d’Ivoire', 'Cote d’Ivoire'], TZA: ['Tanzania'],
  BOL: ['Bolivia'], MDA: ['Moldova'], LAO: ['Laos'], BRN: ['Brunei'],
  CZE: ['Czech Republic'], SWZ: ['Swaziland'], MKD: ['Macedonia'],
  MMR: ['Burma'], CPV: ['Cape Verde'], TLS: ['East Timor'], TUR: ['Türkiye'],
  PSE: ['State of Palestine'], VAT: ['Vatican City', 'Holy See'],
  TWN: ['Taiwan'], BHS: ['Bahamas'], GMB: ['The Gambia', 'Gambia'],
  BIH: ['Bosnia'],
  STP: ['Sao Tome', 'Soa Tome'],
  KNA: ['St Kitts and Nevis', 'Saint Kitts', 'St Kitts'], LCA: ['St Lucia'], VCT: ['St Vincent', 'Saint Vincent'],
  ATG: ['Antigua'], DOM: ['Dominican Rep'], CAF: ['CAR'], GNQ: ['Eq Guinea'],
  FSM: ['Micronesia'], PNG: ['PNG'], NZL: ['NZ']
};

function norm(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
function normalizedLongitude(longitude) { return ((longitude + 540) % 360) - 180; }
function naturalEarthPoint(coord, centralMeridian = 0) {
  const longitude = centralMeridian === 0 ? coord[0] : normalizedLongitude(coord[0] - centralMeridian);
  const lambda = longitude * Math.PI / 180;
  const phi = Math.max(-89.999, Math.min(89.999, coord[1])) * Math.PI / 180;
  const phi2 = phi * phi, phi4 = phi2 * phi2;
  const x = lambda * (0.8707 - 0.131979 * phi2 + phi4 * (-0.013791 + phi2 * (0.003971 * phi2 - 0.001529 * phi4)));
  const y = phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4)));
  return [x, y];
}
function project(coord) {
  const [x, y] = naturalEarthPoint(coord);
  const scale = 210;
  return [600 + x * scale, 310 - y * scale];
}
function pathFromGeometry(geometry, projector = project) {
  let d = '';
  const line = coords => {
    if (!coords?.length) return;
    let p = projector(coords[0]); d += `M${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    for (let i = 1; i < coords.length; i++) { const q = projector(coords[i]); d += `L${q[0].toFixed(2)},${q[1].toFixed(2)}`; }
    d += 'Z';
  };
  const polygon = rings => rings.forEach(line);
  if (geometry.type === 'Polygon') polygon(geometry.coordinates);
  else if (geometry.type === 'MultiPolygon') geometry.coordinates.forEach(polygon);
  return d;
}
function labelPoint(feature) {
  const pts = [];
  const walk = c => { if (typeof c[0] === 'number') pts.push(c); else c.forEach(walk); };
  walk(feature.geometry.coordinates);
  if (!pts.length) return [0, 0];
  let sinLon = 0, cosLon = 0, sy = 0, n = 0; const stride = Math.max(1, Math.floor(pts.length / 500));
  for (let i = 0; i < pts.length; i += stride) {
    const radians = pts[i][0] * Math.PI / 180;
    sinLon += Math.sin(radians); cosLon += Math.cos(radians); sy += pts[i][1]; n++;
  }
  return [Math.atan2(sinLon, cosLon) * 180 / Math.PI, sy / n];
}
const regions = {
  europe: { centerLon: 17, lonSpan: 68, minLat: 35, maxLat: 72, width: 720, height: 440 },
  oceania: { centerLon: 179, lonSpan: 82, minLat: -50, maxLat: 5, width: 720, height: 440 }
};
let europeProjector;
let oceaniaProjector;
function coordinateInRegion(coord, region) {
  return Math.abs(normalizedLongitude(coord[0] - region.centerLon)) <= region.lonSpan / 2 && coord[1] >= region.minLat && coord[1] <= region.maxLat;
}
function makeRegionProjector(region) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i <= 24; i++) {
    const longitude = region.centerLon - region.lonSpan / 2 + region.lonSpan * i / 24;
    const latitude = region.minLat + (region.maxLat - region.minLat) * i / 24;
    for (const lat of [region.minLat, region.maxLat, latitude]) {
      const [x, y] = naturalEarthPoint([longitude, lat], region.centerLon);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    for (const lon of [region.centerLon - region.lonSpan / 2, region.centerLon + region.lonSpan / 2]) {
      const [x, y] = naturalEarthPoint([lon, latitude], region.centerLon);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  const padding = 18, usableWidth = region.width - padding * 2, usableHeight = region.height - padding * 2;
  const scale = Math.min(usableWidth / (maxX - minX), usableHeight / (maxY - minY));
  const offsetX = (region.width - (maxX - minX) * scale) / 2;
  const offsetY = (region.height - (maxY - minY) * scale) / 2;
  return coord => {
    const [x, y] = naturalEarthPoint(coord, region.centerLon);
    return [offsetX + (x - minX) * scale, region.height - offsetY - (y - minY) * scale];
  };
}
function featureTouchesRegion(feature, region) {
  let found = false;
  const walk = coordinates => {
    if (found) return;
    if (typeof coordinates[0] === 'number') {
      const longitude = normalizedLongitude(coordinates[0] - region.centerLon);
      found = Math.abs(longitude) <= region.lonSpan / 2 && coordinates[1] >= region.minLat && coordinates[1] <= region.maxLat;
    } else coordinates.forEach(walk);
  };
  walk(feature.geometry.coordinates);
  return found;
}
function drawLayer(group, projector, region = null) {
  group.innerHTML = '';
  features.forEach((feature, index) => {
    if (region && !featureTouchesRegion(feature, region)) return;
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', pathFromGeometry(feature.geometry, projector));
    path.setAttribute('class', feature.playable ? 'country' : 'country non-playable');
    path.dataset.countryIndex = index;
    path.setAttribute('aria-label', feature.properties.name);
    group.appendChild(path);
  });
}
function drawMap(data) {
  byAnswer.clear(); fuzzyAnswers.length = 0;
  features = data.features.filter(f => f.geometry && f.properties?.name);
  features.forEach(f => {
    const name = f.properties.name;
    const code = f.properties['ISO3166-1-Alpha-3'];
    f.playable = playableCodes.has(code) || name === 'Kosovo';
    f.labelCoord = labelPoint(f);
    const point = project(f.labelCoord); f._label = { x: point[0], y: point[1] };
    if (!f.playable) return;
    const key = norm(name); byAnswer.set(key, f); fuzzyAnswers.push({ key, feature: f });
    for (const abbreviation of [code, f.properties['ISO3166-1-Alpha-2'], ...(aliasesByCode[code] || [])].filter(Boolean)) {
      const answer = norm(abbreviation);
      byAnswer.set(answer, f);
      if (answer.length > 3) fuzzyAnswers.push({ key: answer, feature: f });
    }
  });
  drawLayer(mapGroup, project);
  europeProjector = makeRegionProjector(regions.europe);
  oceaniaProjector = makeRegionProjector(regions.oceania);
  drawLayer(europeGroup, europeProjector, regions.europe);
  drawLayer(oceaniaGroup, oceaniaProjector, regions.oceania);
  document.getElementById('score').innerHTML = `0 <small>/ ${answerCount()}</small>`;
  document.getElementById('loading').hidden = true; updateProgress();
}
function answerCount() { return features.filter(f => f.playable).length; }
function updateProgress() {
  document.getElementById('score').innerHTML = `${guessed.size} <small>/ ${answerCount()}</small>`;
  document.getElementById('progressText').textContent = features.length ? `${answerCount() - guessed.size} countries left` : '';
}
function showFeedback(text, kind = '') { const el = document.getElementById('feedback'); el.textContent = text; el.className = kind; }
function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let prevPrev = null;
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && prevPrev && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prevPrev[j - 2] + 1);
    }
    prevPrev = prev;
    prev = row;
  }
  return prev[b.length];
}
function resolveAnswer(key) {
  if (byAnswer.has(key)) return { feature: byAnswer.get(key), corrected: false };
  if (key.length < 4) return null;
  const threshold = key.length >= 9 ? 2 : 1;
  let best = threshold + 1, matches = new Set();
  for (const answer of fuzzyAnswers) {
    if (Math.abs(answer.key.length - key.length) > threshold) continue;
    const distance = editDistance(key, answer.key);
    if (distance < best) { best = distance; matches = new Set([answer.feature]); }
    else if (distance === best) matches.add(answer.feature);
  }
  if (best > threshold || matches.size !== 1) return null;
  return { feature: [...matches][0], corrected: true };
}
function guess(raw) {
  const key = norm(raw); if (!key) return;
  const result = resolveAnswer(key);
  if (!result) { showFeedback('Not quite — try another country name.', 'bad'); return; }
  const f = result.feature, i = features.indexOf(f);
  if (guessed.has(i)) { showFeedback(`${f.properties.name} is already on the map.`); return; }
  guessed.add(i);
  document.querySelectorAll(`[data-country-index="${i}"]`).forEach(path => path.classList.add('guessed'));
  addCountryLabel(labelsGroup, f, f._label, 13);
  if (coordinateInRegion(f.labelCoord, regions.europe)) addCountryLabel(europeLabelsGroup, f, pointObject(europeProjector(f.labelCoord)), 16);
  if (coordinateInRegion(f.labelCoord, regions.oceania)) addCountryLabel(oceaniaLabelsGroup, f, pointObject(oceaniaProjector(f.labelCoord)), 16);
  showFeedback(result.corrected ? `Corrected to ${f.properties.name} — it’s on the map!` : `That’s it — ${f.properties.name} is on the map!`, 'good'); updateProgress(); input.value = '';
  if (guessed.size === answerCount()) finish(true);
}
function pointObject([x, y]) { return { x, y }; }
function addCountryLabel(group, feature, point, size) {
  const text = document.createElementNS(svgNS, 'text');
  text.setAttribute('x', point.x); text.setAttribute('y', point.y); text.setAttribute('class', 'country-label');
  text.textContent = feature.properties.name;
  text.setAttribute('font-size', feature.properties.name.length > 14 ? String(size - 2) : String(size));
  group.appendChild(text);
}
function formatTime(s) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function selectedMode() { return document.querySelector('input[name="gameMode"]:checked').value; }
function updateTimer() {
  const timed = selectedMode() === 'timed';
  document.getElementById('timerLabel').textContent = timed ? 'TIME LEFT' : 'PRACTICE';
  document.getElementById('timer').textContent = timed ? formatTime(remaining) : '∞';
  document.getElementById('timer').classList.toggle('urgent', timed && remaining <= 60);
}
function start() {
  if (running) return; running = true;
  document.getElementById('startButton').textContent = 'Game in progress'; document.getElementById('startButton').disabled = true;
  document.querySelectorAll('input[name="gameMode"]').forEach(radio => { radio.disabled = true; });
  input.disabled = false; submit.disabled = false; input.focus(); showFeedback('You’ve got this. Start typing!');
  if (selectedMode() === 'timed') clock = setInterval(() => { remaining--; updateTimer(); if (remaining <= 0) finish(false); }, 1000);
}
function finish(won) {
  running = false; clearInterval(clock); input.disabled = true; submit.disabled = true;
  document.querySelector('.result-kicker').textContent = won ? 'ALL COUNTRIES FOUND' : 'TIME’S UP';
  document.getElementById('resultTitle').textContent = won ? 'Every country found!' : 'Nice work.';
  document.getElementById('resultText').textContent = `You named ${guessed.size} of ${answerCount()} countries.`;
  document.getElementById('finishOverlay').hidden = false;
}
function reset() {
  clearInterval(clock); running = false; remaining = TOTAL_SECONDS; guessed.clear(); mapGroup.innerHTML = ''; labelsGroup.innerHTML = ''; europeGroup.innerHTML = ''; oceaniaGroup.innerHTML = ''; europeLabelsGroup.innerHTML = ''; oceaniaLabelsGroup.innerHTML = ''; byAnswer.clear(); fuzzyAnswers.length = 0;
  document.getElementById('finishOverlay').hidden = true;
  document.getElementById('startButton').innerHTML = 'Start game <span aria-hidden="true">↗</span>'; document.getElementById('startButton').disabled = false;
  document.querySelectorAll('input[name="gameMode"]').forEach(radio => { radio.disabled = false; });
  input.value = ''; input.disabled = true; submit.disabled = true; showFeedback('Press “Start game” when you’re ready.'); updateTimer();
  if (window._countryData) drawMap(window._countryData);
}
form.addEventListener('submit', e => { e.preventDefault(); if (running) guess(input.value); });
document.getElementById('startButton').addEventListener('click', start);
document.getElementById('resetButton').addEventListener('click', reset);
document.getElementById('playAgain').addEventListener('click', reset);
document.querySelectorAll('input[name="gameMode"]').forEach(radio => radio.addEventListener('change', updateTimer));
updateTimer();
fetch('countries.geojson').then(r => { if (!r.ok) throw new Error('Could not load country map'); return r.json(); })
  .then(data => { window._countryData = data; drawMap(data); })
  .catch(() => { document.getElementById('loading').textContent = 'Map data could not load. Please reload the page.'; showFeedback('The country map could not be loaded.', 'bad'); });
