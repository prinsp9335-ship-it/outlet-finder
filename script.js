
const SHEET_ID = "1u7RN-0d34sy01gXlJjc16C-ZTOdsQPj94X9NXSWabqo";
const SHEET_TAB = "location";

let outlets = [];
let map;
let markerLayer;
let routeLayer;
let userLocation = null;


// INITIALIZE MAP

map = L.map('map').setView([28.4595, 77.0266], 12);

L.tileLayer(
    'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
    }
).addTo(map);

markerLayer = L.layerGroup().addTo(map);


// SECTION SWITCHING

function showSection(sectionId, button) {

    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });

    document.getElementById(sectionId).classList.add('active');

    document.querySelectorAll('.section-tab').forEach(tab => {
        tab.classList.remove('active');
    });

    button.classList.add('active');

    if (sectionId === 'mapSection') {
        setTimeout(() => map.invalidateSize(), 150);
    }
}


// FULL SCREEN MAP

function toggleFullMap() {

    const section = document.getElementById('mapSection');
    const button = section.querySelector('.fullscreen-btn');

    const isFull = section.classList.toggle('map-fullscreen');

    document.body.classList.toggle('map-is-fullscreen', isFull);

    button.textContent = isFull
        ? '✕ Close Full Screen'
        : '⛶ Full Screen';

    setTimeout(() => {
        map.invalidateSize();
    }, 200);
}


// COMMON FUNCTIONS

function setStatus(msg) {
    document.getElementById('status').textContent = msg;
}

function safe(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

function parseIds() {
    return [...new Set(
        document.getElementById('ids').value
        .split(/[\s,;]+/)
        .map(x => x.trim())
        .filter(Boolean)
    )];
}


// GET CURRENT LOCATION

function getPosition() {
    return new Promise((resolve, reject) => {

        if (!navigator.geolocation) {
            return reject(new Error('GPS available nahi hai.'));
        }

        navigator.geolocation.getCurrentPosition(
            p => resolve({
                lat: p.coords.latitude,
                lng: p.coords.longitude
            }),
            e => reject(new Error(
                e.code === 1
                ? 'Location permission allow karein.'
                : 'Current location nahi mil paayi.'
            )),
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 30000
            }
        );
    });
}


async function locateMe() {
    try {
        userLocation = await getPosition();

        document.getElementById('gpsLabel').textContent =
            'GPS connected';

        map.setView(
            [userLocation.lat, userLocation.lng],
            15
        );

        drawMap();

        setStatus('Current location mil gayi.');

    } catch (e) {
        setStatus(e.message);
    }
}


// FIND OUTLETS

async function loadOutlets() {

    const ids = parseIds();
    const btn = document.getElementById('findBtn');

    if (!ids.length) {
        setStatus('Pehle Outlet IDs enter karein.');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Searching...';

    setStatus('Google Sheet se data load ho raha hai...');

    try {

        const [data, loc] = await Promise.all([

            fetch(
                `https://opensheet.elk.sh/${SHEET_ID}/${encodeURIComponent(SHEET_TAB)}`
            ).then(r => {
                if (!r.ok) throw Error('Sheet data load nahi hua');
                return r.json();
            }),

            getPosition().catch(() => null)

        ]);

        if (loc) {
            userLocation = loc;

            document.getElementById('gpsLabel').textContent =
                'GPS connected';
        }

        const lookup = new Map(
            data.map(d => [
                String(d['Outlet Id'] ?? '').trim(),
                d
            ])
        );

        const missing = ids.filter(id => !lookup.has(id));

        let found = ids
            .map(id => lookup.get(id))
            .filter(Boolean)
            .map(d => ({
                id: String(d['Outlet Id'] ?? '').trim(),
                name: String(d['Outlet Name'] ?? 'Unnamed Outlet'),
                address: String(d['Address'] ?? ''),
                lat: Number(d.Latitude),
                lng: Number(d.Longitude),
                link: String(d.Location ?? ''),
                done: false,
                skipped: false
            }))
            .filter(o =>
                Number.isFinite(o.lat) &&
                Number.isFinite(o.lng) &&
                Math.abs(o.lat) <= 90 &&
                Math.abs(o.lng) <= 180
            );

        if (!found.length) {
            throw Error(
                'Valid location wale outlets nahi mile. Latitude/Longitude check karein.'
            );
        }

        outlets = found;

        if (userLocation) {
            outlets = nearestOrder(outlets, userLocation);
        }

        render();
        drawMap();

        let msg = `${outlets.length} outlets mil gaye.`;

        if (missing.length) {
            msg += ` Not found: ${missing.join(', ')}`;
        }

        if (!userLocation) {
            msg += ' GPS allow nahi hua.';
        }

        setStatus(msg);

    } catch (e) {

        setStatus(e.message || 'Error aa gaya.');

    } finally {

        btn.disabled = false;
        btn.textContent = 'Find Outlets & Show Map';

    }
}


// DISTANCE CALCULATION

function distance(a, b) {

    const R = 6371;

    const rad = x => x * Math.PI / 180;

    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);

    const x =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(rad(a.lat)) *
        Math.cos(rad(b.lat)) *
        Math.sin(dLng / 2) ** 2;

    return 2 * R * Math.atan2(
        Math.sqrt(x),
        Math.sqrt(1 - x)
    );
}


// NEAREST OUTLET ORDER

function nearestOrder(items, start) {

    let pool = [...items];
    let ordered = [];
    let current = start;

    while (pool.length) {

        pool.sort(
            (a, b) =>
                distance(current, a) -
                distance(current, b)
        );

        let next = pool.shift();

        next.legKm = distance(current, next);

        ordered.push(next);

        current = next;
    }

    return ordered;
}


// ROAD ROUTE OPTIMIZATION

async function reorderRoute() {

    if (!outlets.length) return;

    if (!userLocation) {
        try {
            userLocation = await getPosition();
        } catch (e) {
            setStatus(e.message);
            return;
        }
    }

    setStatus('Road route optimize ho raha hai...');

    if (outlets.length <= 20) {

        try {

            const coords = [
                userLocation.lng + ',' + userLocation.lat,
                ...outlets.map(o => o.lng + ',' + o.lat)
            ].join(';');

            const url =
                `https://router.project-osrm.org/trip/v1/driving/${coords}` +
                '?source=first&destination=last&roundtrip=false&overview=full&geometries=geojson&steps=false';

            const res = await fetch(url);
            const json = await res.json();

            if (json.code === 'Ok' && json.waypoints) {

                const sorted = json.waypoints
                    .slice(1)
                    .map((w, i) => ({
                        outlet: outlets[i],
                        order: w.waypoint_index
                    }))
                    .sort((a, b) => a.order - b.order)
                    .map(x => x.outlet);

                outlets = sorted;

                outlets.forEach((o, i) => {
                    o.legKm = i === 0
                        ? distance(userLocation, o)
                        : distance(outlets[i - 1], o);
                });

                render();
                drawMap();

                setStatus(
                    'Road route order ready. Actual traffic may change travel time.'
                );

                return;
            }

        } catch (e) {
            // Fallback below
        }
    }

    outlets = nearestOrder(outlets, userLocation);

    render();
    drawMap();

    setStatus(
        'Road optimizer unavailable. Nearest-location order shown as fallback.'
    );
}


// MAP MARKER DESIGN

function nextIndex() {
    return outlets.findIndex(
        o => !o.done && !o.skipped
    );
}

function makePin(o, index) {

    const state = o.done
        ? 'done'
        : (index === nextIndex() ? 'active' : '');

    return L.divIcon({
        className: '',
        html: `
            <div class="pin ${state}">
                <span class="pin-num">${index + 1}</span>
                <span class="pin-name">${safe(o.name)}</span>
            </div>
        `,
        iconSize: [180, 32],
        iconAnchor: [13, 16]
    });
}


// SHOW ALL OUTLETS ON MAP

function drawMap(roadGeometry) {

    markerLayer.clearLayers();

    if (routeLayer) {
        map.removeLayer(routeLayer);
        routeLayer = null;
    }

    if (userLocation) {

        L.marker(
            [userLocation.lat, userLocation.lng],
            {
                icon: L.divIcon({
                    className: '',
                    html: '<div class="you-pin"></div>',
                    iconSize: [18, 18],
                    iconAnchor: [9, 9]
                })
            }
        )
        .addTo(markerLayer)
        .bindPopup('Your Current Location');
    }

    const coords = [];

    outlets.forEach((o, i) => {

        const marker = L.marker(
            [o.lat, o.lng],
            {
                icon: makePin(o, i)
            }
        ).addTo(markerLayer);

        marker.bindPopup(`
            <b>${i + 1}. ${safe(o.name)}</b>
            <br>Outlet ID: ${safe(o.id)}
            <br>${safe(o.address)}
            <br>
            <button onclick="navigateTo('${safe(o.id)}')">
                Navigate
            </button>
        `);

        coords.push([o.lat, o.lng]);

    });

    if (roadGeometry?.coordinates) {

        routeLayer = L.geoJSON(roadGeometry, {
            style: {
                color: '#1769e0',
                weight: 5,
                opacity: .8
            }
        }).addTo(map);

    } else {

        const line = [];

        if (userLocation) {
            line.push([
                userLocation.lat,
                userLocation.lng
            ]);
        }

        line.push(...coords);

        if (line.length > 1) {

            routeLayer = L.polyline(line, {
                color: '#1769e0',
                weight: 4,
                dashArray: '8 7',
                opacity: .8
            }).addTo(map);

        }
    }

    const bounds = [];

    if (userLocation) {
        bounds.push([
            userLocation.lat,
            userLocation.lng
        ]);
    }

    bounds.push(...coords);

    if (bounds.length) {
        map.fitBounds(bounds, {
            padding: [35, 35],
            maxZoom: 15
        });
    }

    setTimeout(() => map.invalidateSize(), 100);
}


// DELIVERY LIST

function render() {

    const list = document.getElementById('stopList');

    list.innerHTML = '';

    outlets.forEach((o, i) => {

        const div = document.createElement('div');

        div.className =
            'stop' +
            (o.done ? ' done' : '') +
            (o.skipped ? ' skipped' : '');

        div.innerHTML = `
            <div class="stop-no">
                ${o.done ? '✓' : i + 1}
            </div>

            <div class="stop-main">

                <div class="stop-name">
                    ${safe(o.name)}
                </div>

                <div class="stop-meta">
                    ID: ${safe(o.id)}
                    <br>
                    ${safe(o.address || 'Address not available')}
                    <br>
                    ${Number(o.legKm || 0).toFixed(1)} km approx.
                </div>

                <span class="tag">
                    ${
                        o.done ? 'DELIVERED' :
                        o.skipped ? 'SKIPPED' :
                        i === nextIndex() ? 'NEXT STOP' :
                        'PENDING'
                    }
                </span>

            </div>

            <div class="stop-actions">

                <button class="secondary"
                    onclick="navigateTo('${safe(o.id)}')">
                    Go
                </button>

                <button class="${o.done ? 'warning' : 'success'}"
                    onclick="toggleDone('${safe(o.id)}')">
                    ${o.done ? 'Undo' : 'Delivered'}
                </button>

                <button class="danger"
                    onclick="skipStop('${safe(o.id)}')">
                    Skip
                </button>

            </div>
        `;

        list.appendChild(div);

    });

    const done = outlets.filter(o => o.done).length;

    const pending = outlets.filter(
        o => !o.done && !o.skipped
    ).length;

    document.getElementById('totalCount').textContent =
        outlets.length;

    document.getElementById('doneCount').textContent =
        done;

    document.getElementById('pendingCount').textContent =
        pending;

    const ni = nextIndex();

    document.getElementById('nextInfo').textContent =
        ni < 0
        ? (outlets.length ? 'All outlets processed.' : 'No route loaded.')
        : `Next: ${outlets[ni].name} (ID ${outlets[ni].id})`;
}


// MARK DELIVERED

function toggleDone(id) {

    const o = outlets.find(x => x.id === id);

    if (!o) return;

    o.done = !o.done;

    if (o.done) {
        o.skipped = false;
    }

    render();
    drawMap();
}


// SKIP OUTLET

function skipStop(id) {

    const o = outlets.find(x => x.id === id);

    if (!o) return;

    o.skipped = !o.skipped;

    if (o.skipped) {
        o.done = false;
    }

    render();
    drawMap();
}


// GOOGLE MAPS NAVIGATION

function navigateTo(id) {

    const o = outlets.find(x => x.id === id);

    if (!o) return;

    window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}&travelmode=driving`,
        '_blank'
    );
}


// NEXT OUTLET

function openNext() {

    const i = nextIndex();

    if (i < 0) {
        setStatus('Koi pending outlet nahi hai.');
        return;
    }

    navigateTo(outlets[i].id);
}


// FULL ROUTE

function openFullRoute() {

    const pending = outlets.filter(
        o => !o.done && !o.skipped
    );

    if (!pending.length) {
        setStatus('Koi pending outlet nahi hai.');
        return;
    }

    const origin = userLocation
        ? `${userLocation.lat},${userLocation.lng}`
        : '';

    const dest = pending[pending.length - 1];

    const waypoints = pending
        .slice(0, -1)
        .map(o => `${o.lat},${o.lng}`)
        .join('|');

    let url =
        `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=driving`;

    if (origin) {
        url += `&origin=${origin}`;
    }

    if (waypoints) {
        url += `&waypoints=${encodeURIComponent(waypoints)}`;
    }

    window.open(url, '_blank');
}


// COPY ROUTE

function copyRoute() {

    if (!outlets.length) {
        setStatus('Pehle outlets load karein.');
        return;
    }

    const text =
        'DELIVERY ROUTE\n' +
        outlets.map((o, i) =>
            `${i + 1}. ${o.name} | ID: ${o.id} | ${o.address}`
        ).join('\n');

    copyText(text);
}

function copyAllDetails() {
    copyRoute();
}

function copyText(text) {

    if (navigator.clipboard?.writeText) {

        navigator.clipboard.writeText(text)
            .then(() => setStatus('Route details copied.'))
            .catch(() => setStatus('Copy nahi ho paya.'));

    } else {

        setStatus('Copy ke liye HTTPS website use karein.');

    }
}










/* =====================================
   AUTOMATIC OUTLET NAME COLLISION FIX
   Paste at the bottom of script.js
===================================== */

(function () {

    const LABEL_GAP = 8;
    const MAX_ATTEMPTS = 100;

const DIRECTIONS = [
    [0, -8],    // Top
    [0, 8],     // Bottom
    [-8, 0],    // Left
    [0, 0],     // Right
    [-8, -8],   // Top Left
    [8, -8],    // Top Right
    [-8, 8],    // Bottom Left
    [8, 8]      // Bottom Right
];

    function rectanglesOverlap(a, b) {
        return !(
            a.right + LABEL_GAP <= b.left ||
            a.left >= b.right + LABEL_GAP ||
            a.bottom + LABEL_GAP <= b.top ||
            a.top >= b.bottom + LABEL_GAP
        );
    }

    function placeOutletNames() {

        if (!map || !markerLayer) return;

        const markerElements = [];

        markerLayer.eachLayer(marker => {

            const element = marker.getElement();
            if (!element) return;

            const label = element.querySelector('.pin-name');
            if (!label) return;

            markerElements.push({
                marker,
                element,
                label,
                point: map.latLngToContainerPoint(marker.getLatLng())
            });
        });

        // Nearby markers first
        markerElements.sort((a, b) =>
            a.point.y - b.point.y || a.point.x - b.point.x
        );

        const placed = [];

        markerElements.forEach(item => {

            const label = item.label;

            label.style.position = 'absolute';
            label.style.left = '13px';
            label.style.top = '50%';
            label.style.transform = 'translateY(-50%)';
            label.style.whiteSpace = 'nowrap';
            label.style.zIndex = '1000';

            const width = label.offsetWidth || 100;
            const height = label.offsetHeight || 25;

            let selected = null;
            let bestScore = Infinity;

            for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {

                let direction = DIRECTIONS[
                    attempt % DIRECTIONS.length
                ];

                let round = Math.floor(
                    attempt / DIRECTIONS.length
                );

                let dx = direction[0] * (1 + round * 0.65);
                let dy = direction[1] * (1 + round * 0.65);

                const rect = {
                    left: item.point.x + dx - width / 2,
                    right: item.point.x + dx + width / 2,
                    top: item.point.y + dy - height / 2,
                    bottom: item.point.y + dy + height / 2
                };

                let collisions = 0;

                placed.forEach(existing => {
                    if (rectanglesOverlap(rect, existing)) {
                        collisions++;
                    }
                });

                let score = collisions * 100000 +
                    Math.abs(dx) + Math.abs(dy);

                if (score < bestScore) {
                    bestScore = score;
                    selected = { dx, dy, rect };
                }

                if (collisions === 0) break;
            }

            if (!selected) return;

            label.style.left = '50%';
            label.style.top = '50%';
            label.style.transform =
                `translate(calc(-50% + ${selected.dx}px), calc(-50% + ${selected.dy}px))`;

            placed.push(selected.rect);
        });
    }

    // Existing map redraw ke baad labels adjust karo
    const originalDrawMap = drawMap;

    drawMap = function () {
        originalDrawMap.apply(this, arguments);

        requestAnimationFrame(() => {
            requestAnimationFrame(placeOutletNames);
        });
    };

    map.on('zoomend moveend', placeOutletNames);

    map.whenReady(() => {
        setTimeout(placeOutletNames, 500);
    });

    window.addEventListener('resize', () => {
        setTimeout(placeOutletNames, 150);
    });

})();
// COPY OUTLET DETAILS IN WHATSAPP FORMAT

function copyRoute() {

    if (!outlets.length) {
        setStatus('Pehle outlets load karein.');
        return;
    }

    const pending = outlets.filter(
        o => !o.done && !o.skipped
    );

    if (!pending.length) {
        setStatus('Koi pending outlet nahi hai.');
        return;
    }

    let message = `📋 *ALL OUTLET DETAILS* 📋\n\n`;

    let totalDistance = 0;
    let previous = userLocation;

    pending.forEach((o, i) => {

        let km = previous
            ? distance(previous, o)
            : Number(o.legKm || 0);

        totalDistance += km;

        const mapUrl =
            `https://www.google.com/maps?q=${o.lat},${o.lng}`;

        message +=
            `${i + 1}. *${o.name}*\n` +
            `📍 ${o.address || ''}\n` +
            `📏 Distance: ${km.toFixed(2)} KM approx.\n` +
            `🔗 ${mapUrl}\n` +
            `------------------\n\n`;

        previous = o;
    });

    message +=
        `📊 *TOTAL SUMMARY*\n` +
        `Total Outlets: ${pending.length}\n` +
        `Total Distance: ${totalDistance.toFixed(2)} KM approx.\n`;

    copyText(message);
}
