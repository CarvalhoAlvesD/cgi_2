#version 300 es

precision mediump float;

uniform vec4 u_color;

// Sun direction in camera coordinates
uniform vec3 u_sun_direction;

// Sun light properties
uniform vec3 u_sun_ambient;
uniform vec3 u_sun_diffuse;
uniform vec3 u_sun_specular;

// Material properties
uniform vec3 u_Ka;
uniform vec3 u_Kd;
uniform vec3 u_Ks;
uniform float u_shininess;

in vec3 v_position;
in vec3 v_normal;

out vec4 frag_color;

void main() {

    // Surface normal
    vec3 N = normalize(v_normal);

    // Direction towards camera
    vec3 V = normalize(-v_position);

    // Direction towards Sun
    vec3 L = normalize(u_sun_direction);

    // Ambient lighting
    vec3 ambient = u_sun_ambient * u_Ka;

    // Diffuse lighting
    float diffuse_factor = max(dot(N, L), 0.0);

    vec3 diffuse =
        u_sun_diffuse * u_Kd * diffuse_factor;

    // Specular lighting
    float specular_factor = 0.0;

    if (diffuse_factor > 0.0) {
        vec3 R = reflect(-L, N);

        specular_factor = pow(
            max(dot(R, V), 0.0),
            u_shininess
        );
    }

    vec3 specular =
        u_sun_specular * u_Ks * specular_factor;

    // Combine all lighting components
    vec3 lighting = ambient + diffuse + specular;

    // Apply object colour
    vec3 final_color = lighting * u_color.rgb;

    frag_color = vec4(final_color, u_color.a);
}
