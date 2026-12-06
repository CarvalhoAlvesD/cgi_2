import { lookAt, ortho, perspective, flatten, radians } from "./libs/MV.js";
import * as STACK from "./libs/stack.js";
import { find, draw } from "./scenegraph.js";
import { uploadLights } from "./lights.js";


// ---------------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------------

export const viewSettings = {
    fourViews: true,      // four views at once, or just one
    selectedView: 0       // the one shown when fourViews is false (0 to 3)
};

// The initial values of the rest of the settings. It is called right below, when
// the program starts, and again when the key R is pressed.
function resetSettings() {
    viewSettings.zoom = 4;              // half the height of the visible region, in world units
    viewSettings.theta = 45;            // fourth view: rotation around Y
    viewSettings.gamma = 35.264;        // fourth view: rotation around X (35.264 = isometric)
    viewSettings.perspective = false;   // false = parallel, true = perspective (all views)
}

resetSettings();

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

    // The direction from the rover to the camera, as x, y and z:
    //  - gamma lifts the camera: y is how high it is
    //  - cos(gamma) is what is left for the ground, and theta turns it around the rover
    const x = Math.cos(g) * Math.sin(t);
    const y = Math.sin(g);
    const z = Math.cos(g) * Math.cos(t);

    return {
        direction: [x, y, z],
        up: [0, 1, 0]
    };
}

// How far the eye is from the rover.
// Parallel: the distance does not change the size, it only has to be large enough
// to keep the scene between the near and far planes.
// Perspective: the distance at which, at the rover, the view shows the same
// region as the parallel one (half height = zoom), so the size stays the same.
function eyeDistance() {
    if (viewSettings.perspective) {
        return viewSettings.zoom / Math.tan(radians(FOVY / 2));
    }

    return 30;
}

function viewMatrix(i, target) {
    const view = getView(i);
    const direction = view.direction;
    const up = view.up;

    const d = eyeDistance();

    const eye = [
        target[0] + direction[0] * d,
        target[1] + direction[1] * d,
        target[2] + direction[2] * d
    ];

    return lookAt(eye, target, up);
}

function projectionMatrix(aspect) {
    const zoom = viewSettings.zoom;

    if (viewSettings.perspective) {
        return perspective(FOVY, aspect, NEAR, FAR);
    }

    // Parallel: ortho(left, right, bottom, top, near, far) is the BOX of the world
    // that appears on the screen, seen from the camera (which looks along -Z):
    //  - horizontally from -aspect * zoom to +aspect * zoom
    //  - vertically from -zoom to +zoom
    //  - in depth, from NEAR to FAR in front of the camera
    // Everything outside the box is cut. The box has the same shape as the view's
    // rectangle (that is why the width uses the aspect), so nothing is stretched.
    const left = -aspect * zoom;
    const right = aspect * zoom;
    const bottom = -zoom;
    const top = zoom;

    return ortho(left, right, bottom, top, NEAR, FAR);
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

    // The views to draw: the number of each one (0 to 3) and its rectangle [x, y, w, h]
    const shown = [];

    if (viewSettings.fourViews) {
        const rects = getViewports(width, height);

        for (let i = 0; i < 4; i++) {
            shown.push({ i: i, rect: rects[i] });
        }
    } else {
        shown.push({ i: viewSettings.selectedView, rect: [0, 0, width, height] });
    }

    updateLabels(shown, height);

    // Clear the whole canvas
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    for (const view of shown) {
        const i = view.i;
        const x = view.rect[0];
        const y = view.rect[1];
        const w = view.rect[2];
        const h = view.rect[3];

        if (w <= 0 || h <= 0) continue;

        gl.viewport(x, y, w, h);

        const V = viewMatrix(i, target);
        const P = projectionMatrix(w / h);      // the aspect ratio of this view

        gl.useProgram(program);
        gl.uniformMatrix4fv(gl.getUniformLocation(program, "u_projection"), false, flatten(P));

        uploadLights(gl, program, scene, V);    // lights, in this view's camera coordinates

        STACK.loadMatrix(V);
        draw(scene, drawPrimitive);
    }
}


// ---------------------------------------------------------------------------
// LABELS
// ---------------------------------------------------------------------------

function labelText(i) {
    let projection = "parallel";
    if (viewSettings.perspective) {
        projection = "perspective";
    }

    if (i < 3) return `${MAIN_VIEWS[i].name} (${projection})`;

    const theta = viewSettings.theta.toFixed(1);
    const gamma = viewSettings.gamma.toFixed(1);

    // In perspective the fourth view is no longer axonometric
    if (viewSettings.perspective) {
        return `Fourth view (perspective) | θ = ${theta}° | γ = ${gamma}°`;
    }

    // How much is each world axis shortened on the screen? A unit segment along an
    // axis looks shorter than 1 because we see it at an angle. The first two rows
    // of the view matrix are the screen's x and y axes (in world coordinates), so
    // the length on the screen of each axis is read from them.
    const V = viewMatrix(3, [0, 0, 0]);
    const sx = Math.hypot(V[0][0], V[1][0]);     // the X axis
    const sy = Math.hypot(V[0][1], V[1][1]);     // the Y axis
    const sz = Math.hypot(V[0][2], V[1][2]);     // the Z axis

    // Are two lengths equal? (0.005 because we only show two decimals)
    function same(a, b) {
        return Math.abs(a - b) < 0.005;
    }

    let type = "trimetric";                       // all three different
    if (same(sx, sy) && same(sy, sz)) {
        type = "isometric";                       // all three equal
    } else if (same(sx, sy) || same(sy, sz) || same(sx, sz)) {
        type = "dimetric";                        // two equal
    }

    return `Axonometric - ${type} | θ = ${theta}° | γ = ${gamma}° | ` +
           `(${sx.toFixed(2)} : ${sy.toFixed(2)} : ${sz.toFixed(2)})`;
}

// The four texts, one for each view. They are created the first time they are needed,
// so index.html and style.css do not need anything.
const labels = [];

function createLabels() {
    for (let i = 0; i < 4; i++) {
        const label = document.createElement("div");

        label.style.position = "absolute";
        label.style.display = "none";
        label.style.color = "white";
        label.style.background = "rgba(0, 0, 0, 0.65)";
        label.style.padding = "5px 8px";
        label.style.borderRadius = "4px";
        label.style.fontFamily = "monospace";
        label.style.fontSize = "13px";
        label.style.whiteSpace = "nowrap";
        label.style.pointerEvents = "none";     // the mouse goes through it

        document.body.appendChild(label);
        labels.push(label);
    }
}

// Shows one text on the top left corner of each view being drawn.
function updateLabels(shown, canvasHeight) {

    if (labels.length === 0) {
        createLabels();
    }

    for (let i = 0; i < 4; i++) {
        labels[i].style.display = "none";
    }

    for (const view of shown) {
        const i = view.i;
        const x = view.rect[0];
        const y = view.rect[1];
        const h = view.rect[3];

        const label = labels[i];

        label.textContent = labelText(i);
        label.style.display = "block";
        label.style.left = (x + 10) + "px";
        label.style.top = (canvasHeight - y - h + 10) + "px";   // WebGL measures y from the bottom, the page from the top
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
            viewSettings.theta = PRESETS[preset][0];
            viewSettings.gamma = PRESETS[preset][1];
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
            resetSettings();
            preset = 0;
            break;
    }
}

// deltaY > 0 when the wheel is scrolled down: zoom out
export function onViewWheel(deltaY) {
    if (deltaY > 0) {
        viewSettings.zoom = viewSettings.zoom * 1.1;     // zoom out
    } else {
        viewSettings.zoom = viewSettings.zoom * 0.9;     // zoom in
    }

    // keep it between 1 and 30
    viewSettings.zoom = Math.max(1, Math.min(30, viewSettings.zoom));
}
 