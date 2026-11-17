
import {
    mat4,
    mult,
    translate,
    rotateX,
    rotateY,
    lookAt,
    ortho,
    perspective,
    vec3,
    vec4,
    flatten
} from "./MV.js";

import * as STACK from "./stack.js";
import { find, draw, transform } from "../scenegraph.js";


// ---------------------------------------------------------------------------
// VIEW SETTINGS
// ---------------------------------------------------------------------------

export const viewSettings = {
    fourViews: true,
    selectedView: 0,
    perspective: false,
    zoom: 6,
    theta: 45,
    gamma: 25
};

let axonometricPreset = 0;

const axonometricPresets = [
    { theta: 45, gamma: 25 }, // Isometric
    { theta: 45, gamma: 20 }, // Dimetric
    { theta: 30, gamma: 25 }  // Trimetric
];

// Independent pan offsets for each camera.
const viewPans = [
    [0, 0], // Front
    [0, 0], // Left
    [0, 0], // Top
    [0, 0]  // Axonometric
];

let panDrag = null;

const mainViews = [
    {
        name: "Front",
        direction: [1, 0, 0],
        up: [0, 1, 0]
    },
    {
        name: "Left",
        direction: [0, 0, 1],
        up: [0, 1, 0]
    },
    {
        name: "Top",
        direction: [0, 1, 0],
        up: [1, 0, 0]
    }
];


// ---------------------------------------------------------------------------
// HELPERS
// ---------------------------------------------------------------------------
function getWorldPosition(scene, name) {

    const target = find(scene, name);

    if (!target) return null;

    // Collect the node and all its parents.
    const chain = [];

    for (let n = target; n !== null; n = n.parent) {
        chain.push(n);
    }

    // Build the transformation from local to world coordinates.
    let M = mat4();

    for (let i = chain.length - 1; i >= 0; i--) {
        M = mult(M, transform(chain[i]));
    }

    // The origin of the headlight node is its light position.
    const p = mult(M, vec4(0, 0, 0, 1));

    return vec4(p[0], p[1], p[2], 1);
}

function getWorldDirection(scene, name) {
    const target = find(scene, name);
    if (!target) return null;

    const chain = [];
    for (let n = target; n !== null; n = n.parent) {
        chain.push(n);
    }

    let M = mat4();
    for (let i = chain.length - 1; i >= 0; i--) {
        M = mult(M, transform(chain[i]));
    }

    // Local positive X is the headlight's forward direction.
    const d = mult(M, vec4(0, -1, 0, 0));

    return vec3(d[0], d[1], d[2]);
}


function deg2rad(degrees) {
    return degrees * Math.PI / 180;
}


function roverTarget(scene) {
    const rover = find(scene, "rover");

    return rover ? rover.transform.translation : [0, 0, 0];
}


function perspectiveDistance() {
    return viewSettings.zoom / Math.tan(deg2rad(45 / 2));
}


// ---------------------------------------------------------------------------
// CAMERA MATRICES
// ---------------------------------------------------------------------------

function mainViewMatrix(view, target, distance) {

    const eye = [
        target[0] + view.direction[0] * distance,
        target[1] + view.direction[1] * distance,
        target[2] + view.direction[2] * distance
    ];

    return lookAt(
        vec3(...eye),
        vec3(...target),
        vec3(...view.up)
    );
}


function fourthViewMatrix(target, distance) {

    const rotation = mult(
        rotateX(viewSettings.gamma),
        rotateY(-viewSettings.theta)
    );

    const centering = translate(
        -target[0],
        -target[1],
        -target[2]
    );

    return mult(
        translate(0, 0, -distance),
        mult(rotation, centering)
    );
}


// ---------------------------------------------------------------------------
// PROJECTION
// ---------------------------------------------------------------------------

function projectionMatrix(aspect) {

    const near = 0.1;
    const far = 200;

    if (viewSettings.perspective) {
        return perspective(45, aspect, near, far);
    }

    const halfHeight = viewSettings.zoom;
    const halfWidth = halfHeight * aspect;

    return ortho(
        -halfWidth,
        halfWidth,
        -halfHeight,
        halfHeight,
        near,
        far
    );
}


// ---------------------------------------------------------------------------
// VIEWPORT LAYOUT
// ---------------------------------------------------------------------------

function getViewports(width, height) {

    const halfWidth = Math.floor(width / 2);
    const halfHeight = Math.floor(height / 2);

    return [
        // Front: upper left
        [0, halfHeight, halfWidth, height - halfHeight],

        // Left: upper right
        [halfWidth, halfHeight, width - halfWidth, height - halfHeight],

        // Top: lower left
        [0, 0, halfWidth, halfHeight],

        // Fourth view: lower right
        [halfWidth, 0, width - halfWidth, halfHeight]
    ];
}


// ---------------------------------------------------------------------------
// DRAW ONE VIEW
// ---------------------------------------------------------------------------

function drawScene(gl, program, scene, V, P, drawPrimitive) {

    gl.useProgram(program);

    gl.uniformMatrix4fv(
        gl.getUniformLocation(program, "u_projection"),
        false,
        flatten(P)
    );

    // Reset the matrix stack for every view.
    STACK.loadMatrix(V);

    draw(scene, drawPrimitive);
}


// ---------------------------------------------------------------------------
// SUN
// ---------------------------------------------------------------------------

let sunElevation = 0;
let sunAzimuth = 0;

function getSunDirection() {
    const e = deg2rad(sunElevation);
    const a = deg2rad(sunAzimuth);

    return vec3(
        Math.cos(e) * Math.cos(a),
        Math.sin(e),
        Math.cos(e) * Math.sin(a)
    );
}

// ---------------------------------------------------------------------------
// RENDER ALL VIEWS
// ---------------------------------------------------------------------------

export function renderViews(gl, program, scene, canvas, drawPrimitive) {
    const width = canvas.width;
    const height = canvas.height;

    const target = roverTarget(scene);
    const viewports = getViewports(width, height);

    const indices = viewSettings.fourViews
        ? [0, 1, 2, 3]
        : [viewSettings.selectedView];


    // Clear the entire canvas.
    gl.disable(gl.SCISSOR_TEST);

    gl.viewport(0, 0, width, height);

    gl.clear(
        gl.COLOR_BUFFER_BIT |
        gl.DEPTH_BUFFER_BIT
    );


    // Enable scissoring so each view has its own viewport.
    gl.enable(gl.SCISSOR_TEST);


    for (const i of indices) {

        const viewport = viewSettings.fourViews
            ? viewports[i]
            : [0, 0, width, height];

        const [x, y, w, h] = viewport;

        if (w <= 0 || h <= 0) continue;


        gl.viewport(x, y, w, h);

        gl.scissor(x, y, w, h);

        // Clear depth separately for each viewport.
        gl.clear(gl.DEPTH_BUFFER_BIT);


        // Calculate this viewport's aspect ratio.
        const aspect = w / h;


        // Camera distance.
        const distance = viewSettings.perspective
            ? perspectiveDistance()
            : 30;


        // Select the correct camera.
        let V = i < 3
            ? mainViewMatrix(mainViews[i], target, distance)
            : fourthViewMatrix(target, distance);

        // Apply this view's pan offset.
        V = mult(
            translate(viewPans[i][0], viewPans[i][1], 0),
            V
        );

        const headlightRight = getWorldPosition(scene, "headlight_r");
        const headlightLeft = getWorldPosition(scene, "headlight_l");
        const rightCamera = mult(V, headlightRight);
        const leftCamera = mult(V, headlightLeft);

        const rightWorldDir = getWorldDirection(scene, "headlight_r");
        const leftWorldDir = getWorldDirection(scene, "headlight_l");

        const rightCameraDir = mult(
            V, vec4(rightWorldDir[0], rightWorldDir[1], rightWorldDir[2], 0)
        );

        const leftCameraDir = mult(
            V, vec4(leftWorldDir[0], leftWorldDir[1], leftWorldDir[2], 0)
        );

        gl.useProgram(program);

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_headlight_positions[0]"),
            vec3(rightCamera[0], rightCamera[1], rightCamera[2])
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_headlight_positions[1]"),
            vec3(leftCamera[0], leftCamera[1], leftCamera[2])
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_headlight_ambient"),
            vec3(0.05, 0.05, 0.05)
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_headlight_diffuse"),
            vec3(1.0, 1.0, 0.85)
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_headlight_specular"),
            vec3(1.0, 1.0, 1.0)
        );

        gl.uniform1f(
            gl.getUniformLocation(program, "u_headlight_cutoff"),
            Math.cos(15 * Math.PI / 180)
        );

        gl.uniform1f(
            gl.getUniformLocation(program, "u_headlight_outer_cutoff"),
            Math.cos(22 * Math.PI / 180)
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_headlight_directions[0]"),
            vec3(rightCameraDir[0], rightCameraDir[1], rightCameraDir[2])
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_headlight_directions[1]"),
            vec3(leftCameraDir[0], leftCameraDir[1], leftCameraDir[2])
        );

        gl.uniform1f(
            gl.getUniformLocation(program, "u_headlight_range"),
            8.0
        );

        
        // Sun direction in world coordinates.
        const sunWorld = getSunDirection();

        // Transform direction into this camera's coordinates.
        // w = 0 means this is a direction, not a position.
        const sunCamera = mult(
            V,
            vec4(
                sunWorld[0],
                sunWorld[1],
                sunWorld[2],
                0
            )
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_sun_direction"),
            vec3(
                sunCamera[0],
                sunCamera[1],
                sunCamera[2]
            )
        );

        gl.uniform3fv(
        gl.getUniformLocation(program, "u_sun_ambient"),
        vec3(0.2, 0.2, 0.2)
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_sun_diffuse"),
            vec3(0.8, 0.8, 0.8)
        );

        gl.uniform3fv(
            gl.getUniformLocation(program, "u_sun_specular"),
            vec3(0.5, 0.5, 0.5)
        );

        // Calculate projection for this viewport.
        const P = projectionMatrix(aspect);


        // Draw this view.
        drawScene(
            gl,
            program,
            scene,
            V,
            P,
            drawPrimitive
        );
    }


    gl.disable(gl.SCISSOR_TEST);
}


// ---------------------------------------------------------------------------
// KEYBOARD CONTROLS
// ---------------------------------------------------------------------------

export function onViewKey(key) {

    switch (key) {

        case "0":
            viewSettings.fourViews = !viewSettings.fourViews;
            break;


        case "1":
        case "2":
        case "3":
        case "4":

            viewSettings.selectedView = Number(key) - 1;
            viewSettings.fourViews = false;

            break;


        case "7":

            axonometricPreset =
                (axonometricPreset + 1) % axonometricPresets.length;

            viewSettings.theta =
                axonometricPresets[axonometricPreset].theta;

            viewSettings.gamma =
                axonometricPresets[axonometricPreset].gamma;

            break;


        case "9":

            viewSettings.perspective = !viewSettings.perspective;

            break;


        case "ArrowLeft":

            viewSettings.theta -= 5;

            break;


        case "ArrowRight":

            viewSettings.theta += 5;

            break;


        case "ArrowUp":

            viewSettings.gamma =
                Math.min(89, viewSettings.gamma + 5);

            break;


        case "ArrowDown":

            viewSettings.gamma =
                Math.max(-89, viewSettings.gamma - 5);

            break;


        case "r":

            viewSettings.zoom = 6;
            viewSettings.theta = 45;
            viewSettings.gamma = 35.264;
            viewSettings.perspective = false;

            axonometricPreset = 0;

            viewPans.forEach(pan => {
                pan[0] = 0;
                pan[1] = 0;
            })

            break;
    }
}


// ---------------------------------------------------------------------------
// MOUSE WHEEL
// ---------------------------------------------------------------------------

export function onViewWheel(deltaY) {

    viewSettings.zoom *= deltaY > 0 ? 1.1 : 0.9;

    viewSettings.zoom = Math.max(
        1,
        Math.min(30, viewSettings.zoom)
    );
}

// ---------------------------------------------------------------------------
// MIDDLE MOUSE PAN
// ---------------------------------------------------------------------------

export function onViewPanStart(x, y, button, width, height) {

    // Only middle mouse button.
    if (button !== 1) return;

    let viewIndex;

    if (viewSettings.fourViews) {

        // Determine which quadrant the mouse is in.
        const left = x < width / 2;
        const top = y < height / 2;

        if (top && left) viewIndex = 0;       // Front
        else if (top && !left) viewIndex = 1;  // Left
        else if (!top && left) viewIndex = 2;  // Top
        else viewIndex = 3;                    // Axonometric

    } else {

        viewIndex = viewSettings.selectedView;
    }

    panDrag = {
        viewIndex,
        lastX: x,
        lastY: y,
        viewportHeight: viewSettings.fourViews
            ? height / 2
            : height
    };
}


export function onViewPanMove(x, y) {

    if (!panDrag) return;

    const dx = x - panDrag.lastX;
    const dy = y - panDrag.lastY;

    panDrag.lastX = x;
    panDrag.lastY = y;

    // World units represented by one screen pixel.
    const worldPerPixel = viewSettings.perspective
        ? 2 * perspectiveDistance() * Math.tan(deg2rad(45 / 2))
            / panDrag.viewportHeight
        : 2 * viewSettings.zoom / panDrag.viewportHeight;

    const i = panDrag.viewIndex;

    viewPans[i][0] += dx * worldPerPixel;
    viewPans[i][1] -= dy * worldPerPixel;
}

export function onViewPanEnd() {
    panDrag = null;
}