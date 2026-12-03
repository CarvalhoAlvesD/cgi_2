import { lookAt, ortho, perspective, vec3, flatten, radians } from "./MV.js";
import * as STACK from "./stack.js";
import { find, draw } from "../scenegraph.js";
import { uploadLights } from "../lights.js";


// ---------------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------------

const DEFAULTS = {
    zoom: 4,              // half the height of the visible region, in world units
    theta: 45,            // fourth view: rotation around Y
    gamma: 35.264,        // fourth view: rotation around X (35.264 = isometric)
    perspective: false    // false = parallel, true = perspective (all views)
};

export const viewSettings = {
    fourViews: true,      // four views at once, or just one
    selectedView: 0,      // the one shown when fourViews is false (0 to 3)
    ...DEFAULTS
};

// Presets of the fourth view, for key 7: [theta, gamma]
const PRESETS = [
    [45, 35.264],         // isometric
    [45, 20],             // dimetric
    [30, 25]              // trimetric
];
let preset = 0;

const NEAR = 0.1;
const FAR = 200;
const FOVY = 45;


// ---------------------------------------------------------------------------
// THE FOUR VIEWS
// Every view is a direction (from the rover towards the eye) and an up vector.
// The rover faces +X, as in the course's reference figure (first-angle):
//  - Front: the eye is at +Z, so the rover's side is seen with +X to the right
//  - Left:  the eye is at -X, so the rover's tail is seen (right of the front view)
//  - Top:   the eye is above, with -Z up on the screen, so +X is to the right
//  - Fourth: the direction comes from theta and gamma
// ---------------------------------------------------------------------------

const MAIN_VIEWS = [
    { name: "Front", direction: [0, 0, 1],  up: [0, 1, 0]  },
    { name: "Left",  direction: [-1, 0, 0], up: [0, 1, 0]  },
    { name: "Top",   direction: [0, 1, 0],  up: [0, 0, -1] }
];

function getView(i) {
    if (i < 3) return MAIN_VIEWS[i];

    const t = radians(viewSettings.theta);
    const g = radians(viewSettings.gamma);

    return {
        direction: [Math.cos(g) * Math.sin(t), Math.sin(g), Math.cos(g) * Math.cos(t)],
        up: [0, 1, 0]
    };
}

// How far the eye is from the rover.
// Parallel: the distance does not change the size, it only has to be large enough
// to keep the scene between the near and far planes.
// Perspective: the distance at which, at the rover, the view shows the same
// region as the parallel one (half height = zoom), so the size stays the same.
function eyeDistance() {
    return viewSettings.perspective
        ? viewSettings.zoom / Math.tan(radians(FOVY / 2))
        : 30;
}

function viewMatrix(i, target) {
    const { direction, up } = getView(i);
    const d = eyeDistance();

    const eye = [
        target[0] + direction[0] * d,
        target[1] + direction[1] * d,
        target[2] + direction[2] * d
    ];

    return lookAt(vec3(...eye), vec3(...target), vec3(...up));
}

function projectionMatrix(aspect) {
    const zoom = viewSettings.zoom;

    if (viewSettings.perspective) {
        return perspective(FOVY, aspect, NEAR, FAR);
    }

    return ortho(-aspect * zoom, aspect * zoom, -zoom, zoom, NEAR, FAR);
}

// Four equal rectangles [x, y, width, height]. The origin is the bottom left corner.
function getViewports(width, height) {
    const halfWidth = Math.floor(width / 2);
    const halfHeight = Math.floor(height / 2);

    return [
        [0, halfHeight, halfWidth, height - halfHeight],                     // Front: upper left
        [halfWidth, halfHeight, width - halfWidth, height - halfHeight],     // Left: upper right
        [0, 0, halfWidth, halfHeight],                                       // Top: lower left
        [halfWidth, 0, width - halfWidth, halfHeight]                        // Fourth: lower right
    ];
}


// ---------------------------------------------------------------------------
// DRAWING
// ---------------------------------------------------------------------------

export function renderViews(gl, program, scene, canvas, drawPrimitive) {
    const width = canvas.width;
    const height = canvas.height;

    // The views look at the rover, wherever it is
    const target = find(scene, "rover").transform.translation;

    // The views to draw and the rectangle of each one
    const shown = viewSettings.fourViews
        ? getViewports(width, height).map((rect, i) => ({ i, rect }))
        : [{ i: viewSettings.selectedView, rect: [0, 0, width, height] }];

    updateLabels(canvas, shown);

    // Clear the whole canvas
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // From here on, drawing and clearing only affect the current view's rectangle
    gl.enable(gl.SCISSOR_TEST);

    for (const { i, rect: [x, y, w, h] } of shown) {
        if (w <= 0 || h <= 0) continue;

        gl.viewport(x, y, w, h);
        gl.scissor(x, y, w, h);
        gl.clear(gl.DEPTH_BUFFER_BIT);          // each view starts with a fresh depth buffer

        const V = viewMatrix(i, target);
        const P = projectionMatrix(w / h);      // the aspect ratio of this view

        gl.useProgram(program);
        gl.uniformMatrix4fv(gl.getUniformLocation(program, "u_projection"), false, flatten(P));

        uploadLights(gl, program, scene, V);    // lights, in this view's camera coordinates

        STACK.loadMatrix(V);
        draw(scene, drawPrimitive);
    }

    gl.disable(gl.SCISSOR_TEST);
}


// ---------------------------------------------------------------------------
// LABELS
// ---------------------------------------------------------------------------

function labelText(i) {
    const projection = viewSettings.perspective ? "perspective" : "parallel";

    if (i < 3) return `${MAIN_VIEWS[i].name} (${projection})`;

    const theta = `θ = ${viewSettings.theta.toFixed(1)}°`;
    const gamma = `γ = ${viewSettings.gamma.toFixed(1)}°`;

    // In perspective the fourth view is no longer axonometric
    if (viewSettings.perspective) return `Fourth view (perspective) | ${theta} | ${gamma}`;

    // How much each world axis is shortened: the length of the projection of each
    // unit vector, read from the first two rows of the view matrix (the screen's
    // x and y axes, in world coordinates).
    // Equal for all three axes: isometric. Equal for two: dimetric. Else trimetric.
    const V = viewMatrix(3, [0, 0, 0]);
    const s = [0, 1, 2].map(k => Math.hypot(V[0][k], V[1][k]));

    const same = (a, b) => Math.abs(a - b) < 0.005;
    const equalPairs = [same(s[0], s[1]), same(s[1], s[2]), same(s[0], s[2])].filter(Boolean).length;
    const type = equalPairs === 3 ? "isometric" : equalPairs === 1 ? "dimetric" : "trimetric";

    return `Axonometric - ${type} | ${theta} | ${gamma} | (${s.map(x => x.toFixed(2)).join(" : ")})`;
}

// One text on the top left corner of each view being shown
function updateLabels(canvas, shown) {
    let overlay = document.getElementById("view-labels");

    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "view-labels";
        overlay.style.cssText = "position: fixed; inset: 0; pointer-events: none; z-index: 1000;";
        document.body.appendChild(overlay);
    }

    overlay.innerHTML = "";

    const box = canvas.getBoundingClientRect();
    const scaleX = box.width / canvas.width;
    const scaleY = box.height / canvas.height;

    for (const { i, rect: [x, y, w, h] } of shown) {
        const label = document.createElement("div");

        label.textContent = labelText(i);
        label.style.cssText =
            "position: absolute; color: white; background: rgba(0, 0, 0, 0.65);" +
            "padding: 5px 8px; border-radius: 4px; font-family: monospace;" +
            "font-size: 13px; white-space: nowrap;" +
            `left: ${box.left + x * scaleX + 10}px;` +
            `top: ${box.top + (canvas.height - y - h) * scaleY + 10}px;`;

        overlay.appendChild(label);
    }
}


// ---------------------------------------------------------------------------
// KEYBOARD AND MOUSE WHEEL
// ---------------------------------------------------------------------------

export function onViewKey(key) {
    switch (key) {
        case "0":                               // one view / four views
            viewSettings.fourViews = !viewSettings.fourViews;
            break;

        case "1": case "2": case "3": case "4": // Front, Left, Top, Fourth
            viewSettings.selectedView = Number(key) - 1;
            viewSettings.fourViews = false;
            break;

        case "7":                               // next axonometric preset
            preset = (preset + 1) % PRESETS.length;
            [viewSettings.theta, viewSettings.gamma] = PRESETS[preset];
            break;

        case "9":                               // parallel / perspective
            viewSettings.perspective = !viewSettings.perspective;
            break;

        case "ArrowLeft":
            viewSettings.theta -= 5;
            break;

        case "ArrowRight":
            viewSettings.theta += 5;
            break;

        case "ArrowUp":
            viewSettings.gamma = Math.min(89, viewSettings.gamma + 5);
            break;

        case "ArrowDown":
            viewSettings.gamma = Math.max(-89, viewSettings.gamma - 5);
            break;

        case "r":                               // back to the initial zoom and projection
            Object.assign(viewSettings, DEFAULTS);
            preset = 0;
            break;
    }
}

// deltaY > 0 when the wheel is scrolled down: zoom out
export function onViewWheel(deltaY) {
    viewSettings.zoom *= deltaY > 0 ? 1.1 : 0.9;
    viewSettings.zoom = Math.max(1, Math.min(30, viewSettings.zoom));
}
 