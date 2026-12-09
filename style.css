
:root {
    --navy: #101b2d;
    --blue: #1769e0;
    --green: #16a36a;
    --bg: #f3f6fb;
    --muted: #667085;
}

* {
    box-sizing: border-box;
}

body {
    margin: 0;
    background: var(--bg);
    font-family: Arial, sans-serif;
    color: #182230;
}

header {
    background: var(--navy);
    color: white;
    padding: 16px;
    position: sticky;
    top: 0;
    z-index: 1001;
}

.header-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
}

header h1 {
    font-size: 19px;
    margin: 0;
}

header small {
    color: #b9c6d8;
}

.wrap {
    max-width: 900px;
    margin: auto;
    padding: 12px;
}

.panel {
    background: white;
    border-radius: 14px;
    padding: 14px;
    margin-bottom: 12px;
    box-shadow: 0 3px 14px #14213a0c;
}

label {
    display: block;
    font-weight: bold;
    font-size: 14px;
    margin-bottom: 8px;
}

textarea {
    width: 100%;
    min-height: 86px;
    border: 1px solid #d7deea;
    border-radius: 10px;
    padding: 12px;
    font: 16px Arial;
    resize: vertical;
}

button {
    border: none;
    border-radius: 10px;
    padding: 12px 14px;
    font-size: 14px;
    font-weight: bold;
    cursor: pointer;
}

button:disabled {
    opacity: .55;
}

.primary {
    background: var(--blue);
    color: white;
    width: 100%;
    margin-top: 10px;
}

.secondary {
    background: #eaf1ff;
    color: #1555b7;
}

.success {
    background: #e5f7ef;
    color: #087748;
}

.warning {
    background: #fff3d6;
    color: #805500;
}

.danger {
    background: #ffe9e9;
    color: #b42318;
}

.actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 9px;
}

.status {
    font-size: 13px;
    padding: 10px;
    border-radius: 9px;
    background: #edf4ff;
    color: #174ea6;
    margin-top: 10px;
}

.stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
}

.stat {
    background: #f6f8fc;
    border-radius: 10px;
    padding: 10px;
    text-align: center;
}

.stat b {
    display: block;
    font-size: 20px;
}

.stat span {
    font-size: 11px;
    color: var(--muted);
}

#map {
    height: 52vh;
    min-height: 340px;
    border-radius: 12px;
    z-index: 1;
}

/* Two section tabs */

.section-tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-bottom: 12px;
    background: white;
    padding: 6px;
    border-radius: 12px;
    box-shadow: 0 3px 14px #14213a0c;
}

.section-tab {
    background: #f1f4f9;
    color: #526078;
    padding: 12px 8px;
}

.section-tab.active {
    background: var(--navy);
    color: white;
}

.content-section {
    display: none;
}

.content-section.active {
    display: block;
}

/* Full screen map */

#mapSection.map-fullscreen {
    position: fixed;
    inset: 0;
    z-index: 3000;
    margin: 0;
    padding: 12px;
    border-radius: 0;
    display: flex;
    flex-direction: column;
    background: white;
}

#mapSection.map-fullscreen .section-heading {
    flex: 0 0 auto;
}

#mapSection.map-fullscreen #map {
    flex: 1;
    height: auto;
    min-height: 0;
    border-radius: 10px;
}

body.map-is-fullscreen {
    overflow: hidden;
}

.section-heading {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
}

.section-heading label {
    margin: 0;
}

.fullscreen-btn {
    background: #172b4d;
    color: white;
    padding: 9px 11px;
    font-size: 12px;
    white-space: nowrap;
}

.stop-list {
    display: flex;
    flex-direction: column;
    gap: 9px;
    margin-top: 10px;
}

.stop {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    border: 1px solid #e7ebf2;
    border-radius: 11px;
    padding: 11px;
    background: white;
}

.stop.done {
    background: #f0fbf5;
    border-color: #b6e5ca;
}

.stop.skipped {
    opacity: .6;
}

.stop-no {
    width: 30px;
    height: 30px;
    flex: 0 0 30px;
    border-radius: 50%;
    background: #172b4d;
    color: white;
    display: grid;
    place-items: center;
    font-weight: bold;
}

.stop.done .stop-no {
    background: var(--green);
}

.stop-main {
    min-width: 0;
    flex: 1;
}

.stop-name {
    font-weight: bold;
    font-size: 14px;
}

.stop-meta {
    font-size: 12px;
    color: var(--muted);
    margin-top: 4px;
    line-height: 1.5;
}

.stop-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.stop-actions button {
    padding: 7px 9px;
    font-size: 11px;
}

.tag {
    display: inline-block;
    font-size: 10px;
    padding: 4px 7px;
    border-radius: 20px;
    background: #eef2f7;
    margin-top: 5px;
}

.empty {
    color: var(--muted);
    font-size: 13px;
    text-align: center;
    padding: 18px;
}

/* Map outlet labels */

.pin {
    display: flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
}

.pin-num {
    width: 27px;
    height: 27px;
    border-radius: 50%;
    background: #172b4d;
    color: white;
    border: 2px solid white;
    box-shadow: 0 1px 5px #0005;
    display: grid;
    place-items: center;
    font-size: 12px;
    font-weight: bold;
}

.pin-name {
    max-width: 150px;
    overflow: hidden;
    text-overflow: ellipsis;
    background: white;
    border: 1px solid #b9c8dc;
    color: #172b4d;
    padding: 4px 7px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: bold;
}

.pin.done .pin-num {
    background: var(--green);
}

.pin.active .pin-num {
    background: #f59e0b;
    color: #111;
}

.you-pin {
    background: #1769e0;
    border: 2px solid white;
    border-radius: 50%;
    width: 18px;
    height: 18px;
    box-shadow: 0 1px 5px #0005;
}

@media (min-width: 760px) {
    .layout {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        align-items: start;
    }

    #map {
        height: 620px;
    }
}

@media (max-width: 380px) {
    .pin-name {
        max-width: 105px;
    }

    .actions {
        grid-template-columns: 1fr;
    }
}
