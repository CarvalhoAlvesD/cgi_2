#version 300 es

precision mediump float;

uniform vec4 u_color;

// Sunlight
uniform vec3 u_sun_direction;
uniform vec3 u_sun_ambient;
uniform vec3 u_sun_diffuse;
uniform vec3 u_sun_specular;

// headlights
uniform vec3 u_headlight_positions[2];
uniform vec3 u_headlight_ambient;
uniform vec3 u_headlight_diffuse;
uniform vec3 u_headlight_specular;
uniform vec3 u_headlight_directions[2];
uniform float u_headlight_cutoff;
uniform float u_headlight_outer_cutoff;
uniform float u_headlight_range;

// wrist work light
uniform vec3 u_worklight_position;
uniform vec3 u_worklight_direction;
uniform vec3 u_worklight_ambient;
uniform vec3 u_worklight_diffuse;
uniform vec3 u_worklight_specular;
uniform float u_worklight_cutoff;
uniform float u_worklight_outer_cutoff;
uniform float u_worklight_range;

// Materials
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



    // Headlight 1
    vec3 L1 = normalize(u_headlight_positions[0] - v_position);
    float distance1 = length(u_headlight_positions[0] - v_position);
    vec3 D1 = normalize(u_headlight_directions[0]);

    float theta1 = dot(-L1, D1);
    float intensity1 = clamp(
        (theta1 - u_headlight_outer_cutoff) / 
        (u_headlight_cutoff - u_headlight_outer_cutoff),
        0.0, 1.0
    );

    float attenuation1 = 1.0 / (1.0 + 0.15 * distance1
                                + 0.08 * distance1 * distance1);

    attenuation1 *= max(1.0 - distance1 / u_headlight_range, 0.0);
    intensity1 *= attenuation1;

    float diff1 = max(dot(N, L1), 0.0) * intensity1;

    vec3 R1 = reflect(-L1, N);
    float spec1 = 0.0;
    if (diff1 > 0.0) spec1 = pow(max(dot(R1, V), 0.0), u_shininess);


    vec3 headlight1 =
        u_headlight_ambient * u_Ka * intensity1 +
        u_headlight_diffuse * u_Kd * diff1 +
        u_headlight_specular * u_Ks * spec1;


    // Headlight 2
        vec3 L2 = normalize(u_headlight_positions[1] - v_position);
        float distance2 = length(u_headlight_positions[1] - v_position);
        vec3 D2 = normalize(u_headlight_directions[1]);

        float theta2 = dot(-L2, D2);
        float intensity2 = clamp(
            (theta2 - u_headlight_outer_cutoff) / 
            (u_headlight_cutoff - u_headlight_outer_cutoff),
            0.0, 1.0
        );

        float attenuation2 = 1.0 / (1.0 + 0.15 * distance2
                                + 0.08 * distance2 * distance2);
        
        attenuation2 *= max(1.0 - distance2 / u_headlight_range, 0.0);
        intensity2 *= attenuation2;

        float diff2 = max(dot(N, L2), 0.0) * intensity2;

        vec3 R2 = reflect(-L2, N);
        float spec2 = 0.0;
        if (diff2 > 0.0) spec2 = pow(max(dot(R2, V), 0.0), u_shininess);
        vec3 headlight2 =
            u_headlight_ambient * u_Ka * intensity2 +
            u_headlight_diffuse * u_Kd * diff2 +
            u_headlight_specular * u_Ks * spec2;    

    // Combine all lighting components
    vec3 LW = normalize(u_worklight_position - v_position);
    float distanceW = length(u_worklight_position - v_position);
    vec3 DW = normalize(u_worklight_direction);

    float thetaW = dot(-LW, DW);

    float intensityW = clamp(
        (thetaW - u_worklight_outer_cutoff) /
        (u_worklight_cutoff - u_worklight_outer_cutoff),
        0.0, 1.0
    );

    float attenuationW = 1.0 / (
        1.0 + 0.15 * distanceW + 0.08 * distanceW * distanceW
    );

    attenuationW *= max(
        1.0 - distanceW / u_worklight_range,
        0.0
    );

    intensityW *= attenuationW;

    float diffW = max(dot(N, LW), 0.0) * intensityW;

    vec3 RW = reflect(-LW, N);
    float specW = 0.0;

    if (diffW > 0.0) specW = pow(max(dot(RW, V), 0.0), u_shininess);

    vec3 worklight =
        u_worklight_ambient * u_Ka * intensityW +
        u_worklight_diffuse * u_Kd * diffW +
        u_worklight_specular * u_Ks * specW;

    vec3 lighting = ambient + diffuse + specular + headlight1 + headlight2 + worklight;

    // Apply object colour
    vec3 final_color = lighting * u_color.rgb;

    frag_color = vec4(final_color, u_color.a);

    

}
