
import {
    loadShadersFromURLS,
    buildProgramFromSources,
    setupWebGL
} from "./libs/utils.js";

import {
    mult,
    translate,
    rotateX,
    rotateY,
    lookAt,
    ortho,
    perspective,
    vec3,
    vec4,
    flatten,
    normalMatrix
} from "./libs/MV.js";

import { renderViews, onViewKey, onViewWheel } from "./libs/views.js";
import { onLightKey } from "./lights.js";

import * as CUBE from "./libs/objects/cube.js";
import * as SPHERE from "./libs/objects/sphere.js";
import * as CYLINDER from "./libs/objects/cylinder.js";
import * as PYRAMID from "./libs/objects/pyramid.js";
import * as TORUS from "./libs/objects/torus.js";

import {
    node,
    leaf,
    find,
    count_primitives,
    world_position,
    to_local,
    reparent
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
let resettingWheels = false;

let displayMode = "solid";

let wd = 0.5;
const MAX_STEER = 35; // degrees, as in the project description
let speed = 2;

const GROUND_Y = 0.4;
const GROUND_THICKNESS = 0.1;
const ROCK_HEIGHT_RATIO = 0.7; // gives ellipsoidal rocks (more vogue)
const GRAB_DISTANCE = 0.25;

const COLOR_ROVER = [0.8, 0.8, 0.8, 1];
//-------------------------------------------------------------------------------------------SO I CAN SEE BETTER
let isClosed = false;
let heldRock = null;
let samplesInBin = 0;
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
                leaf("tile_" + i + "_" + j, "cube", color, {
                    t: [x, GROUND_Y - GROUND_THICKNESS / 2, z],
                    s: [tile_size, GROUND_THICKNESS, tile_size]
                })
            );
        }
    }

    return node("ground", {}, tiles);
}

// rock building
function build_rocks() {
    const rocks = [];

    const max_size = 0.4;
    const min_size = 0.2;
    const numberOfRocks = 40;

    for (let i = 0; i < numberOfRocks; i++) {
        const x = Math.random() * 40 - 20;
        const z = Math.random() * 40 - 20;

        const scale = min_size + Math.random() * (max_size - min_size);
        const rotation = Math.random() * 360;

        const height = scale * ROCK_HEIGHT_RATIO;

        rocks.push(
            // assign each rock their id for later usage (picking them up)
            leaf("rock_" + i, "sphere", [0.22, 0.22, 0.22, 1], {

                t: [x, GROUND_Y + height / 2, z],
                r: [0, rotation, 0],
                s: [scale, scale * 0.7, scale]
            })
        );
    }

    return node("rocks", {}, rocks);
}

// hubcap
function build_hubcap(name, side) {
    return node(name, {
        t: [0, side * 0.067, 0]
    }, [
        leaf(name + "_vertical", "cube", [0.88, 0.86, 0.80, 1], {
            s: [0.05, 0.008, 0.45]
        }),

        leaf(name + "_horizontal", "cube", [0.88, 0.86, 0.80, 1], {
            s: [0.45, 0.008, 0.05]
        })
    ]);
}

// wheel general code
function build_wheel(name, position, geometryName, side) {
    return node(name, {
        t: position,
        r: [90, 0, 0]
    }, [
        node(name + "_spin", {}, [
            leaf(geometryName, "cylinder", [0, 0, 0, 1], {
                s: [wd, 0.12, wd]
            }),

            build_hubcap(name + "_hubcap", side)
        ])
    ]);
}

//putting al the wheels together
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

//back panel
function build_backPanel() {
    const panel_thickness = 0.025;
    const panel_overhang = 0.05;

    const length = 1.25 + panel_overhang;
    const width = 1.5 + 2 * panel_overhang;

    return leaf("solar_panel", "cube", [0.0, 0.03, 0.25, 1], {
        t: [
            -length / 2,
            0.25 + panel_thickness / 2,
            0
        ],
        s: [length, panel_thickness, width]
    });
}

// box
function build_receptacle() {
    const length = 0.8;
    const width = 0.8;
    const height = 0.45;
    const thickness = 0.005;

    const color = [0.7, 0.7, 0.1, 0.9];

    return node("receptacle", {}, [
        // Bottom
        leaf("receptacle_bottom", "cube", color, {
            t: [0, -height / 2 + thickness / 2, 0],
            s: [length, thickness, width]
        }),

        // Left wall
        leaf("receptacle_left", "cube", color, {
            t: [0, 0, -width / 2 + thickness / 2],
            s: [length, height, thickness]
        }),

        // Right wall
        leaf("receptacle_right", "cube", color, {
            t: [0, 0, width / 2 - thickness / 2],
            s: [length, height, thickness]
        }),

        // Front wall
        leaf("receptacle_front", "cube", color, {
            t: [length / 2 - thickness / 2, 0, 0],
            s: [thickness, height, width - 2 * thickness]
        }),

        // Back wall
        leaf("receptacle_back", "cube", color, {
            t: [-length / 2 + thickness / 2, 0, 0],
            s: [thickness, height, width - 2 * thickness]
        })
    ]);
}

// mast
// Mast
function build_mast() {
    const thickness = 0.1;
    const stalk_height = 1.2;
    const head_height = 0.2;

    return node("mast", { t: [1, 0, 0.55] }, [

        // Pan joint: rotates the entire mast around Y
        node("mast_pan", {}, [

            // Vertical stalk
            leaf("mast_stalk", "cylinder", COLOR_ROVER, {
                t: [0, stalk_height / 2, 0],
                s: [thickness, stalk_height, thickness]
            }),

            // Tilt joint at the top of the stalk
            node("mast_tilt", {
                t: [0, stalk_height, 0]
            }, [

                // Camera head
                leaf("mast_head", "cube", [0.1, 0.1, 0.1, 1.0], {
                    t: [0, head_height / 2, 0],
                    s: [0.2, head_height, 0.4]
                }),

                // Camera lenses
                leaf("eye_r", "cylinder", COLOR_ROVER, {
                    t: [0.12, head_height / 2, -0.1],
                    s: [0.05, 0.01, 0.05],
                    r: [0, 0, 90]
                }),

                leaf("eye_l", "cylinder", COLOR_ROVER, {
                    t: [0.12, head_height / 2, 0.1],
                    s: [0.05, 0.01, 0.05],
                    r: [0, 0, 90]
                })
            ])
        ])
    ]);
}

// Tabed a lot but it is how the arm works so yhea, not mutch to be done
// poin

function build_arm() {
    return node("grapler", {}, [
        node("base_ref", { t: [1.25, 0, 0] }, [
            leaf("base", "cylinder", [0, 0, 0, 1], {
                s: [0.2, 0.2, 0.2]
            }),

            node("shoulder_point", { t: [0.1, 0.1, 0] }, [
                node("shoulder_ref", {}, [
                    leaf("shoulder", "sphere", [0, 0, 0, 1], {
                        s: [0.1, 0.1, 0.1]
                    }),

                    leaf("arm", "cube", COLOR_ROVER, {
                        s: [0.08, 0.5, 0.08],
                        t: [0, 0.25, 0]
                    }),

                    node("elbow_point", { t: [0, 0.5, 0] }, [
                        node("elbow_ref", {}, [
                            leaf("elbow", "sphere", [0, 0, 0, 1], {
                                s: [0.1, 0.1, 0.1]
                            }),

                            leaf("forearm", "cube", COLOR_ROVER, {
                                s: [0.08, 0.5, 0.08],
                                t: [0, 0.25, 0]
                            }),

                            node("claw_point", { t: [0, 0.55, 0] }, [
                                node("wrist_ref", {}, [
                                    leaf("wrist", "sphere", [0, 0, 0, 1], {
                                        s: [0.07, 0.07, 0.07]
                                    }),
                                    
                                    leaf("wrist_light", "cylinder", [1, 1, 0.7, 1], {
                                        t: [0, 0, 0],
                                        r: [90, 0, 0],
                                        s: [0.07, 0.1, 0.1]
                                    }),

                                    node("claw_ref", {}, [
                                        leaf("claw_base", "cube", [0, 0, 0, 1], {
                                            s: [0.08, 0.08, 0.6]
                                        }),

                                        leaf("finger1", "cube", [0, 0, 0, 1], {
                                            s: [0.05, 0.25, 0.05],
                                            t: [0, 0.125, 0.25]
                                        }),

                                        leaf("finger2", "cube", [0, 0, 0, 1], {
                                            s: [0.05, 0.25, 0.05],
                                            t: [0, 0.125, -0.25]
                                        }),

                                        node("tool", { s: [1, 1, 1] })
                                    ])
                                ])
                            ])
                        ])
                    ])
                ])
            ])
        ])
    ]);
}


function reset_arm() {
    find(scene, "shoulder_point").transform.rotation = [0, 0, 0];
    find(scene, "shoulder_ref").transform.rotation = [0, 0, 0];
    find(scene, "elbow_ref").transform.rotation = [0, 0, 0];

    // Also open the gripper
    find(scene, "finger1").transform.translation[2] = 0.25;
    find(scene, "finger2").transform.translation[2] = -0.25;
    find(scene, "wrist_ref").transform.rotation = [0, 0, 0];

    isClosed = false;
}

function build_headlights() {

    return node("headlights", {}, [
        leaf("headlight_r", "cylinder", [0.5, 0.5, 0.5, 1.0], {
            t: [1.3, 0.1, 0.5],
            s: [0.15, 0.03, 0.15],
            r: [0, 0, 90]
        }),

        leaf("headlight_l", "cylinder", [0.5, 0.5, 0.5, 1.0], {
            t: [1.3, 0.1, -0.5],
            s: [0.15, 0.03, 0.15],
            r: [0, 0, 90]
        }),
    ])
}

//putting all together
function build_scene() {
    return node("root", {}, [
        

        // ROVER
        node("rover", { t: [0, GROUND_Y, 0] }, [

            // BODY
            node("body", { t: [0, 0.45, 0] }, [

                // Main chassis
                leaf("base", "cube", COLOR_ROVER, {
                    s: [2.5, 0.5, 1.5]
                }),

                // solar panel
                build_backPanel(),

                node("receptacle_mount", {
                        t: [0.45, 0.47, -0.3]
                    }, [build_receptacle()]
                ),

                // mast
                build_mast(),

                build_arm(),
                build_headlights(),
                
                // Six wheels
                build_wheels()
            ])
        ]),

        // ENVIRONMENT
        build_ground(),
        build_rocks()
        
    ]);
}



//--------------------------------------------------------
//   ROCKS FINDING
//---------------------------------------------------------
function findClosestRock() {

    const tool = find(scene, "tool");
    const rocksNode = find(scene, "rocks");
    const root = find(scene, "root");

    const toolPosition = world_position(tool);

    let closestRock = null;
    let closestDistance = Infinity;

    // Rocks lying on the ground: the original ones (under "rocks") and the
    // ones that were dropped back on the ground (they are moved under the root).
    // Rocks in the bin are children of the bin, so they are not candidates.
    const groundRocks = [
        ...rocksNode.children,
        ...root.children.filter(c => c.name.startsWith("rock_"))
    ];

    for (const rock of groundRocks) {

        const rockPosition = world_position(rock);

        const dx = rockPosition[0] - toolPosition[0];
        const dy = rockPosition[1] - toolPosition[1];
        const dz = rockPosition[2] - toolPosition[2];

        const distance = Math.sqrt(
            dx * dx +
            dy * dy +
            dz * dz
        );

        if (distance < closestDistance) {
            closestDistance = distance;
            closestRock = rock;
        }
    }

    return {
        rock: closestRock,
        distance: closestDistance
    };
}

function canGrabRock() {

    const result = findClosestRock();

    return result.rock !== null &&
           result.distance < GRAB_DISTANCE;
}

function isInsideBin(point) {

    const length = 0.8;
    const width = 0.8;
    const height = 0.45;
    const thickness = 0.005;

    const minX = -length / 2 + thickness;
    const maxX =  length / 2 - thickness;

    const minZ = -width / 2 + thickness;
    const maxZ =  width / 2 - thickness;

    const minY = -height / 2 + thickness;
    const maxY =  height / 2;

    return (
        point[0] >= minX &&
        point[0] <= maxX &&
        point[1] >= minY &&
        point[1] <= maxY &&
        point[2] >= minZ &&
        point[2] <= maxZ
    );
}

// Shows how many samples are in the bin (the <div id="sample-count"> in index.html)
function updateSampleCount() {
    const label = document.getElementById("sample-count");

    if (label) {
        label.textContent = "Samples in bin: " + samplesInBin;
    }
}

// ---------------------------------------------------------------------------
// INPUT
// ---------------------------------------------------------------------------

// Keys that act while held are stored in this set.
// Driving and steering are updated in update().

const held = new Set();


function on_key(key) {

    // Camera and projection controls are handled by libs/views.js,
    // the sun's controls by lights.js.
    onViewKey(key);
    if (key !== "f") onLightKey(key);

    switch (key) {

        case ' ':
            if (displayMode === "solid") displayMode = "wireframe";
            else if (displayMode === "wireframe") displayMode = "both";
            else displayMode = "solid";
            break;
       case 'p': {

        const finger1 = find(scene, "finger1");
        const finger2 = find(scene, "finger2");

        // ------------------------------------------------
        // GRAB
        // ------------------------------------------------
        if (!isClosed) {

            // Close gripper
            finger1.transform.translation[2] -= 0.3;
            finger2.transform.translation[2] += 0.3;

            isClosed = true;

            // Find the closest rock
            const result = findClosestRock();

            // Check if there is a rock close enough
            if (result.rock !== null &&
                result.distance < GRAB_DISTANCE) {

                const tool = find(scene, "tool");

                // Move the rock to the tool
                reparent(result.rock, tool);

                // Snap the rock to the centre of the gripper
                result.rock.matrix = null;
                result.rock.transform.translation = [0, 0, 0];
                result.rock.transform.rotation = [0, 0, 0];

                // Remember which rock we are holding
                heldRock = result.rock;

                console.log("Grabbed:", heldRock.name);

            } else {

                console.log("No rock close enough.");
            }

        // ------------------------------------------------
        // RELEASE
        // ------------------------------------------------
        } else {

            // Open gripper
            finger1.transform.translation[2] += 0.3;
            finger2.transform.translation[2] -= 0.3;

            isClosed = false;

            // Only do something if we are holding a rock
            if (heldRock !== null) {

                const bin = find(scene, "receptacle");
                const tool = find(scene, "tool");

                // Get tool position in world coordinates
                const toolPosition = world_position(tool);

                // Convert tool position to bin coordinates
                const toolInBin = to_local(
                    bin,
                    vec4(
                        toolPosition[0],
                        toolPosition[1],
                        toolPosition[2],
                        1
                    )
                );

                // --------------------------------------------
                // DROP INSIDE BIN
                // --------------------------------------------
                if (isInsideBin(toolInBin)) {

                    console.log("Dropping in bin");

                    // Make the bin the new parent
                    reparent(heldRock, bin);

                    // Use normal transform instead of reparent matrix
                    heldRock.matrix = null;

                    // Place rock on the bottom of the bin
                    const binFloor = -0.45 / 2 + 0.005;   // top of the bin's bottom plate

                    heldRock.transform.translation = [
                        toolInBin[0],
                        binFloor + heldRock.transform.scale[1] / 2,
                        toolInBin[2]
                    ];

                    heldRock.transform.rotation = [0, 0, 0];

                    // Increase sample counter
                    samplesInBin++;
                    updateSampleCount();

                // --------------------------------------------
                // DROP ON GROUND
                // --------------------------------------------
                } else {

                    console.log("Dropping on ground");

                    const root = find(scene, "root");

                    // Make root the new parent
                    reparent(heldRock, root);

                    // Use normal transform
                    heldRock.matrix = null;

                    // Place the rock on the ground
                    heldRock.transform.translation = [
                        toolPosition[0],
                        GROUND_Y + heldRock.transform.scale[1] / 2,
                        toolPosition[2]
                    ];

                    heldRock.transform.rotation = [0, 0, 0];
                }

                // We are no longer holding a rock
                heldRock = null;
            }
        }

        break;
    }
        case 'z':
            reset_arm();
            break;
           
    }   
}


// dy > 0 when the wheel is scrolled down.
function on_wheel(dy) {
    onViewWheel(dy);
}

function changeJointAngle(jointName, axis, amount, min, max) {
    const joint = find(scene, jointName);

    joint.transform.rotation[axis] = Math.max(
        min,
        Math.min(max, joint.transform.rotation[axis] + amount)
    );
}

// ---------------------------------------------------------------------------
// ROVER UPDATE
// dt: seconds since the last frame
// ---------------------------------------------------------------------------

function update(dt) {
    // ---------------------------------------------------
    // arm
    // ----------------------------------------------------
    const sp = find(scene,"shoulder_point");
    //moving left to rigth
// ---------------------------------------------------
// ARM MOVEMENT
// ---------------------------------------------------

    // Base swivel: Y axis, -45 to +45
    if (held.has('q')) {
        changeJointAngle("shoulder_point", 1, turningSpeed * dt, -45, 45);
    }

    if (held.has('e')) {
        changeJointAngle("shoulder_point", 1, -turningSpeed * dt, -45, 45);
    }

    // Main arm: Z axis, 0 to +90
    if (held.has('u')) {
        changeJointAngle("shoulder_ref", 2, turningSpeed * dt, -100, 25);
    }

    if (held.has('j')) {
        changeJointAngle("shoulder_ref", 2, -turningSpeed * dt, -100, 25);
    }

    // Forearm: Z axis, -45 to +30
    if (held.has('i')) {
        changeJointAngle("elbow_ref", 2, turningSpeed * dt, -60, 60);
    }

    if (held.has('k')) {
        changeJointAngle("elbow_ref", 2, -turningSpeed * dt, -60, 60);
    }

    // Wrist rotation
    if (held.has('o')) {
        changeJointAngle("wrist_ref", 2, turningSpeed * dt, -90, 90);
    }

    if (held.has('l')) {
        changeJointAngle("wrist_ref", 2, -turningSpeed * dt, -90, 90);
    }

    // ---------------------------------------------------
    // MAST MOVEMENT
    // ---------------------------------------------------

    const mastSpeed = 60; // degrees per second

    // Pan: rotate around the vertical Y axis
    if (held.has('f')) {
        changeJointAngle("mast_pan", 1, mastSpeed * dt, -180, 180);
    }

    if (held.has('h')) {
        changeJointAngle("mast_pan", 1, -mastSpeed * dt, -180, 180);
    }

    // Tilt: rotate around the local Z axis
    if (held.has('t')) {
        changeJointAngle("mast_tilt", 2, mastSpeed * dt, -45, 45);
    }

    if (held.has('g')) {
        changeJointAngle("mast_tilt", 2, -mastSpeed * dt, -45, 45);
    }

    // ---------------------------------------------------
    // WHEELS
    // ----------------------------------------------------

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
    // STEERING
    // --------------------------------

    // Start resetting when X is pressed
    if (held.has('x')) {
        resettingWheels = true;
    }

    if (resettingWheels) {

        const step = turningSpeed * dt;

        // Move steering angle towards zero
        if (turningAngle > 0) {
            turningAngle = Math.max(0, turningAngle - step);
        } else if (turningAngle < 0) {
            turningAngle = Math.min(0, turningAngle + step);
        }

        // Update wheel orientations
        frw.transform.rotation[1] = turningAngle;
        flw.transform.rotation[1] = turningAngle;
        brw.transform.rotation[1] = -turningAngle;
        blw.transform.rotation[1] = -turningAngle;

        if (turningAngle === 0) {
            resettingWheels = false;
        }

    } else {

        if (held.has('a') && turningAngle < MAX_STEER) {
            turningAngle = Math.min(MAX_STEER, turningAngle + turningSpeed * dt);
        }

        if (held.has('d') && turningAngle > -MAX_STEER) {
            turningAngle = Math.max(-MAX_STEER, turningAngle - turningSpeed * dt);
        }

        frw.transform.rotation[1] = turningAngle;
        flw.transform.rotation[1] = turningAngle;
        brw.transform.rotation[1] = -turningAngle;
        blw.transform.rotation[1] = -turningAngle;
    }

    // --------------------------------
    // DRIVING
    // --------------------------------

    let direction = 0;

    if (held.has('w')) direction += 1;
    if (held.has('s')) direction -= 1;

    const velocity = direction * speed;

    if (direction == 0) return;

    const distance = velocity * dt;


    // --------------------------------
    // ROTATING THE WHEELS
    // --------------------------------

    for (const name of wheelNames) {

        const wheel = find(scene, name);

        wheel.transform.rotation[1] -= wheelDelta;
    }


    // --------------------------------
    // TURNING THE ROVER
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
    updateSampleCount();


    // WebGL settings
    gl.clearColor(0.1, 0.1, 0.1, 1.0);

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

    const nMatrix = normalMatrix(mv, true);

    gl.uniformMatrix3fv(
        gl.getUniformLocation(program, "u_normal_matrix"),
        false,
        flatten(nMatrix)
    );

    gl.uniform4fv(
        gl.getUniformLocation(program, "u_color"),
        primitive.colour
    );

    const material = primitive.material;

    gl.uniform3fv(
        gl.getUniformLocation(program, "u_Ka"),
        vec3(...material.Ka)
    );

    gl.uniform3fv(
        gl.getUniformLocation(program, "u_Kd"),
        vec3(...material.Kd)
    );

    gl.uniform3fv(
        gl.getUniformLocation(program, "u_Ks"),
        vec3(...material.Ks)
    );

    gl.uniform1f(
        gl.getUniformLocation(program, "u_shininess"),
        material.shininess
    );
    
    const geometry = PRIMITIVES[primitive.geometry];

    if (displayMode === "solid") geometry.draw(gl, program, gl.TRIANGLES);
    else if (displayMode === "wireframe") geometry.draw(gl, program, gl.LINES);
    else if (displayMode === "both") {
        geometry.draw(gl, program, gl.TRIANGLES);
        geometry.draw(gl, program, gl.LINES);
    }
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
 