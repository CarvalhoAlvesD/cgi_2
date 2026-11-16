#version 300 es
precision mediump float;

layout(location = 0) in vec4 a_position;
layout(location = 1) in vec3 a_normal;

uniform mat4 u_model_view;
uniform mat4 u_projection;
uniform mat3 u_normal_matrix;

out vec3 v_position;
out vec3 v_normal;

void main() {
    vec4 position = u_model_view * a_position;

    v_position = position.xyz;
    v_normal = normalize(u_normal_matrix * a_normal);

    gl_Position = u_projection * u_model_view * a_position;
}
