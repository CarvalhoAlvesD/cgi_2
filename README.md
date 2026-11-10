# Project 2 - Planetary Rover
Version Draft 0.1 (Nov 2026)

![The rover in the four views: front, left, top and isometric](./assets/prj2/rover-views.png)

## Change Log

- Draft 0.1 - initial version, for review before release.


## Introduction

Robots exploring other planets cannot be driven in real time: a command
takes minutes to arrive. They are instead driven from the ground in short,
planned steps, with operators working out on a model of the rover, before
anything moves, where each wheel, joint and camera will end up. That model
is a **hierarchy** of parts: the arm hangs from the body, the wrist from the
arm, the gripper from the wrist. Move the body and everything it carries
moves with it; turn the shoulder and the whole rest of the arm follows.

This project asks you to build such a rover - six wheels, a camera mast and
an arm with a gripper - and drive it around a rocky plain collecting rock
samples into a bin on its deck. It brings together the three topics of the
second half of the semester:

1. **Hierarchical modelling**, and in particular moving points between the
   coordinate systems of different parts. Dropping a rock in the bin is a
   question about where the gripper is *as seen from the bin*, not about
   where it is in the world.
2. **Projections**: the rover is shown in front, left and top views and in
   a fourth view from a direction of the user's choice, either in parallel
   projection (axonometric, for the fourth view) or in perspective.
3. **Illumination**: in the second part of the project the scene is lit by
   the Phong model, with a sun that you can move across the sky and, at
   night, lamps carried by the rover itself.

Project 2 replaces two separate projects from previous years: one on
modelling and projections, another on illumination. It is designed to be
built in that order, and the work plan below follows it.

## Objective

Build a WebGL2 application that shows a planetary rover on a flat, rocky
ground, and that lets the user:

- drive the rover, steering its corner wheels, with the wheels turning as it
  moves;
- move each joint of the arm and of the camera mast, within limits;
- grab a rock with the gripper, carry it, and drop it in the sample bin or
  back on the ground;
- view the scene in four views at once or in any one of them, in parallel
  or in perspective;
- light the scene with a sun and with lamps on the rover, using the Phong
  illumination model.

## Startup code

The folder `src/prjs/prj2-startup` in the course repository has a starting
point for the project. Copy it to `src/prjs/prj2` and work on the copy, as
you did for Project 1.

It sets up a canvas that fills the browser window and draws, in flat
colours and in a single view, a small example scene: a tile of ground and a
turret with an arm, which keys `q` and `e` turn. The keyboard and mouse
wheel are already wired up, with keys that act while held kept apart from
those that act once.

`scenegraph.js` already has the basics of the scene graph described below:
building nodes and leaves, a node's own transformation, finding a node by
name, and the traversal that draws the whole graph with the matrix stack.
What is missing from it is the subject of
[Changing coordinate systems](#changing-coordinate-systems): world matrices,
the way back from world coordinates, and moving a node to a new parent.
The rover, the views and all lighting are yours to write.

You may use any of the libraries in `src/libs` - in particular `MV.js`,
`stack.js`, `utils.js`, `dat.gui.module.js` and the primitive objects in
`libs/objects` (cube, sphere, cylinder, pyramid, torus, bunny, cow). You
may not use any other external library.

## The scene

- **Ground.** A flat ground at <i>y</i> = 0, at least 40 m &times; 40 m, made of a
  chequered pattern of flat cubes (tiles), so that movement over it is easy
  to see.
- **Rock samples.** At least 8 small rocks scattered on the ground: spheres
  scaled to different sizes and shapes, each resting on the ground, small
  enough for the gripper to hold (around 0.2 to 0.4 m).
- **Obstacles and landmarks** (optional, but they help in perspective): a
  few larger boulders, the lander the rover came from.

The rover starts at the origin, facing +<i>X</i>. Use metres as units: the
rover's body is about 2.5 m long and its deck about 1 m above the ground.
Your design is free, within the requirements below; the figures show one
possible design.

## The rover

The rover must include at least the following parts, each built from one or
more primitives:

| Part | Degrees of freedom |
|---|---|
| Body | Moves over the ground and turns around <i>Y</i> (driving) |
| Six wheels | Each turns around its axle as the rover moves |
| Four corner wheels | Also turn around <i>Y</i> to steer (the middle two do not) |
| Mast with a camera head | Pan (around the mast) and tilt |
| Arm | A turret turning around <i>Y</i>, then shoulder, elbow and wrist |
| Gripper | Two fingers that open and close |
| Sample bin | An open box on the deck, fixed to the body |

Requirements:

- **Limits.** Every joint has limits that make sense for the design: the
  shoulder does not go through the deck, the camera does not tilt to look at
  its own mast from the inside. Steering is limited to about &plusmn;35&deg;.
- **Rolling.** The wheels must turn by the right amount: a wheel of radius
  <i>r</i> that travels a distance <i>s</i> turns by <i>s</i> / <i>r</i> radians. Make each wheel
  visibly asymmetric (spokes, a hub, a mark) so that its turning shows.
- **Steering.** With corner steering, the front wheels turn by the steering
  angle &delta; and the rear wheels by -&delta;, and the rover turns about
  a point level with its middle wheels. If <i>b</i> is the distance from the
  middle axle to the front axle and <i>v</i> the speed, its heading changes at
  &omega; = <i>v</i> tan(&delta;) / <i>b</i> radians per second.
- **Primitive count.** At least 25 primitives in the rover alone, not counting
  the ground and the rocks.

## Scene graph

Organise the whole scene - ground, rocks and rover - as a **scene graph**:
a JavaScript object that a generic function traverses to draw it. The
startup code has one, and the traversal; extend it as you need.

- An **internal node** has a transformation and a list of children.
- A **leaf** has a transformation and a primitive (a geometry and a
  material).
- Each node stores a scale, three rotations (around <i>X</i>, <i>Y</i> and <i>Z</i>, in
  degrees) and a translation, applied to a point <i>P</i> in the order

  <p align="center">
    <i>T</i> &middot; <i>R</i><sub><i>z</i></sub> &middot; <i>R</i><sub><i>y</i></sub> &middot; <i>R</i><sub><i>x</i></sub> &middot; <i>S</i> &middot; <i>P</i>
  </p>

- Nodes have **names**, so that the program can find them (to change a joint
  angle from a key, for example) without knowing where they are in the
  graph.

## Changing coordinate systems

Every node of the graph defines a coordinate system. Its **world matrix** -
the product of its own transformation with those of all its ancestors, from
the root down - takes points from that coordinate system to the world's:

<p align="center">
  <i>M</i><sub>world</sub>(<i>n</i>) = <i>M</i>(root) &middot;&middot;&middot; <i>M</i>(parent(<i>n</i>)) &middot; <i>M</i>(<i>n</i>)
</p>

and its inverse takes them back. These two operations, *local to world* and
*world to local*, are the core of this project. Use them for the following
two features, one in each direction.

### Grabbing a rock

Place a node, with no primitive of its own, at the point between the
fingers where a rock would be held - call it the *tool*. When the user
closes the gripper (`p`), find where the tool is in the world: the origin of
its coordinate system, taken to world coordinates by its world matrix.
A rock lying on the ground is a child of the root, so the translation of its
node is where its centre is in the world. The rock nearest to the tool can
be grabbed if its centre is close enough (for example, less than 0.25 m
away).

A grabbed rock must follow the gripper from then on. Move it in the graph so
that it becomes a **child of the tool**, and set its translation to zero:
it snaps to the middle of the fingers. Keep its scale, so that it keeps its
size and shape.

### Dropping it in the bin

When the gripper opens (`p` again), take the tool's position, in world
coordinates, into the **bin's** coordinate system. There, the question
"is the gripper over the bin?" is easy - is the point within the box? - while
in the world's coordinates it is awkward, since the bin moves and turns with
the rover.

- If it is within the bin, move the rock under the bin, so that it travels
  with the rover, and place it on the bin's floor, below that point (in the
  bin's coordinates).
- Otherwise, move it back under the root, and place it on the ground right
  below the tool (in world coordinates).

Rocks in the bin may stay there for good. Show on screen how many samples
are in the bin.

## Views and projections

The application shows either four views at once, splitting the window into
four equal viewports, or any one of them on the whole window:

1. **Front**, **left** and **top** views (the *main views*), laid out as in
   first-angle (European) projection: the left view to the right of the
   front view, the top view below the front view.
2. A **fourth view**, looking at the rover from a direction given by two
   angles, &theta; (around <i>Y</i>) and &gamma; (around <i>X</i>). In parallel
   projection it is an **axonometric** view, with presets for isometric,
   dimetric and trimetric. Show which of the three the current angles give.

Every view uses a parallel projection by default, and key `9` switches all
of them to perspective and back. Each view keeps its eye and the direction
it looks in: in perspective, the fourth view is no longer axonometric, just
a perspective view from the direction given by &theta; and &gamma;. When
the views switch, the scale should stay about the same: with a fixed field
of view (45&deg; is a good choice), move the eye to the distance at which, at
the rover, the perspective view shows what the parallel view did.

Requirements:

- **Centred on the rover.** The views look at the rover wherever it drives.
- **Zoom** with the mouse wheel, in every view.
- **No distortion** when the window is resized: each projection uses the
  aspect ratio of its own viewport.
- **Label** each view with its name and projection and, for the fourth
  view, its parameters.
- **Display modes.** Wireframe, solid, or both (solid with the wireframe on
  top).

## Illumination

![The rover at night, with its headlights and work light](./assets/prj2/rover-night.png)

The first part of the project can be built with each primitive drawn in a
flat colour. The second part replaces that with the **Phong illumination
model**:

<p align="center">
  <b>I</b> = &sum;<sub><i>l</i>=1</sub><sup><i>L</i></sup> <b>I</b><sub><i>a</i>,<i>l</i></sub> <b>K</b><sub><i>a</i></sub> + <b>I</b><sub><i>p</i>,<i>l</i></sub> [ <b>K</b><sub><i>d</i></sub> (<b>N</b> &middot; <b>L</b>)<sup>+</sup> + <b>K</b><sub><i>s</i></sub> (<b>R</b> &middot; <b>V</b>)<sup>+<i>n</i></sup> ]
</p>

evaluated in camera coordinates, per fragment (**Phong shading**).

Every primitive has a **material** (<b>K</b><sub><i>a</i></sub>,
<b>K</b><sub><i>d</i></sub>, <b>K</b><sub><i>s</i></sub> and shininess <i>n</i>). Use different materials for the
different parts of the rover (metal, paint, solar panel, tyres) and for the
ground and the rocks. The user must be able to change the material of the
rover's body through the interface.

The scene has, at least, the following lights:

- **The sun**, a directional light. Its direction is given in world
  coordinates by an elevation and an azimuth that the user can change. The
  shaders want it in camera coordinates: transform it by the view matrix of
  each view, as a direction (<i>w</i> = 0).
- **Two headlights**, spotlights on the front of the body, pointing ahead and
  slightly down.
- **A work light** on the wrist, a spotlight pointing where the gripper
  points.

The lamps are **attached to nodes** of the rover. Each one is described by a
position and a direction in its node's coordinate system, which never
change; before each view is drawn, they are taken to camera coordinates by
the view matrix times the node's world matrix. That is why they follow the
rover and the arm without any extra code.

A **spotlight** has, besides its position, an axis, an aperture angle and a
cutoff exponent &eta;. Inside the aperture, its intensity falls off as
(cos &alpha;)<sup>&eta;</sup>, where &alpha; is the angle between -<b>L</b> and
the axis; outside it, the spotlight contributes nothing.

Through the interface (`dat.gui`), the user can:

- switch between **day** (the sun on, the lamps off) and **night** (the sun
  off, the lamps on, a dim ambient light from the night sky);
- turn each light on and off, and change its ambient, diffuse and specular
  intensities, and, for spotlights, the aperture and cutoff;
- change the sun's elevation and azimuth;
- change the material of the rover's body;
- turn back-face culling and the depth buffer (z-buffer) on and off;
- turn lighting off (back to flat colours).

### Program limits and technical specification

The maximum number of lights must be a constant that appears in exactly two
places in your code: in the application's JavaScript and in the GLSL source
that evaluates the model. Adding a light should mean adding one more object
to an array of lights, and nothing else. A structure along these lines is
suggested (adapt freely):

```glsl
const int MAX_LIGHTS = 8;

struct LightInfo {
    vec3 ambient;
    vec3 diffuse;
    vec3 specular;
    vec4 position;      // camera coordinates; w = 0 for a directional light
    vec3 axis;          // spotlights: where the light points
    float aperture;     // spotlights: degrees
    float cutoff;       // spotlights: the exponent
};

struct MaterialInfo {
    vec3 Ka;
    vec3 Kd;
    vec3 Ks;
    float shininess;
};

uniform int u_n_lights;
uniform LightInfo u_lights[MAX_LIGHTS];
uniform MaterialInfo u_material;
