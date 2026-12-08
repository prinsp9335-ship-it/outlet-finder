
// =====================================
// OUTLET ROUTE - MAIN JAVASCRIPT
// =====================================

const SHEET_ID = "1u7RN-0d34sy01gXlJjc16C-ZTOdsQPj94X9NXSWabqo";
const SHEET_TAB = "location";

// Apps Script deploy karne ke baad yahan URL paste karna
const STATUS_API_URL = "PASTE_APPS_SCRIPT_WEB_APP_URL_HERE";

let outlets = [];
let userLocation = null;
let map;
let clusterLayer;
let routeLine = null;
let fullMap = false;

const $ = id => document.getElementById(id);

// Date default
$("routeDate").value = new Date().toLocaleDateString("en-CA");

// =====================================
// BASIC FUNCTIONS
// =====================================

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

function currentDate() {
    return $("routeDate").value;
}

function apiReady() {
    return STATUS_API_URL.startsWith("https://") &&
        !STATUS_API_URL.includes("PASTE_");
}

function getMapURL(o) {
    if (o.link && /^https?:\/\//i.test(o.link)) {
        return o.link;
    }

    return `https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}`;
}

function getNavigationURL(o) {
    return `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}&travelmode=driving`;
}

// =====================================
// GPS
// =====================================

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

// =====================================
// MAP INITIALIZATION
// =====================================

map = L.map("map").setView([28.4595, 77.0266], 12);

L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap"
    }
).addTo(map);

// Clustering prevents overlapping markers
clusterLayer = L.markerClusterGroup({
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    maxClusterRadius: 42,

    iconCreateFunction(cluster) {

        const count = cluster.getChildCount();

        let size = count < 10
            ? "cluster-small"
            : count < 50
                ? "cluster-medium"
                : "cluster-large";

        return L.divIcon({
            html: `<div class="${size}">${count}</div>`,
            className: ""
        });
    }
});

map.addLayer(clusterLayer);

// =====================================
// ROUTE FUNCTIONS
// =====================================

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

// =====================================
// NUMBERED MAP MARKERS
// =====================================

function createPin(o, index) {

    const next = index === nextPendingIndex();

    let state = "";

    if (o.deliveryStatus === "DELIVERED") {
        state = "delivered";
    } else if (o.deliveryStatus === "SKIPPED") {
        state = "skipped";
    } else if (next) {
        state = "next";
    }

    return L.divIcon({
        className: "",
        html: `<div class="pin-dot ${state}">${index + 1}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
    });
}

// =====================================
// RENDER MAP
// =====================================

function renderMap() {

    clusterLayer.clearLayers();

    if (routeLine) {
        map.removeLayer(routeLine);
        routeLine = null;
    }

    let bounds = [];

    if (userLocation) {

        L.circleMarker(
            [userLocation.lat, userLocation.lng],
            {
                radius: 8,
                color: "white",
                weight: 3,
                fillColor: "#1769e0",
                fillOpacity: 1
            }
        )
        .addTo(clusterLayer)
        .bindPopup("Your Current Location");

        bounds.push([
            userLocation.lat,
            userLocation.lng
        ]);
    }

    outlets.forEach((o, index) => {

        const marker = L.marker(
            [o.lat, o.lng],
            { icon: createPin(o, index) }
        );

        const status = o.deliveryStatus || "PENDING";

        marker.bindPopup(`
            <div class="popup-title">
                ${index + 1}. ${escapeHTML(o.name)}
            </div>

            <div class="popup-meta">
                Outlet ID: ${escapeHTML(o.id)}<br>
                ${escapeHTML(o.address || "Address unavailable")}<br>
                <b>Status: ${status}</b><br><br>

                <a href="${getNavigationURL(o)}"
                   target="_blank"
                   rel="noopener">
                   Navigate to Outlet
                </a>
            </div>
        `);

        clusterLayer.addLayer(marker);

        bounds.push([o.lat, o.lng]);
    });

    let coordinates = [];

    if (userLocation) {
        coordinates.push([
            userLocation.lat,
            userLocation.lng
        ]);
    }

    outlets.forEach(o => {
        coordinates.push([o.lat, o.lng]);
    });

    if (coordinates.length > 1) {

        routeLine = L.polyline(coordinates, {
            color: "#1769e0",
            weight: 3,
            opacity: 0.55,
            dashArray: "6 7"
        }).addTo(map);
    }

    if (bounds.length) {
        map.fitBounds(bounds, {
            padding: [35, 35],
            maxZoom: 15
        });
    }

    setTimeout(() => map.invalidateSize(), 150);
}

// =====================================
// COUNTERS
// =====================================

function updateCounters() {

    $("total").textContent = outlets.length;

    $("delivered").textContent =
        outlets.filter(o => o.deliveryStatus === "DELIVERED").length;

    $("skipped").textContent =
        outlets.filter(o => o.deliveryStatus === "SKIPPED").length;

    $("pending").textContent =
        outlets.filter(o =>
            !o.deliveryStatus ||
            o.deliveryStatus === "PENDING"
        ).length;
}

// =====================================
// OUTLET LIST
// =====================================

function createOutletHTML(o, index, actions = true) {

    const status = o.deliveryStatus || "PENDING";

    const css =
        status === "DELIVERED" ? "delivered" :
        status === "SKIPPED" ? "skipped" : "";

    return `
    <div class="item ${css}">

        <div class="number">${index + 1}</div>

        <div class="item-content">

            <div class="item-name">
                ${escapeHTML(o.name)}
            </div>

            <div class="item-meta">
                Outlet ID: ${escapeHTML(o.id)}<br>
                ${escapeHTML(o.address || "Address unavailable")}
            </div>

            <span class="pill">${status}</span>

            <div class="item-meta">
                <a href="${getMapURL(o)}"
                   target="_blank"
                   rel="noopener">
                   📍 Open Location
                </a>
            </div>

        </div>

        ${actions ? `
        <div class="item-actions">

            <button class="light"
                onclick="navigateTo('${escapeHTML(o.id)}')">
                Go
            </button>

            ${status === "DELIVERED" ? `
                <button class="light"
                    onclick="changeStatus('${escapeHTML(o.id)}','PENDING')">
                    Undo
                </button>
            ` : `
                <button class="success"
                    onclick="changeStatus('${escapeHTML(o.id)}','DELIVERED')">
                    Delivered
                </button>
            `}

            ${status === "SKIPPED" ? `
                <button class="light"
                    onclick="changeStatus('${escapeHTML(o.id)}','PENDING')">
                    Unskip
                </button>
            ` : `
                <button class="danger"
                    onclick="changeStatus('${escapeHTML(o.id)}','SKIPPED')">
                    Skip
                </button>
            `}

        </div>
        ` : ""}

    </div>
    `;
}

function renderLists() {

    $("outletList").innerHTML = outlets.length
        ? outlets.map((o, i) =>
            createOutletHTML(o, i)
          ).join("")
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

// =====================================
// SHARED STATUS - JSONP
// =====================================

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
                reject(Error("Could not connect to status server."));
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

            o.deliveryStatus = r
                ? r.status
                : "PENDING";

            o.updatedBy = r?.updatedBy || "";
        });

    } catch (e) {

        setStatus(
            "Shared status refresh failed. Check Apps Script setup.",
            "warn"
        );
    }
}

async function saveSharedStatus(o, status) {

    if (!apiReady()) {
        setStatus(
            "Status is only saved on this phone. Configure Apps Script to share it.",
            "warn"
        );
        return;
    }

    try {

        const result = await callStatusAPI({
            action: "update",
            date: currentDate(),
            outletId: o.id,
            outletName: o.name,
            status: status,
            updatedBy: localStorage.getItem("deliveryBoyName") ||
                       "Delivery Boy"
        });

        if (result.success) {
            setStatus(
                `${o.name} (${o.id}) marked ${status} and synced.`
            );
        }

    } catch (e) {

        setStatus(
            "Status changed on this phone but server sync failed: " + e.message,
            "warn"
        );
    }
}

// =====================================
// DELIVERED / SKIPPED
// =====================================

async function changeStatus(id, status) {

    const outlet = outlets.find(
        o => String(o.id) === String(id)
    );

    if (!outlet) return;

    outlet.deliveryStatus = status;

    refreshUI();

    await saveSharedStatus(outlet, status);
}

// =====================================
// FIND OUTLETS
// =====================================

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
                `https://opensheet.elk.sh/${SHEET_ID}/${encodeURIComponent("location")}`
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
            throw Error(
                "No valid outlets found. Check Outlet ID, Latitude and Longitude."
            );
        }

        if (userLocation) {
            outlets = nearestOrder(outlets, userLocation);
        }

        await loadSharedStatuses();

        refreshUI();

        setStatus(
            `${outlets.length} outlets loaded.` +
            (missing.length
                ? ` Not found: ${missing.join(", ")}.`
                : "") +
            (!apiReady()
                ? " Shared status setup pending."
                : "")
        );

        showTab("mapPanel");

    } catch (e) {

        setStatus(e.message || "Something went wrong.", "error");

    } finally {

        $("findBtn").disabled = false;
        $("findBtn").textContent = "Find Outlets";
    }
}

// =====================================
// ROUTE OPTIMIZATION
// =====================================

// Nearest-neighbour sequence based on straight-line distance.
// It is not a guaranteed shortest road route.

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

    const ordered = nearestOrder(pending, userLocation);

    outlets = [...completed, ...ordered];

    refreshUI();

    setStatus(
        "Pending outlets arranged by nearest distance. Check actual road conditions."
    );
}

// =====================================
// NAVIGATION
// =====================================

function navigateTo(id) {

    const o = outlets.find(
        x => String(x.id) === String(id)
    );

    if (!o) return;

    window.open(
        getNavigationURL(o),
        "_blank"
    );
}

function navigateNext() {

    const index = nextPendingIndex();

    if (index < 0) {
        setStatus("All outlets completed.");
        return;
    }

    navigateTo(outlets[index].id);
}

// =====================================
// COPY COMPLETE ROUTE
// =====================================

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
        setStatus(
            "Copy failed. Open the app using HTTPS and allow clipboard permission.",
            "warn"
        );
    }
}

// =====================================
// OPEN GOOGLE MAPS ROUTE
// =====================================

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
            "Long route: Google Maps waypoint limits may apply. Use Navigate Next Stop or Copy Route for all individual links.",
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

// =====================================
// FULL SCREEN MAP
// =====================================

function toggleFullMap() {

    const panel = $("mapPanel");

    fullMap = !fullMap;

    panel.classList.toggle("map-fullscreen", fullMap);

    $("fullMapBtn").textContent =
        fullMap ? "✕ Close Map" : "⛶ Full Map";

    setTimeout(() => map.invalidateSize(), 200);
}

// =====================================
// BOTTOM NAVIGATION
// =====================================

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
        setTimeout(() => map.invalidateSize(), 150);
    }
}

// =====================================
// BUTTON EVENTS
// =====================================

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

        if (outlets.length) {
            refreshUI();
        }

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
    setTimeout(() => map.invalidateSize(), 100);
});
