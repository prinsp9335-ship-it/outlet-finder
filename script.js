
const SHEET_ID = "1u7RN-0d34sy01gXlJjc16C-ZTOdsQPj94X9NXSWabqo";
const SHEET_TAB = "location";

// Apps Script URL configure karna ho to yahan paste karein
const STATUS_API_URL = "PASTE_APPS_SCRIPT_WEB_APP_URL_HERE";

let outlets = [];
let userLocation = null;
let map;
let markerLayer;
let labelLayer;
let fullMap = false;

const $ = id => document.getElementById(id);

$("routeDate").value = new Date().toLocaleDateString("en-CA");

function setStatus(message, type = "") {
    $("status").textContent = message;
    $("status").className = type;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));
}

function apiReady() {
    return STATUS_API_URL.startsWith("https://") &&
        !STATUS_API_URL.includes("PASTE_");
}

function currentDate() {
    return $("routeDate").value;
}

function getMapURL(o) {
    if (o.link && /^https?:\/\//i.test(o.link)) return o.link;

    return `https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}`;
}

function getNavigationURL(o) {
    return `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}&travelmode=driving`;
}

// GPS

function getGPS() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(Error("GPS not supported"));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            p => resolve({
                lat: p.coords.latitude,
                lng: p.coords.longitude
            }),
            e => reject(Error(
                e.code === 1
                    ? "Please allow location permission."
                    : "GPS location not available."
            )),
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 20000
            }
        );
    });
}

// MAP INITIALIZATION

map = L.map("map").setView([28.4595, 77.0266], 12);

L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap"
    }
).addTo(map);

map.createPane("outletLabels");
map.getPane("outletLabels").style.zIndex = 650;
map.getPane("outletLabels").style.pointerEvents = "none";

markerLayer = L.layerGroup().addTo(map);
labelLayer = L.layerGroup([], { pane: "outletLabels" }).addTo(map);

// DISTANCE

function distance(a, b) {
    const R = 6371;
    const rad = x => x * Math.PI / 180;

    const dLat = rad(b.lat - a.lat);
    const dLon = rad(b.lng - a.lng);

    const x =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(rad(a.lat)) *
        Math.cos(rad(b.lat)) *
        Math.sin(dLon / 2) ** 2;

    return 2 * R * Math.atan2(
        Math.sqrt(x),
        Math.sqrt(1 - x)
    );
}

function nearestOrder(items, start) {
    let pool = [...items];
    let result = [];
    let current = start;

    while (pool.length) {
        pool.sort((a, b) =>
            distance(current, a) - distance(current, b)
        );

        const chosen = pool.shift();
        chosen.distanceFromPrevious = distance(current, chosen);

        result.push(chosen);
        current = chosen;
    }

    return result;
}

function nextPendingIndex() {
    return outlets.findIndex(o =>
        !["DELIVERED", "SKIPPED"].includes(o.deliveryStatus)
    );
}

// SAME COORDINATE SEPARATION

function getDisplayPositions(items) {
    const groups = new Map();

    items.forEach((o, index) => {
        const key = `${o.lat.toFixed(7)},${o.lng.toFixed(7)}`;

        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(index);
    });

    const positions = items.map(o => ({
        lat: o.lat,
        lng: o.lng
    }));

    groups.forEach(indices => {
        if (indices.length < 2) return;

        const center = map.latLngToLayerPoint([
            items[indices[0]].lat,
            items[indices[0]].lng
        ]);

        const radius = Math.min(25 + indices.length * 4, 85);

        indices.forEach((index, i) => {
            const angle =
                (2 * Math.PI * i / indices.length) -
                Math.PI / 2;

            const point = L.point(
                center.x + radius * Math.cos(angle),
                center.y + radius * Math.sin(angle)
            );

            const ll = map.layerPointToLatLng(point);

            positions[index] = {
                lat: ll.lat,
                lng: ll.lng
            };
        });
    });

    return positions;
}

// BLACK NUMBERED PIN

function createPin(index) {
    return L.divIcon({
        className: "",
        html: `<div class="pin-dot">${index + 1}</div>`,
        iconSize: [31, 31],
        iconAnchor: [15, 15]
    });
}

// LABEL COLLISION DETECTION

function overlaps(a, b, gap = 5) {
    return !(
        a.right + gap <= b.left ||
        a.left >= b.right + gap ||
        a.bottom + gap <= b.top ||
        a.top >= b.bottom + gap
    );
}

function labelWidth(name) {
    const mobile = window.innerWidth <= 600;
    const max = mobile ? 135 : 165;

    return Math.min(
        max,
        Math.max(75, name.length * (mobile ? 6.5 : 7) + 18)
    );
}

function getLabelCandidates(point, width, height) {
    const gap = 12;
    const half = 15;

    return [
        // Right
        { x: point.x + half + gap, y: point.y - height / 2 },

        // Left
        { x: point.x - width - half - gap, y: point.y - height / 2 },

        // Top
        { x: point.x - width / 2, y: point.y - height - half - gap },

        // Bottom
        { x: point.x - width / 2, y: point.y + half + gap },

        // Top right
        { x: point.x + half + gap, y: point.y - height - 5 },

        // Bottom right
        { x: point.x + half + gap, y: point.y + 5 },

        // Top left
        { x: point.x - width - half - gap, y: point.y - height - 5 },

        // Bottom left
        { x: point.x - width - half - gap, y: point.y + 5 },

        // Further right
        { x: point.x + half + gap + 35, y: point.y - height / 2 },

        // Further left
        { x: point.x - width - half - gap - 35, y: point.y - height / 2 },

        // Further top
        { x: point.x - width / 2, y: point.y - height - half - gap - 30 },

        // Further bottom
        { x: point.x - width / 2, y: point.y + half + gap + 30 }
    ];
}

// DRAW LABELS WITHOUT OVERLAPPING

function renderLabels(positions) {
    labelLayer.clearLayers();

    if (!outlets.length) return;

    const placed = [];
    const reserved = [];

    const mapSize = map.getSize();

    // Reserve all outlet point areas first
    positions.forEach(p => {
        const point = map.latLngToContainerPoint([p.lat, p.lng]);

        reserved.push({
            left: point.x - 18,
            right: point.x + 18,
            top: point.y - 18,
            bottom: point.y + 18
        });
    });

    // Keep nearby points' labels in different positions
    const labelItems = outlets.map((o, i) => ({
        outlet: o,
        index: i,
        point: map.latLngToContainerPoint([
            positions[i].lat,
            positions[i].lng
        ])
    }));

    // Prioritize points near map center
    labelItems.sort((a, b) => {
        const ac = Math.hypot(
            a.point.x - mapSize.x / 2,
            a.point.y - mapSize.y / 2
        );

        const bc = Math.hypot(
            b.point.x - mapSize.x / 2,
            b.point.y - mapSize.y / 2
        );

        return ac - bc;
    });

    labelItems.forEach(item => {
        const name = String(item.outlet.name || "Unnamed Outlet");
        const width = labelWidth(name);

        const height = Math.max(
            27,
            Math.ceil(name.length / (width / 7)) * 15 + 10
        );

        const candidates = getLabelCandidates(
            item.point,
            width,
            height
        );

        let selected = null;

        // First choice: no collision with any point or label
        for (const candidate of candidates) {
            const rect = {
                left: candidate.x,
                right: candidate.x + width,
                top: candidate.y,
                bottom: candidate.y + height
            };

            const inside =
                rect.left >= 2 &&
                rect.top >= 2 &&
                rect.right <= mapSize.x - 2 &&
                rect.bottom <= mapSize.y - 2;

            if (!inside) continue;

            const pointCollision = reserved.some((p, index) =>
                index !== item.index && overlaps(rect, p, 3)
            );

            const labelCollision = placed.some(p =>
                overlaps(rect, p, 5)
            );

            if (!pointCollision && !labelCollision) {
                selected = candidate;
                break;
            }
        }

        // Second choice: permit closest available position
        // if the map is too crowded for a fully clear position.
        if (!selected) {
            let bestScore = Infinity;

            candidates.forEach(candidate => {
                const rect = {
                    left: candidate.x,
                    right: candidate.x + width,
                    top: candidate.y,
                    bottom: candidate.y + height
                };

                let score = 0;

                reserved.forEach((p, index) => {
                    if (index !== item.index && overlaps(rect, p, 3)) {
                        score += 1000;
                    }
                });

                placed.forEach(p => {
                    if (overlaps(rect, p, 5)) score += 2000;
                });

                if (rect.left < 2) score += (2 - rect.left) * 20;
                if (rect.top < 2) score += (2 - rect.top) * 20;
                if (rect.right > mapSize.x - 2) {
                    score += (rect.right - mapSize.x + 2) * 20;
                }
                if (rect.bottom > mapSize.y - 2) {
                    score += (rect.bottom - mapSize.y + 2) * 20;
                }

                if (score < bestScore) {
                    bestScore = score;
                    selected = candidate;
                }
            });
        }

        if (!selected) return;

        const rect = {
            left: selected.x,
            right: selected.x + width,
            top: selected.y,
            bottom: selected.y + height
        };

        placed.push(rect);

        const center = L.point(
            selected.x + width / 2,
            selected.y + height / 2
        );

        const latlng = map.containerPointToLatLng(center);

        const label = L.marker(latlng, {
            pane: "outletLabels",
            interactive: true,
            keyboard: true,
            icon: L.divIcon({
                className: "",
                html: `<div class="outlet-label">${escapeHTML(name)}</div>`,
                iconSize: [width, height],
                iconAnchor: [width / 2, height / 2]
            })
        });

        label.bindPopup(`
            <div class="popup-title">
                ${item.index + 1}. ${escapeHTML(name)}
            </div>
            <div class="popup-meta">
                Outlet ID: ${escapeHTML(item.outlet.id)}<br>
                ${escapeHTML(item.outlet.address || "Address unavailable")}<br>
                Status: ${escapeHTML(item.outlet.deliveryStatus || "PENDING")}
                <br><br>
                <a href="${getNavigationURL(item.outlet)}"
                   target="_blank" rel="noopener">
                   Navigate to Outlet
                </a>
            </div>
        `);

        label.addTo(labelLayer);
    });
}

// MAP RENDER

let currentDisplayPositions = [];

function renderMap() {
    markerLayer.clearLayers();
    labelLayer.clearLayers();

    currentDisplayPositions = getDisplayPositions(outlets);

    // User location
    if (userLocation) {
        L.circleMarker(
            [userLocation.lat, userLocation.lng],
            {
                radius: 9,
                color: "white",
                weight: 3,
                fillColor: "#1769e0",
                fillOpacity: 1
            }
        )
        .addTo(markerLayer)
        .bindPopup("Your Current Location");
    }

    // Individual black points
    outlets.forEach((o, index) => {
        const position = currentDisplayPositions[index];

        const marker = L.marker(
            [position.lat, position.lng],
            {
                icon: createPin(index),
                zIndexOffset: 1000
            }
        );

        marker.bindPopup(`
            <div class="popup-title">
                ${index + 1}. ${escapeHTML(o.name)}
            </div>
            <div class="popup-meta">
                Outlet ID: ${escapeHTML(o.id)}<br>
                ${escapeHTML(o.address || "Address unavailable")}<br>
                Status: <b>${escapeHTML(o.deliveryStatus || "PENDING")}</b><br><br>
                <a href="${getNavigationURL(o)}"
                   target="_blank" rel="noopener">
                   Navigate to Outlet
                </a><br>
                <a href="${getMapURL(o)}"
                   target="_blank" rel="noopener">
                   Open Location
                </a>
            </div>
        `);

        marker.addTo(markerLayer);
    });

    // No polyline. No connecting lines.
    const bounds = [];

    if (userLocation) {
        bounds.push([userLocation.lat, userLocation.lng]);
    }

    currentDisplayPositions.forEach(p => {
        bounds.push([p.lat, p.lng]);
    });

    if (bounds.length) {
        map.fitBounds(bounds, {
            padding: [55, 55],
            maxZoom: 16
        });
    }

    setTimeout(() => {
        map.invalidateSize();
        renderLabels(currentDisplayPositions);
    }, 200);
}

// REDRAW LABELS AFTER ZOOM / MOVE

map.on("zoomend moveend", () => {
    if (outlets.length) {
        renderLabels(currentDisplayPositions);
    }
});

// COUNTERS

function updateCounters() {
    $("total").textContent = outlets.length;

    $("delivered").textContent =
        outlets.filter(o => o.deliveryStatus === "DELIVERED").length;

    $("skipped").textContent =
        outlets.filter(o => o.deliveryStatus === "SKIPPED").length;

    $("pending").textContent =
        outlets.filter(o =>
            !["DELIVERED", "SKIPPED"].includes(o.deliveryStatus)
        ).length;
}

// OUTLET HTML

function createOutletHTML(o, index, actions = true) {
    const status = o.deliveryStatus || "PENDING";

    const css =
        status === "DELIVERED" ? "delivered" :
        status === "SKIPPED" ? "skipped" : "";

    return `
    <div class="item ${css}">
        <div class="number">${index + 1}</div>

        <div class="item-content">
            <div class="item-name">${escapeHTML(o.name)}</div>

            <div class="item-meta">
                Outlet ID: ${escapeHTML(o.id)}<br>
                ${escapeHTML(o.address || "Address unavailable")}
            </div>

            <span class="pill">${escapeHTML(status)}</span>

            <div class="item-meta">
                <a href="${getMapURL(o)}"
                   target="_blank" rel="noopener">
                   📍 Open Location
                </a>
            </div>
        </div>

        ${actions ? `
        <div class="item-actions">
            <button class="light"
                data-action="go" data-id="${escapeHTML(o.id)}">
                Go
            </button>

            <button class="success"
                data-action="delivered" data-id="${escapeHTML(o.id)}">
                Delivered
            </button>

            <button class="danger"
                data-action="skip" data-id="${escapeHTML(o.id)}">
                Skip
            </button>

            ${status !== "PENDING" ? `
            <button class="light"
                data-action="undo" data-id="${escapeHTML(o.id)}">
                Undo
            </button>` : ""}
        </div>` : ""}
    </div>`;
}

function renderLists() {
    $("outletList").innerHTML = outlets.length
        ? outlets.map((o, i) => createOutletHTML(o, i)).join("")
        : '<div class="empty">No outlets loaded.</div>';

    const pending = outlets.filter(o =>
        !["DELIVERED", "SKIPPED"].includes(o.deliveryStatus)
    );

    $("routeList").innerHTML = pending.length
        ? pending.map(o =>
            createOutletHTML(o, outlets.indexOf(o))
          ).join("")
        : '<div class="empty">No pending outlets.</div>';

    const history = outlets.filter(o =>
        ["DELIVERED", "SKIPPED"].includes(o.deliveryStatus)
    );

    $("historyList").innerHTML = history.length
        ? history.map(o =>
            createOutletHTML(o, outlets.indexOf(o), false)
          ).join("")
        : '<div class="empty">No delivery history.</div>';

    const i = nextPendingIndex();

    $("nextInfo").textContent =
        i < 0
            ? "All outlets completed."
            : `Next Stop: ${outlets[i].name} | ID: ${outlets[i].id}`;

    updateCounters();
}

function refreshUI() {
    renderLists();
    renderMap();
}

// SHARED STATUS API

function callStatusAPI(params) {
    return new Promise((resolve, reject) => {
        if (!apiReady()) {
            reject(Error("Apps Script URL not configured."));
            return;
        }

        const callbackName =
            "outletCallback_" + Date.now() + "_" +
            Math.floor(Math.random() * 100000);

        const script = document.createElement("script");

        const query = new URLSearchParams({
            ...params,
            callback: callbackName
        });

        let finished = false;

        const cleanup = () => {
            finished = true;
            delete window[callbackName];
            script.remove();
            clearTimeout(timer);
        };

        const timer = setTimeout(() => {
            if (!finished) {
                cleanup();
                reject(Error("Status server timed out."));
            }
        }, 15000);

        window[callbackName] = data => {
            if (finished) return;
            cleanup();

            if (data.success === false) {
                reject(Error(data.message || "Server error"));
            } else {
                resolve(data);
            }
        };

        script.onerror = () => {
            if (!finished) {
                cleanup();
                reject(Error("Could not connect to server."));
            }
        };

        script.src = STATUS_API_URL + "?" + query.toString();
        document.body.appendChild(script);
    });
}

async function loadSharedStatuses() {
    if (!apiReady()) return;

    try {
        const data = await callStatusAPI({
            action: "list",
            date: currentDate()
        });

        const records = new Map(
            (data.records || []).map(r => [
                String(r.outletId),
                r
            ])
        );

        outlets.forEach(o => {
            const r = records.get(String(o.id));
            o.deliveryStatus = r ? r.status : "PENDING";
            o.updatedBy = r?.updatedBy || "";
        });

    } catch (e) {
        setStatus("Shared status refresh failed: " + e.message, "warn");
    }
}

async function saveSharedStatus(o, status) {
    if (!apiReady()) {
        setStatus(
            "Status changed on this phone only. Configure Apps Script for sharing.",
            "warn"
        );
        return;
    }

    try {
        await callStatusAPI({
            action: "update",
            date: currentDate(),
            outletId: o.id,
            outletName: o.name,
            status: status,
            updatedBy: localStorage.getItem("deliveryBoyName") ||
                       "Delivery Boy"
        });

        setStatus(`${o.name} (${o.id}) marked ${status} and synced.`);

    } catch (e) {
        setStatus("Server sync failed: " + e.message, "warn");
    }
}

// DELIVERY STATUS

async function changeStatus(id, status) {
    const outlet = outlets.find(o => String(o.id) === String(id));
    if (!outlet) return;

    outlet.deliveryStatus = status;

    refreshUI();

    await saveSharedStatus(outlet, status);
}

// LIST BUTTONS

document.addEventListener("click", e => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;

    const id = btn.dataset.id;
    const action = btn.dataset.action;

    if (action === "go") navigateTo(id);
    if (action === "delivered") changeStatus(id, "DELIVERED");
    if (action === "skip") changeStatus(id, "SKIPPED");
    if (action === "undo") changeStatus(id, "PENDING");
});

// FIND OUTLETS

async function findOutlets() {
    const ids = [
        ...new Set(
            $("ids").value
                .split(/[\s,;]+/)
                .map(x => x.trim())
                .filter(Boolean)
        )
    ];

    if (!ids.length) {
        setStatus("Please enter Outlet IDs.", "error");
        return;
    }

    $("findBtn").disabled = true;
    $("findBtn").textContent = "Searching...";

    setStatus("Loading outlets and GPS...");

    try {
        const results = await Promise.all([
            fetch(
                `https://opensheet.elk.sh/${SHEET_ID}/${encodeURIComponent(SHEET_TAB)}`
            ).then(r => {
                if (!r.ok) throw Error("Google Sheet could not load.");
                return r.json();
            }),

            getGPS().catch(() => null)
        ]);

        const data = results[0];
        userLocation = results[1];

        $("gpsLabel").textContent =
            userLocation ? "GPS Connected" : "GPS Unavailable";

        const lookup = new Map(
            data.map(d => [
                String(d["Outlet Id"] ?? "").trim(),
                d
            ])
        );

        const missing = ids.filter(id => !lookup.has(id));

        outlets = ids
            .map(id => lookup.get(id))
            .filter(Boolean)
            .map(d => ({
                id: String(d["Outlet Id"] ?? "").trim(),
                name: String(d["Outlet Name"] ?? "Unnamed Outlet"),
                address: String(d["Address"] ?? ""),
                lat: Number(d.Latitude),
                lng: Number(d.Longitude),
                link: String(d.Location ?? ""),
                deliveryStatus: "PENDING"
            }))
            .filter(o =>
                o.id &&
                Number.isFinite(o.lat) &&
                Number.isFinite(o.lng) &&
                Math.abs(o.lat) <= 90 &&
                Math.abs(o.lng) <= 180
            );

        if (!outlets.length) {
            throw Error("No valid outlets found. Check IDs and coordinates.");
        }

        if (userLocation) {
            outlets = nearestOrder(outlets, userLocation);
        }

        await loadSharedStatuses();

        refreshUI();
        showTab("mapPanel");

        setStatus(
            `${outlets.length} outlets loaded.` +
            (missing.length ? ` Not found: ${missing.join(", ")}.` : "") +
            (!apiReady() ? " Shared status setup pending." : "")
        );

    } catch (e) {
        setStatus(e.message || "Something went wrong.", "error");

    } finally {
        $("findBtn").disabled = false;
        $("findBtn").textContent = "Find Outlets";
    }
}

// OPTIMIZE ROUTE

async function optimizeRoute() {
    if (!outlets.length) return;

    if (!userLocation) {
        try {
            userLocation = await getGPS();
        } catch (e) {
            setStatus(e.message, "warn");
            return;
        }
    }

    const completed = outlets.filter(o =>
        ["DELIVERED", "SKIPPED"].includes(o.deliveryStatus)
    );

    const pending = outlets.filter(o =>
        !["DELIVERED", "SKIPPED"].includes(o.deliveryStatus)
    );

    outlets = [
        ...completed,
        ...nearestOrder(pending, userLocation)
    ];

    refreshUI();

    setStatus(
        "Pending outlets sorted by nearest distance. This is not road-distance optimization."
    );
}

// NAVIGATION

function navigateTo(id) {
    const o = outlets.find(x => String(x.id) === String(id));
    if (!o) return;

    window.open(getNavigationURL(o), "_blank");
}

function navigateNext() {
    const index = nextPendingIndex();

    if (index < 0) {
        setStatus("All outlets completed.");
        return;
    }

    navigateTo(outlets[index].id);
}

// COPY ROUTE

async function copyRoute() {
    if (!outlets.length) {
        setStatus("Load outlets first.");
        return;
    }

    let text = `DELIVERY ROUTE - ${currentDate()}\n\n`;

    outlets.forEach((o, i) => {
        text +=
            `${i + 1}. ${o.name}\n` +
            `Outlet ID: ${o.id}\n` +
            `Status: ${o.deliveryStatus || "PENDING"}\n` +
            `Address: ${o.address || "N/A"}\n` +
            `Location: ${getMapURL(o)}\n` +
            `Navigate: ${getNavigationURL(o)}\n` +
            `--------------------------\n`;
    });

    try {
        await navigator.clipboard.writeText(text);
        setStatus("Complete route copied. Paste into WhatsApp.");
    } catch (e) {
        setStatus("Copy failed. Use HTTPS and allow clipboard permission.", "warn");
    }
}

// GOOGLE MAPS FULL ROUTE

function openGoogleRoute() {
    const pending = outlets.filter(o =>
        !["DELIVERED", "SKIPPED"].includes(o.deliveryStatus)
    );

    if (!pending.length) {
        setStatus("No pending outlets.");
        return;
    }

    if (pending.length > 9) {
        setStatus(
            "Too many stops for one Google Maps route. Use Navigate Next Stop or Copy Route.",
            "warn"
        );
        return;
    }

    const destination = pending[pending.length - 1];

    const origin = userLocation
        ? `&origin=${userLocation.lat},${userLocation.lng}`
        : "";

    const waypoints = pending.slice(0, -1)
        .map(o => `${o.lat},${o.lng}`)
        .join("|");

    const wp = waypoints
        ? `&waypoints=${encodeURIComponent(waypoints)}`
        : "";

    window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}${origin}${wp}&travelmode=driving`,
        "_blank"
    );
}

// FULLSCREEN MAP

function toggleFullMap() {
    const panel = $("mapPanel");

    fullMap = !fullMap;

    panel.classList.toggle("map-fullscreen", fullMap);

    $("fullMapBtn").textContent =
        fullMap ? "✕ Close Map" : "⛶ Full Map";

    setTimeout(() => {
        map.invalidateSize();

        if (outlets.length) {
            renderLabels(currentDisplayPositions);
        }
    }, 250);
}

// TABS

function showTab(id) {
    [
        "mapPanel",
        "outletsPanel",
        "routePanel",
        "historyPanel"
    ].forEach(panel => {
        $(panel).classList.toggle("hidden", panel !== id);
    });

    document.querySelectorAll(".nav-item").forEach(btn => {
        btn.classList.toggle(
            "active",
            btn.dataset.tab === id
        );
    });

    if (id === "mapPanel") {
        setTimeout(() => {
            map.invalidateSize();

            if (outlets.length) {
                renderLabels(currentDisplayPositions);
            }
        }, 150);
    }
}

// BUTTON EVENTS

$("findBtn").addEventListener("click", findOutlets);

$("ids").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        findOutlets();
    }
});

$("locationBtn").addEventListener("click", async () => {
    try {
        userLocation = await getGPS();

        $("gpsLabel").textContent = "GPS Connected";

        if (outlets.length) refreshUI();

        map.setView(
            [userLocation.lat, userLocation.lng],
            15
        );

        setStatus("Your location updated.");

    } catch (e) {
        setStatus(e.message, "warn");
    }
});

$("optimizeBtn").addEventListener("click", optimizeRoute);
$("nextBtn").addEventListener("click", navigateNext);
$("copyRouteBtn").addEventListener("click", copyRoute);
$("openRouteBtn").addEventListener("click", openGoogleRoute);
$("fullMapBtn").addEventListener("click", toggleFullMap);

document.querySelectorAll(".nav-item").forEach(btn => {
    btn.addEventListener("click", () => showTab(btn.dataset.tab));
});

$("routeDate").addEventListener("change", async () => {
    if (outlets.length) {
        await loadSharedStatuses();
        refreshUI();
    }
});

window.addEventListener("resize", () => {
    setTimeout(() => {
        map.invalidateSize();

        if (outlets.length) {
            renderLabels(currentDisplayPositions);
        }
    }, 150);
});
