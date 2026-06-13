// ─── Initialisation carte ───
let map = L.map('map').setView([46.603354, 1.888334], 6);
let currentLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '© OpenStreetMap'
}).addTo(map);

// ─── État global ───
let cityMarker = null;
let customMarkers = [];
let routeControl = null;
let currentCity = null;
let history = JSON.parse(localStorage.getItem('orbix_history') || '[]');

// ─── DOM ───
const searchInput = document.getElementById('searchInput');
const searchBtn   = document.getElementById('searchBtn');
const locateBtn   = document.getElementById('locateBtn');
const satelliteBtn = document.getElementById('satelliteBtn');
const roadBtn     = document.getElementById('roadBtn');
const clearBtn    = document.getElementById('clearBtn');
const reportBtn   = document.getElementById('reportBtn');
const routeFromInput = document.getElementById('routeFrom');
const routeToInput   = document.getElementById('routeTo');
const routeBtn    = document.getElementById('routeBtn');
const clearRouteBtn = document.getElementById('clearRouteBtn');
const routeInfo   = document.getElementById('routeInfo');
const historyList = document.getElementById('historyList');
const markerList  = document.getElementById('markerList');

// Info panel
const panelEmpty   = document.getElementById('infoPanelEmpty');
const panelContent = document.getElementById('infoPanelContent');
const panelLoading = document.getElementById('loadingIndicator');

// ─── Utilitaires panel ───
function showLoading() {
  panelEmpty.style.display = 'none';
  panelContent.style.display = 'none';
  panelLoading.style.display = 'flex';
}
function showContent() {
  panelEmpty.style.display = 'none';
  panelContent.style.display = 'flex';
  panelLoading.style.display = 'none';
}
function showEmpty() {
  panelEmpty.style.display = 'flex';
  panelContent.style.display = 'none';
  panelLoading.style.display = 'none';
}

// ─── Tabs ───
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
  });
});

// ─── Historique ───
function saveToHistory(city, lat, lng) {
  history = history.filter(h => h.city.toLowerCase() !== city.toLowerCase());
  history.unshift({ city, lat, lng });
  if (history.length > 8) history = history.slice(0, 8);
  localStorage.setItem('orbix_history', JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  if (history.length === 0) {
    historyList.innerHTML = '<p class="empty-hint">Aucune ville consultée.</p>';
    return;
  }
  historyList.innerHTML = history.map(h => `
    <div class="history-item" onclick="showCityInfo('${h.city}', ${h.lat}, ${h.lng})">
      <i class="fa fa-location-dot"></i> ${h.city}
    </div>
  `).join('');
}
renderHistory();

// ─── Icônes couleurs pour marqueurs ───
const markerColors = ['#2979ff','#00e5ff','#00c896','#ffb400','#ff3b5c','#b388ff','#ff7043'];
let colorIndex = 0;

function makeColorIcon(color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 28 36">
    <path d="M14 0C6.3 0 0 6.3 0 14c0 9.5 14 22 14 22S28 23.5 28 14C28 6.3 21.7 0 14 0z" fill="${color}"/>
    <circle cx="14" cy="14" r="6" fill="white" opacity="0.9"/>
  </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -36]
  });
}

// ─── Marqueur ville ───
function setCityMarker(lat, lng, label) {
  if (cityMarker) map.removeLayer(cityMarker);
  cityMarker = L.marker([lat, lng], { icon: makeColorIcon('#2979ff') })
    .addTo(map)
    .bindPopup(`<b>${label}</b>`)
    .openPopup();
}

// ─── Météo ───
async function getWeather(lat, lng) {
  const meteoDiv = document.getElementById('meteoContent');
  meteoDiv.innerHTML = '<div class="loader"></div>';
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true&hourly=relativehumidity_2m,windspeed_10m,apparent_temperature,precipitation_probability&timezone=auto&forecast_days=1`;
    const resp = await fetch(url);
    const data = await resp.json();
    const cw = data.current_weather;
    const hour = new Date(cw.time).getHours();
    const humidity = data.hourly.relativehumidity_2m[hour] ?? '--';
    const feelsLike = data.hourly.apparent_temperature[hour] ?? '--';
    const rainProb = data.hourly.precipitation_probability[hour] ?? '--';
    const windspeed = Math.round(cw.windspeed);
    const temp = Math.round(cw.temperature);

    const weatherIcons = {
      0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️',
      45: '🌫️', 48: '🌫️',
      51: '🌦️', 53: '🌦️', 55: '🌧️',
      61: '🌧️', 63: '🌧️', 65: '🌧️',
      71: '❄️', 73: '❄️', 75: '❄️',
      80: '🌦️', 81: '🌧️', 82: '⛈️',
      95: '⛈️', 96: '⛈️', 99: '⛈️'
    };

    const weatherDescs = {
      0: 'Ciel dégagé', 1: 'Peu nuageux', 2: 'Partiellement nuageux', 3: 'Couvert',
      45: 'Brouillard', 48: 'Brouillard givrant',
      51: 'Bruine légère', 53: 'Bruine modérée', 55: 'Bruine dense',
      61: 'Pluie légère', 63: 'Pluie modérée', 65: 'Pluie forte',
      71: 'Neige légère', 73: 'Neige modérée', 75: 'Neige forte',
      80: 'Averses légères', 81: 'Averses modérées', 82: 'Averses violentes',
      95: 'Orage', 96: 'Orage avec grêle', 99: 'Orage violent'
    };

    const icon = weatherIcons[cw.weathercode] || '🌡️';
    const desc = weatherDescs[cw.weathercode] || 'Inconnu';

    meteoDiv.innerHTML = `
      <div class="meteo-card">
        <div class="meteo-main">
          <div class="meteo-icon">${icon}</div>
          <div>
            <div class="meteo-temp">${temp}°C</div>
            <div class="meteo-desc">${desc}</div>
          </div>
        </div>
        <div class="meteo-grid">
          <div class="meteo-stat">
            <div class="label">🌡️ Ressenti</div>
            <div class="value">${feelsLike}°C</div>
          </div>
          <div class="meteo-stat">
            <div class="label">💧 Humidité</div>
            <div class="value">${humidity}%</div>
          </div>
          <div class="meteo-stat">
            <div class="label">💨 Vent</div>
            <div class="value">${windspeed} km/h</div>
          </div>
          <div class="meteo-stat">
            <div class="label">🌂 Pluie</div>
            <div class="value">${rainProb}%</div>
          </div>
        </div>
      </div>
      <p class="source-note">Source : Open-Meteo</p>
    `;
  } catch(e) {
    meteoDiv.innerHTML = '<p style="color:var(--text-muted); font-size:13px;">Impossible de charger la météo.</p>';
  }
}

// ─── Infos Wikidata / Wikipédia ───
async function getCityInfo(cityName) {
  try {
    const wikiResp = await fetch(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cityName)}`);
    const wiki = await wikiResp.json();
    const description = wiki.extract || '';
    const imageUrl = wiki.thumbnail?.source || null;

    const searchResp = await fetch(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(cityName)}&language=fr&format=json&origin=*`);
    const searchData = await searchResp.json();
    let population = 'N/A', area = 'N/A';

    if (searchData.search?.length > 0) {
      const cityId = searchData.search[0].id;
      const sparql = `SELECT ?population ?area WHERE {
        OPTIONAL { wd:${cityId} wdt:P1082 ?population. }
        OPTIONAL { wd:${cityId} wdt:P2046 ?area. }
      }`;
      const sparqlResp = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(sparql)}&format=json`);
      const sparqlData = await sparqlResp.json();
      const r = sparqlData.results.bindings[0];
      if (r?.population) population = Number(r.population.value).toLocaleString('fr-FR');
      if (r?.area) area = parseFloat(r.area.value).toLocaleString('fr-FR') + ' km²';
    }

    return { population, area, imageUrl, description };
  } catch(e) {
    return { population: 'N/A', area: 'N/A', imageUrl: null, description: '' };
  }
}

// ─── Affichage ville ───
async function showCityInfo(cityName, lat, lng) {
  currentCity = { cityName, lat, lng };
  showLoading();
  setCityMarker(lat, lng, cityName);
  map.setView([lat, lng], 12);
  saveToHistory(cityName, lat, lng);

  if (routeFromInput.value === '') routeFromInput.value = cityName;

  const { population, area, imageUrl, description } = await getCityInfo(cityName);

  document.getElementById('cityName').textContent = cityName;
  document.getElementById('badgeRow').innerHTML = `
    <div class="badge"><i class="fa fa-people-group"></i> <strong>${population}</strong></div>
    <div class="badge"><i class="fa fa-vector-square"></i> <strong>${area}</strong></div>
  `;

  document.getElementById('cityImage').innerHTML = imageUrl
    ? `<img src="${imageUrl}" alt="${cityName}">`
    : '';

  document.getElementById('cityDescription').innerHTML = description
    ? `<p>${description}</p>`
    : '<p style="color:var(--text-muted)">Aucune description disponible.</p>';

  document.getElementById('geoContent').innerHTML = `
    <div class="geo-row">
      <span class="geo-label"><i class="fa fa-arrows-up-down"></i> Latitude</span>
      <span class="geo-value">${lat.toFixed(5)}°</span>
    </div>
    <div class="geo-row">
      <span class="geo-label"><i class="fa fa-arrows-left-right"></i> Longitude</span>
      <span class="geo-value">${lng.toFixed(5)}°</span>
    </div>
    <div class="geo-row">
      <span class="geo-label"><i class="fa fa-globe"></i> Projection</span>
      <span class="geo-value">WGS 84</span>
    </div>
    <div class="geo-row">
      <span class="geo-label"><i class="fa fa-link"></i> OpenStreetMap</span>
      <span class="geo-value"><a href="https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}" target="_blank" style="color:var(--accent)">Voir</a></span>
    </div>
  `;

  // Reset tabs to "info"
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.querySelector('.tab[data-tab="info"]').classList.add('active');
  document.getElementById('tab-info').classList.add('active');

  showContent();

  // Charger météo en parallèle
  getWeather(lat, lng);
}

// ─── Recherche ───
async function searchCity() {
  const city = searchInput.value.trim();
  if (!city) return;
  showLoading();
  try {
    const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(city)}`);
    const data = await resp.json();
    if (data.length > 0) {
      showCityInfo(data[0].display_name.split(',')[0], parseFloat(data[0].lat), parseFloat(data[0].lon));
    } else {
      showEmpty();
      alert('❌ Ville introuvable.');
    }
  } catch(e) {
    showEmpty();
    alert('❌ Erreur de connexion.');
  }
}

searchBtn.addEventListener('click', searchCity);
searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') searchCity(); });

// ─── Localiser ───
locateBtn.addEventListener('click', () => {
  map.locate({ setView: true, maxZoom: 14 });
});

map.on('locationfound', e => {
  showCityInfo('Ma position', e.latlng.lat, e.latlng.lng);
});

map.on('locationerror', () => alert('❌ Impossible de vous localiser.'));

// ─── Vue Satellite / Route ───
satelliteBtn.addEventListener('click', () => {
  map.removeLayer(currentLayer);
  currentLayer = L.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
    maxZoom: 20, subdomains: ['mt0','mt1','mt2','mt3']
  }).addTo(map);
  satelliteBtn.classList.add('active');
  roadBtn.classList.remove('active');
});

roadBtn.addEventListener('click', () => {
  map.removeLayer(currentLayer);
  currentLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
  roadBtn.classList.add('active');
  satelliteBtn.classList.remove('active');
});

// ─── Tout supprimer ───
clearBtn.addEventListener('click', () => {
  if (cityMarker) { map.removeLayer(cityMarker); cityMarker = null; }
  customMarkers.forEach(m => map.removeLayer(m.marker));
  customMarkers = [];
  if (routeControl) { map.removeControl(routeControl); routeControl = null; }
  routeInfo.classList.remove('visible');
  markerList.innerHTML = '';
  showEmpty();
});

// ─── Signaler ───
reportBtn.addEventListener('click', () => {
  const city = currentCity?.cityName || 'Aucune';
  window.location.href = `mailto:louisriou11@gmail.com?subject=Erreur%20Orbix&body=Ville%20: ${encodeURIComponent(city)}`;
});

// ─── Itinéraire ───
async function geocode(query) {
  const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`);
  const data = await resp.json();
  if (data.length === 0) throw new Error('Lieu introuvable : ' + query);
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
}

routeBtn.addEventListener('click', async () => {
  const from = routeFromInput.value.trim();
  const to   = routeToInput.value.trim();
  if (!from || !to) return alert('Veuillez renseigner un départ et une arrivée.');

  try {
    const [coordFrom, coordTo] = await Promise.all([geocode(from), geocode(to)]);
    if (routeControl) map.removeControl(routeControl);

    routeControl = L.Routing.control({
      waypoints: [
        L.latLng(coordFrom.lat, coordFrom.lng),
        L.latLng(coordTo.lat, coordTo.lng)
      ],
      routeWhileDragging: true,
      lineOptions: { styles: [{ color: '#2979ff', weight: 5, opacity: 0.8 }] },
      createMarker: () => null,
    }).addTo(map);

    routeControl.on('routesfound', function(e) {
      const r = e.routes[0].summary;
      const km = (r.totalDistance / 1000).toFixed(1);
      const h  = Math.floor(r.totalTime / 3600);
      const min = Math.floor((r.totalTime % 3600) / 60);
      const duration = h > 0 ? `${h}h ${min}min` : `${min} min`;
      routeInfo.innerHTML = `
        <strong>📍 ${from}</strong> → <strong>${to}</strong><br>
        🛣️ Distance : <strong>${km} km</strong><br>
        ⏱️ Durée : <strong>${duration}</strong>
      `;
      routeInfo.classList.add('visible');
    });
  } catch(e) {
    alert('❌ ' + e.message);
  }
});

clearRouteBtn.addEventListener('click', () => {
  if (routeControl) { map.removeControl(routeControl); routeControl = null; }
  routeInfo.classList.remove('visible');
});

// ─── Marqueurs personnalisés ───
function renderMarkerList() {
  if (customMarkers.length === 0) {
    markerList.innerHTML = '';
    return;
  }
  markerList.innerHTML = customMarkers.map((m, i) => `
    <div class="marker-item">
      <div class="marker-dot" style="background:${m.color}"></div>
      <span style="flex:1; font-size:12px; color:var(--text-secondary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${m.name}</span>
    </div>
  `).join('');
}

map.on('click', function(e) {
  const lat = e.latlng.lat.toFixed(5);
  const lng = e.latlng.lng.toFixed(5);
  const name = prompt(`📍 Nom du marqueur (${parseFloat(lat).toFixed(3)}, ${parseFloat(lng).toFixed(3)}) :`);
  if (!name) return;

  const color = markerColors[colorIndex % markerColors.length];
  colorIndex++;

  const m = L.marker([lat, lng], { icon: makeColorIcon(color), draggable: true })
    .addTo(map)
    .bindPopup(`<b>${name}</b><br><small>${lat}, ${lng}</small>`);

  const entry = { marker: m, name, color };
  customMarkers.push(entry);
  renderMarkerList();

  m.on('contextmenu', () => {
    map.removeLayer(m);
    const idx = customMarkers.indexOf(entry);
    if (idx !== -1) customMarkers.splice(idx, 1);
    renderMarkerList();
  });
});