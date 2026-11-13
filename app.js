
import {
    loadShadersFromURLS,
    buildProgramFromSources,
    setupWebGL
} from "./libs/utils.js";

import { flatten } from "./libs/MV.js";

import {
    viewSettings,
    renderViews,
    onViewKey,
    onViewWheel
} from "./libs/views.js";

import * as CUBE from "./libs/objects/cube.js";
import * as SPHERE from "./libs/objects/sphere.js";
import * as CYLINDER from "./libs/objects/cylinder.js";
import * as PYRAMID from "./libs/objects/pyramid.js";
import * as TORUS from "./libs/objects/torus.js";

import {
    node,
    leaf,
    find,
    count_primitives
} from "./scenegraph.js";

/** @type {HTMLCanvasElement} */
let canvas;

/** @type {WebGL2RenderingContext} */
let gl;

let program;
let scene;

const PRIMITIVES = {
    cube: CUBE,
    sphere: SPHERE,
    cylinder: CYLINDER,
    pyramid: PYRAMID,
    torus: TORUS
};

// Rover movement settings
let turningSpeed = 80;
let turningAngle = 0;

let wd = 0.5;
let speed = 2;

const GROUND_Y = 0.4;
const GROUND_THICKNESS = 0.1;


// ---------------------------------------------------------------------------
// SCENE CONSTRUCTION
// ---------------------------------------------------------------------------

function build_ground() {
    const tiles = [];
    const tile_size = 2;
    const half_count = 10;

    const light = [0.63, 0.31, 0.17, 1.0];
    const dark = [0.55, 0.25, 0.14, 1.0];

    for (let i = -half_count; i < half_count; i++) {
        for (let j = -half_count; j < half_count; j++) {
            const is_even = (i + j) % 2 == 0;
            const color = is_even ? light : dark;

            const x = (i + 0.5) * tile_size;
            const z = (j + 0.5) * tile_size;

            tiles.push(
                leaf(`tile_${i}_${j}`, "cube", color, {
                    t: [x, GROUND_Y - GROUND_THICKNESS / 2, z],
                    s: [tile_size, GROUND_THICKNESS, tile_size]
                })
            );
        }
    }

    return node("ground", {}, tiles);
}


function build_hubcap(name, side) {
    return node(name, {
        t: [0, side * 0.067, 0]
    }, [
        leaf(`${name}_vertical`, "cube", [0.88, 0.86, 0.80, 1], {
            s: [0.05, 0.008, 0.45]
        }),

        leaf(`${name}_horizontal`, "cube", [0.88, 0.86, 0.80, 1], {
            s: [0.45, 0.008, 0.05]
        })
    ]);
}


function build_wheel(name, position, geometryName, side) {
    return node(name, {
        t: position,
        r: [90, 0, 0]
    }, [
        node(`${name}_spin`, {}, [
            leaf(geometryName, "cylinder", [0, 0, 0, 1], {
                s: [wd, 0.12, wd]
            }),

            build_hubcap(`${name}_hubcap`, side)
        ])
    ]);
}


function build_wheels() {
    return node("wheels", {}, [
        build_wheel("FRW", [1.25, -0.2, 0.75], "frwf", 1),
        build_wheel("FLW", [1.25, -0.2, -0.75], "flwf", -1),

        build_wheel("BRW", [-1.25, -0.2, 0.75], "brwf", 1),
        build_wheel("BLW", [-1.25, -0.2, -0.75], "blwf", -1),

        build_wheel("MRW", [0, -0.2, 0.75], "mrwf", 1),
        build_wheel("MLW", [0, -0.2, -0.75], "mlwf", -1)
    ]);
}

function build_rocks() {
    const rocks = [];

    const max_size = 0.12;
    const min_size = 0.08;

    const ground_top = 0.55;
    const numberOfRocks = 40;

    for (let i = 0; i < numberOfRocks; i++) {
        const x = Math.random() * 40 - 20;
        const z = Math.random() * 40 - 20;

        const scale = min_size + Math.random() * max_size;
        const rotation = Math.random() * 360;

        rocks.push(
            // id each rock for later interaction
            leaf(`rock_${i}`, "sphere", [0.22, 0.22, 0.22, 1], {
                t: [x, GROUND_Y + scale * 0.7, z],
                r: [0, rotation, 0],
                s: [scale, scale * 0.7, scale]
            })
        );
    }

    return node("rocks", {}, rocks);
}


function build_scene() {
    return node("root", {}, [
        

        // ROVER
        node("rover", { t: [0, GROUND_Y, 0] }, [

            // BODY
            node("body", { t: [0, 1, 0] }, [

                // Main chassis
                leaf("base", "cube", [0.9, 0.9, 0.9, 1], {
                    s: [2.5, 0.5, 1.5]
                }),

                // Six wheels
                build_wheels()
            ])
        ]),

        // ENVIRONMENT
        build_ground(),
        build_rocks()
        
    ]);
}


// ---------------------------------------------------------------------------
// INPUT
// ---------------------------------------------------------------------------

// Keys that act while held are stored in this set.
// Driving and steering are updated in update().

const held = new Set();


function on_key(key) {

    // Camera and projection controls are handled by libs/views.js.
    onViewKey(key);

    switch (key) {

        case ' ':
            // Wireframe / solid / both.
            // Display mode can be added here later.
            break;
    }
}


// dy > 0 when the wheel is scrolled down.
function on_wheel(dy) {
    onViewWheel(dy);
}


// ---------------------------------------------------------------------------
// ROVER UPDATE
// dt: seconds since the last frame
// ---------------------------------------------------------------------------

function update(dt) {

    const wheelNames = [
        "FRW_spin",
        "FLW_spin",
        "MRW_spin",
        "MLW_spin",
        "BRW_spin",
        "BLW_spin"
    ];

    const frw = find(scene, "FRW");
    const flw = find(scene, "FLW");
    const brw = find(scene, "BRW");
    const blw = find(scene, "BLW");

    const rover = find(scene, "rover");

    const wheelDelta =
        (speed * dt / (0.5 * wd)) * (180 / Math.PI);


    // --------------------------------
    // 1. STEERING
    // --------------------------------

    if (held.has('a')) {
        if (turningAngle < 45) {
            frw.transform.rotation[1] += turningSpeed * dt;
            flw.transform.rotation[1] += turningSpeed * dt;

            brw.transform.rotation[1] -= turningSpeed * dt;
            blw.transform.rotation[1] -= turningSpeed * dt;

            turningAngle += turningSpeed * dt;
        }
    }

    if (held.has('d')) {
        if (turningAngle > -45) {
            frw.transform.rotation[1] -= turningSpeed * dt;
            flw.transform.rotation[1] -= turningSpeed * dt;

            brw.transform.rotation[1] += turningSpeed * dt;
            blw.transform.rotation[1] += turningSpeed * dt;

            turningAngle -= turningSpeed * dt;
        }
    }

    // --------------------------------
    // 2. DRIVING
    // --------------------------------

    let direction = 0;

    if (held.has('w')) direction += 1;
    if (held.has('s')) direction -= 1;

    const velocity = direction * speed;

    if (direction == 0) return;

    const distance = velocity * dt;


    // --------------------------------
    // 3. ROTATING THE WHEELS
    // --------------------------------

    for (const name of wheelNames) {

        const wheel = find(scene, name);

        wheel.transform.rotation[1] -= wheelDelta;
    }


    // --------------------------------
    // 4. TURNING THE ROVER
    // --------------------------------

    const b = 1.25;

    const delta = turningAngle * Math.PI / 180;

    const omega = velocity * Math.tan(delta) / b;

    const yaw = rover.transform.rotation[1] * Math.PI / 180;


    // Move along X
    rover.transform.translation[0] +=
        distance * Math.cos(yaw);


    // Move along Z
    rover.transform.translation[2] -=
        distance * Math.sin(yaw);


    // Rotate the rover around Y
    rover.transform.rotation[1] +=
        omega * dt * 180 / Math.PI;
}


// ---------------------------------------------------------------------------
// CANVAS AND INPUT SETUP
// ---------------------------------------------------------------------------

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}


function setup_input() {

    // Single characters are converted to lower case.
    const key_of = event =>
        event.key.length == 1
            ? event.key.toLowerCase()
            : event.key;


    window.addEventListener("keydown", (event) => {

        const key = key_of(event);

        if (!event.repeat) {
            on_key(key);
        }

        held.add(key);
    });


    window.addEventListener("keyup", (event) => {
        held.delete(key_of(event));
    });


    window.addEventListener("blur", () => {
        held.clear();
    });


    canvas.addEventListener("wheel", (event) => {

        on_wheel(event.deltaY);

        // Prevent the page from scrolling.
        event.preventDefault();

    }, { passive: false });
}


// ---------------------------------------------------------------------------
// WEBGL SETUP
// ---------------------------------------------------------------------------

function setup(shaders) {

    canvas = document.getElementById("gl-canvas");

    gl = setupWebGL(canvas);

    program = buildProgramFromSources(
        gl,
        shaders["flat.vert"],
        shaders["flat.frag"]
    );


    // Initialize primitives
    CUBE.init(gl);
    SPHERE.init(gl);
    CYLINDER.init(gl);
    PYRAMID.init(gl);
    TORUS.init(gl);


    // Build the scene
    scene = build_scene();

    console.log(
        "Primitives in the scene: " + count_primitives(scene)
    );


    // Canvas and input
    resize();

    window.addEventListener("resize", resize);

    setup_input();


    // WebGL settings
    gl.clearColor(0.78, 0.6, 0.45, 1.0);

    gl.enable(gl.DEPTH_TEST);


    // Start animation
    window.requestAnimationFrame(animate);
}


// ---------------------------------------------------------------------------
// PRIMITIVE DRAWING
// ---------------------------------------------------------------------------

function draw_primitive(primitive, mv) {

    gl.uniformMatrix4fv(
        gl.getUniformLocation(program, "u_model_view"),
        false,
        flatten(mv)
    );

    gl.uniform4fv(
        gl.getUniformLocation(program, "u_color"),
        primitive.colour
    );

    PRIMITIVES[primitive.geometry].draw(
        gl,
        program,
        gl.TRIANGLES
    );
}


// ---------------------------------------------------------------------------
// ANIMATION
// ---------------------------------------------------------------------------

let last_time;


function animate(time) {

    window.requestAnimationFrame(animate);

    const dt = last_time === undefined
        ? 0
        : (time - last_time) / 1000;

    last_time = time;


    // Update rover movement
    update(dt);


    // Render the selected view or all four views
    renderViews(
        gl,
        program,
        scene,
        canvas,
        draw_primitive
    );
}


// ---------------------------------------------------------------------------
// START APPLICATION
// ---------------------------------------------------------------------------

loadShadersFromURLS([
    "flat.vert",
    "flat.frag"
]).then(shaders => setup(shaders));
