import { mult, vec4, radians } from "./libs/MV.js";
import { find, world } from "./scenegraph.js";


// ---------------------------------------------------------------------------
// THE SUN
// A directional light, in world coordinates, given by an elevation and an azimuth.
// ---------------------------------------------------------------------------

const sun = {
    elevation: 45,    // degrees above the horizon
    azimuth: 45,      // degrees around the vertical axis
    step: 5
};

export function onLightKey(key) {
    switch (key) {
        case "n":     // sun up
            sun.elevation = Math.min(90, sun.elevation + sun.step);
            break;

        case "c":     // sun down
            sun.elevation = Math.max(0, sun.elevation - sun.step);
            break;

        case "v":     // sun around, one way
            sun.azimuth = (sun.azimuth - sun.step + 360) % 360;
            break;

        case "b":     // sun around, the other way
            sun.azimuth = (sun.azimuth + sun.step) % 360;
            break;
    }
}


// ---------------------------------------------------------------------------
// Sends all the lights to the shader, in the camera coordinates of one view.
// V is that view's matrix: it takes world coordinates to camera coordinates.
// It has to be called once per view, because V is different in each view.
// ---------------------------------------------------------------------------

export function uploadLights(gl, program, scene, V) {

    const set3 = (name, v) => gl.uniform3fv(gl.getUniformLocation(program, name), [v[0], v[1], v[2]]);
    const set1 = (name, x) => gl.uniform1f(gl.getUniformLocation(program, name), x);

    // The origin of a node, and the direction of one of its axes, in camera coordinates
    const position = (name) => mult(V, mult(world(find(scene, name)), vec4(0, 0, 0, 1)));
    const direction = (name, d) => mult(V, mult(world(find(scene, name)), vec4(d[0], d[1], d[2], 0)));

    // Kept from the original code: the headlights' position is moved 1 m back,
    // along the rover's own X axis.
    const back = mult(V, mult(world(find(scene, "rover")), vec4(-1, 0, 0, 0)));

    const headlight = (name) => {
        const p = position(name);
        return [p[0] + back[0], p[1] + back[1], p[2] + back[2]];
    };


    // Headlights: two spotlights at the front of the rover
    set3("u_headlight_positions[0]", headlight("headlight_r"));
    set3("u_headlight_positions[1]", headlight("headlight_l"));
    set3("u_headlight_directions[0]", direction("headlight_r", [0, -1, 0]));
    set3("u_headlight_directions[1]", direction("headlight_l", [0, -1, 0]));

    set3("u_headlight_ambient", [0.05, 0.05, 0.05]);
    set3("u_headlight_diffuse", [1.0, 1.0, 0.85]);
    set3("u_headlight_specular", [1.0, 1.0, 1.0]);
    set1("u_headlight_cutoff", Math.cos(radians(15)));
    set1("u_headlight_outer_cutoff", Math.cos(radians(22)));
    set1("u_headlight_range", 50.0);


    // Work light: a spotlight on the wrist
    set3("u_worklight_position", position("wrist_light"));
    set3("u_worklight_direction", direction("wrist_light", [0, 0, -1]));

    set3("u_worklight_ambient", [0.02, 0.02, 0.02]);
    set3("u_worklight_diffuse", [1.0, 0.9, 0.7]);
    set3("u_worklight_specular", [1.0, 1.0, 1.0]);
    set1("u_worklight_cutoff", Math.cos(radians(20)));
    set1("u_worklight_outer_cutoff", Math.cos(radians(30)));
    set1("u_worklight_range", 15.0);


    // Sun: only a direction, no position
    const e = radians(sun.elevation);
    const a = radians(sun.azimuth);
    const sunWorld = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];

    set3("u_sun_direction", mult(V, vec4(sunWorld[0], sunWorld[1], sunWorld[2], 0)));
    set3("u_sun_ambient", [0.2, 0.2, 0.2]);
    set3("u_sun_diffuse", [0.8, 0.8, 0.8]);
    set3("u_sun_specular", [0.5, 0.5, 0.5]);
}
 