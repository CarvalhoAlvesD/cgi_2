import {
    mult,
    inverse,
    translate,
    rotateX,
    rotateY,
    rotateZ,
    scalem,
    vec4
} from "./libs/MV.js";
import * as STACK from "./libs/stack.js";

/**
 * A scene graph made of plain javascript objects.
 *
 * Every node has a name and a transformation, given by a scale, three
 * rotations (degrees) and a translation, applied to a point P in the order
 *
 *     T . Rz . Ry . Rx . S . P
 *
 * A leaf also has a primitive (a geometry and a colour); an internal node
 * has children. Every node knows its parent, so that the chain of
 * transformations from the root down to any node can be followed.
 *
 * Still to write (see the project description):
 *  - world(n): from the node's coordinate system to the world's;
 *  - to_local(n, p): a point given in world coordinates, seen from the node;
 *  - moving a node under a new parent.
 */
//added the matrix and the parent here for the rocks
export function node(
    name,
    { t = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {},
    children = []
) {
    const n = {
        name: name,
        transform: {
            scale: s,
            rotation: r,
            translation: t
        },
        matrix: null,
        children: children,
        parent: null
    };

    children.forEach(c => c.parent = n);

    return n;
}

export function leaf(name, geometry, colour, trs = {}) {
    const n = node(name, trs);

    const material = {
        Ka: [1.0, 1.0, 1.0],
        Kd: [1.0, 1.0, 1.0],
        Ks: [0.2, 0.2, 0.2],
        shininess: 32.0
    };

    n.primitive = {
        geometry: geometry,
        colour: colour,
        material: material
    };

    return n;
}

export function transform(n) {

    if (n.matrix !== null) {
        return n.matrix;
    }

    const { scale: s, rotation: r, translation: t } = n.transform;

    return mult(
        translate(t),  mult( rotateZ(r[2]), mult( rotateY(r[1]), mult( rotateX(r[0]), scalem(s))
            )
        )
    );
}

/**
 * Computes the transformation matrix that converts coordinates
 * from the node's local coordinate system to world coordinates.
 *
 * The world transformation is obtained by recursively combining
 * the transformations of all ancestors with the node's own
 * transformation, starting at the root of the scene graph.
 *
 * @param  n The scene graph node whose world transformation is being calculated.
 * @returns  The transformation matrix from the node's  local coordinates to world coordinates.
 */
export function world(n) {
    if(n.parent === null) {
        return transform(n);
    }
    return mult(world(n.parent), transform(n));
}

/**
 * Computes the world-space position of a scene graph node.
 *
 * The position is obtained by transforming the origin of the
 * node's local coordinate system using its world transformation.
 *
 * @param  n The scene graph node.
 * @returns The node's world position as [x, y, z].
 */
export function world_position(n) {
    const position = mult(
        world(n),
        vec4(0, 0, 0, 1)
    );

    return [
        position[0],
        position[1],
        position[2]
    ];
}

export function reparent(n, newParent) {
    // Keep the node in the same position in the world.
    const oldWorld = world(n);
    const newParentWorld = world(newParent);

    // Calculate the transformation relative to the new parent.
    n.matrix = mult(
        inverse(newParentWorld),
        oldWorld
    );

    // Remove from the old parent.
    if (n.parent !== null) {
        n.parent.children = n.parent.children.filter(
            child => child !== n
        );
    }

    // Add to the new parent.
    n.parent = newParent;
    newParent.children.push(n);
}
/**
 * Converts a point from world coordinates to the coordinate
 * system of a given node.
 *
 * @param n The node whose local coordinate system is used.
 * @param point The point expressed in world coordinates.
 * @returns  The same point expressed in the node's coordinates.
 */
export function to_local(n, point) {
    return mult(
        inverse(world(n)),
        point
    );
}

export function find(root, name) {
    if (root.name == name) return root;
    for (const c of root.children) {
        const found = find(c, name);
        if (found) return found;
    }
    return null;
}

export function count_primitives(n) {
    return (n.primitive ? 1 : 0) + n.children.reduce((sum, c) => sum + count_primitives(c), 0);
}

/**
 * Walks the graph from n down, keeping the current transformation on the
 * matrix stack: each node appends its own and its children inherit it.
 * draw_primitive(primitive, mv) is called for every leaf, with the
 * model-view matrix of that leaf.
 *
 * A child must not leave its transformation behind for the siblings that
 * come after it, so the current matrix is pushed before visiting a child and
 * popped after. The last child has no siblings after it, and once it is done
 * nobody needs this node's matrix any more: it needs no push and no pop.
 * The current matrix is therefore left changed when draw() returns; push
 * and pop around the call if you still need it.
 */
export function draw(n, draw_primitive) {
    STACK.multMatrix(transform(n));
    if (n.primitive)
        draw_primitive(n.primitive, STACK.modelView());
    const last = n.children.length - 1;
    n.children.forEach((c, i) => {
        if (i < last) {
            STACK.pushMatrix();
            draw(c, draw_primitive);
            STACK.popMatrix();
        }
        else
            draw(c, draw_primitive);
    });
}
