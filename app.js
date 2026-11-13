import { loadShadersFromURLS, buildProgramFromSources, setupWebGL } from "../../libs/utils.js";
import { flatten, lookAt, ortho, vec3 } from "../../libs/MV.js";
import * as STACK from "../../libs/stack.js";

import * as CUBE from "../../libs/objects/cube.js";
import * as SPHERE from "../../libs/objects/sphere.js";
import * as CYLINDER from "../../libs/objects/cylinder.js";
import * as PYRAMID from "../../libs/objects/pyramid.js";
import * as TORUS from "../../libs/objects/torus.js";

import { node, leaf, find, count_primitives, draw } from "./scenegraph.js";

/** @type {HTMLCanvasElement} */
let canvas;
/** @type {WebGL2RenderingContext} */
let gl;

let program;

const PRIMITIVES = { cube: CUBE, sphere: SPHERE, cylinder: CYLINDER, pyramid: PYRAMID, torus: TORUS };

let scene;
let zoom = 3;           // half the height of the view, in world units

let rotationW = 0;

let turningSpeed = 15;
let turningAngle = 0;

let wd = 0.5;
let speed = 1;


function build_ground() {
    const tiles = [];
    const tile_size = 2;
    const half_count = 10;

    const light = [0.76, 0.58, 0.42, 1.0];
    const dark  = [0.58, 0.41, 0.28, 1.0];

    for (let i = -half_count; i < half_count; i++) {
        for (let j = -half_count; j < half_count; j++) {
            const is_even = (i + j) % 2 == 0;
            const color = is_even ? light : dark;
            const x = (i + 0.5) * tile_size;
            const z = (j + 0.5) * tile_size;
            tiles.push(
                leaf(`tile_${i}_${j}`, "cube", color, {
                    t: [x, -0.05, z],
                    s: [tile_size, 0.1, tile_size]
                })
            )
        }
    }

    return node("ground", {}, tiles);
}

function build_scene() {
    return node("root", {}, [
        node("rover",{t: [0,1,0]}, [
            node("body", { t: [0, 1, 0] }, [
                leaf("base", "cube", [0.9, 0.9, 0.9, 1], {  s: [2.5, 0.5, 1.5] }),
                node("wheels", {r:[0,0,rotationW]}, [
                    // FRONT RIGHT
                    node("FRW", {t:[1.25,-0.2,0.75], r:[90,0,0]}, [
                        node("FRW_spin", {}, [
                            leaf("frwf", "cylinder", [0,0,0,1], {s:[wd,0.12,wd]}),
                            leaf("dot", "cylinder", [1,1,1,1], {
                                s:[0.1,0.01,0.1], t:[0,0.1,0.1]
                            })
                        ])
                    ]),
                    // FRONT LEFT
                    node("FLW", {t:[1.25,-0.2,-0.75], r:[90,0,0]}, [
                        node("FLW_spin", {}, [
                            leaf("flwf", "cylinder", [0,0,0,1], {s:[wd,0.12,wd]}),
                            leaf("dot", "cylinder", [1,1,1,1], {
                                s:[0.1,0.01,0.1], t:[0,0.1,0.1]
                            })
                        ])
                    ]),
                    // BACK RIGHT
                    node("BRW", {t:[-1.25,-0.2,0.75], r:[90,0,0]}, [
                        node("BRW_spin", {}, [
                            leaf("brwf", "cylinder", [0,0,0,1], {s:[wd,0.12,wd]}),
                            leaf("dot", "cylinder", [1,1,1,1], {
                                s:[0.1,0.01,0.1], t:[0,0.1,0.1]
                            })
                        ])
                    ]),
                    // BACK LEFT
                    node("BLW", {t:[-1.25,-0.2,-0.75], r:[90,0,0]}, [
                        node("BLW_spin", {}, [
                            leaf("blwf", "cylinder", [0,0,0,1], {s:[wd,0.12,wd]}),
                            leaf("dot", "cylinder", [1,1,1,1], {
                                s:[0.1,0.01,0.1], t:[0,0.1,0.1]
                            })
                        ])
                    ]),
                    // MIDDLE RIGHT
                    node("MRW", {t:[0,-0.2,0.75], r:[90,0,0]}, [
                        node("MRW_spin", {}, [
                            leaf("mrwf", "cylinder", [0,0,0,1], {s:[wd,0.12,wd]}),
                            leaf("dot", "cylinder", [1,1,1,1], {
                                s:[0.1,0.01,0.1], t:[0,0.1,0.1]
                            })
                        ])
                    ]),
                    // MIDDLE LEFT
                    node("MLW", {t:[0,-0.2,-0.75], r:[90,0,0]}, [
                        node("MLW_spin", {}, [
                            leaf("mlwf", "cylinder", [0,0,0,1], {s:[wd,0.12,wd]}),
                            leaf("dot", "cylinder", [1,1,1,1], {
                                s:[0.1,0.01,0.1], t:[0,0.1,0.1]
                            })
                        ])
                    ])

                ])
            ])

        ]),
        
    build_ground()
        //build_rocks(),
<<<<<<< Updated upstream
        //build_rover()
=======
       // build_rover(),
        node("rover",{t: [0,1,0]}, [
            node("body", { t: [0, 1, 0] }, [
                leaf("base", "cube", [0.9, 0.9, 0.9, 1], {  s: [2.5, 0.5, 1.5] }),
                node("wheels",{r:[0,0,rotationW]}, [
                    node("turningW",{r: [0,turningAngle,0]} ,[
                        node("FRW",{t: [1.25,-0.2,0.75], r:[90,0,0]},[
                            leaf("W", "cylinder", [0, 0, 0, 1], {s: [wd,0.12,wd]},  ),
                            leaf("dot","cylinder", [1,1,1,1],{s: [0.1,0.01,0.1], t: [0,0.1,0.1]})
                        ]),
                        node("FLW",{t: [1.25,-0.2,-0.75], r:[90,0,0]},[
                            leaf("W", "cylinder", [0, 0, 0, 1], {s: [wd,0.12,wd]},  ),
                            leaf("dot","cylinder", [1,1,1,1],{s: [0.1,0.01,0.1], t: [0,0.1,0.1]})
                        ]),
                        node("BRW",{t: [-1.25,-0.2,0.75], r:[90,0,0]},[
                            leaf("W", "cylinder", [0, 0, 0, 1], {s: [wd,0.12,wd]},  ),
                            leaf("dot","cylinder", [1,1,1,1],{s: [0.1,0.01,0.1], t: [0,0.1,0.1]})
                        ]),
                        node("BLW",{t: [-1.25,-0.2,-0.75], r:[90,0,0]},[
                            leaf("W", "cylinder", [0, 0, 0, 1], {s: [wd,0.12,wd]},  ),
                            leaf("dot","cylinder", [1,1,1,1],{s: [0.1,0.01,0.1], t: [0,0.1,0.1]})
                        ])
                    ]),
                    node("MRW",{t: [0,-0.2,0.75], r:[90,0,0]},[
                        leaf("W", "cylinder", [0, 0, 0, 1], {s: [wd,0.12,wd]},  ),
                        leaf("dot","cylinder", [1,1,1,1],{s: [0.1,0.01,0.1], t: [0,0.1,0.1]})
                    ]),
                    node("MLW",{t: [0,-0.2,-0.75], r:[90,0,0]},[
                        leaf("W", "cylinder", [0, 0, 0, 1], {s: [wd,0.12,wd]},  ),
                        leaf("dot","cylinder", [1,1,1,1],{s: [0.1,0.01,0.1], t: [0,0.1,0.1]})
                    ])
                ])
            ])

        ]),
>>>>>>> Stashed changes
    ])
}



// ---------------------------------------------------------------------------
// Input. Keys that act while held (driving, steering, the joints) are kept in
// a set, and update() moves things by an amount proportional to the time
// that has passed, so that the speed does not depend on the frame rate or on
// the keyboard's repeat rate. Keys that act once go in on_key().
// ---------------------------------------------------------------------------

const held = new Set();

function on_key(key) {
    switch (key) {
        case '0':       // one view / four views
            break;
        case ' ':       // wireframe / solid / both
            break;
       
    }
}

// dy > 0 when the wheel is scrolled down (towards the user)
function on_wheel(dy) {
    zoom = Math.max(1, Math.min(60, zoom * (1 + dy / 1000)));
}

// dt: seconds since the last frame
function update(dt) {
    //for the rotation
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
    const mrw = find(scene, "MRW");
    const mlw = find(scene, "MLW");
    const brw = find(scene, "BRW");
    const blw = find(scene, "BLW");
    const body = find(scene, "body");
    const rover = find(scene, "rover");
    const wheelDelta = (speed * dt / (0.5 * wd)) * (180 / Math.PI);


    if (held.has('a')){ 
        if(turningAngle < 45){
            frw.transform.rotation[1] += turningSpeed * dt ;
            flw.transform.rotation[1] += turningSpeed * dt ;
            brw.transform.rotation[1] -= turningSpeed * dt ;
            blw.transform.rotation[1] -= turningSpeed * dt ;
            turningAngle += turningSpeed * dt;
        }

    }
    if (held.has('d')){
         if(turningAngle > -45){
            frw.transform.rotation[1] -= turningSpeed * dt ;
            flw.transform.rotation[1] -= turningSpeed * dt ;
            brw.transform.rotation[1] += turningSpeed * dt ;
            blw.transform.rotation[1] += turningSpeed * dt ;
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

    // Go through all six wheels.
    for (const name of wheelNames) {

        // Find the spinning part of the wheel.
        const wheel = find(scene, name);

        // Rotate around the local Y axis.
        // This axis follows the steering rotation of the parent.
        wheel.transform.rotation[1] -= wheelDelta;
    }

    // --------------------------------
    // 4. TURNING THE ROVER
    // --------------------------------

    // Distance between the middle and front axles
    const b = 1.25;

    // Convert steering angle into radians
    const delta = turningAngle * Math.PI / 180;

    // Angular velocity (radians per second)
    const omega = velocity * Math.tan(delta) / b;

    // Current rover heading
    const yaw = rover.transform.rotation[1] * Math.PI / 180;

    // Use the middle heading for smoother movement
    const middleYaw = yaw + omega * dt / 2;

    // Move the rover
    rover.transform.translation[0] +=
        distance * Math.cos(middleYaw);

    rover.transform.translation[2] -=
        distance * Math.sin(middleYaw);

    // Rotate the rover
    rover.transform.rotation[1] +=
        omega * dt * 180 / Math.PI;
}

// ---------------------------------------------------------------------------

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

function setup_input() {
    // Single characters are taken in lower case, so that caps lock or shift
    // do not leave a key held forever
    const key_of = event => event.key.length == 1 ? event.key.toLowerCase() : event.key;
    window.addEventListener("keydown", (event) => {
        if (!event.repeat) on_key(key_of(event));
        held.add(key_of(event));
    });
    window.addEventListener("keyup", (event) => held.delete(key_of(event)));
    window.addEventListener("blur", () => held.clear());
    canvas.addEventListener("wheel", (event) => {
        on_wheel(event.deltaY);
        event.preventDefault();     // don't let the page scroll as well
    });
}

function setup(shaders) {
    canvas = document.getElementById("gl-canvas");
    gl = setupWebGL(canvas);

    program = buildProgramFromSources(gl, shaders["flat.vert"], shaders["flat.frag"]);

    CUBE.init(gl);
    SPHERE.init(gl);
    CYLINDER.init(gl);
    PYRAMID.init(gl);
    TORUS.init(gl);


    scene = build_scene();
    console.log("Primitives in the scene: " + count_primitives(scene));

    resize();
    window.addEventListener("resize", resize);
    setup_input();

    gl.clearColor(0.1, 0.1, 0.12, 1.0);
    gl.enable(gl.DEPTH_TEST);

    window.requestAnimationFrame(animate);
}

function draw_primitive(primitive, mv) {
    gl.uniformMatrix4fv(gl.getUniformLocation(program, "u_model_view"), false, flatten(mv));
    gl.uniform4fv(gl.getUniformLocation(program, "u_color"), primitive.colour);
    PRIMITIVES[primitive.geometry].draw(gl, program, gl.TRIANGLES);
}

let last_time;

function animate(time) {
    window.requestAnimationFrame(animate);

    const dt = last_time === undefined ? 0 : (time - last_time) / 1000;
    last_time = time;
    update(dt);

    // One view only, over the whole canvas: an axonometric view, as an
    // example, without distortion whatever the shape of the window
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const aspect = canvas.width / canvas.height;
    const V = lookAt(vec3(10, 8, 10), vec3(0, 0, 0), vec3(0, 1, 0));
    const P = ortho(-aspect * zoom, aspect * zoom, -zoom, zoom, 1, 40);

    gl.useProgram(program);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, "u_projection"), false, flatten(P));

    STACK.loadMatrix(V);
    draw(scene, draw_primitive);

    gl.useProgram(null);
}

loadShadersFromURLS(["flat.vert", "flat.frag"]).then(shaders => setup(shaders));

