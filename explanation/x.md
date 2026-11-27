# Handover técnico – Planetary Rover
## Foco: câmaras, iluminação e estrutura do código

### 1. Estrutura atual

O projeto está organizado em vários módulos:

- `app.js`: inicialização WebGL, construção do cenário, controlos, atualização do rover e desenho dos objetos.
- `scenegraph.js`: criação e gestão da hierarquia de objetos.
- `libs/views.js`: gestão das câmaras, projeções, zoom e pan.
- `flat.vert` / `flat.frag`: shaders utilizados pela aplicação na versão de código que analisei.
- `libs/objects/`: primitivas geométricas utilizadas pelo rover.

Em `app.js`, a gestão das vistas é importada desta forma:

```js
import {
    viewSettings,
    renderViews,
    onViewKey,
    onViewWheel,
    onViewPanStart,
    onViewPanMove,
    onViewPanEnd
} from "./libs/views.js";
```

Isto é importante porque a lógica das câmaras não está misturada com a construção do rover. O `app.js` delega a gestão das vistas em `views.js`.

---

# 2. Sistema de câmaras

### Integração em `app.js`

A aplicação utiliza `renderViews()` para desenhar a cena:

```js
function animate(time) {
    window.requestAnimationFrame(animate);

    const dt = last_time === undefined
        ? 0
        : (time - last_time) / 1000;

    last_time = time;

    update(dt);

    renderViews(
        gl,
        program,
        scene,
        canvas,
        draw_primitive
    );
}
```

A cena é construída uma vez, mas a função de rendering recebe a responsabilidade de desenhá-la nas vistas selecionadas.

As teclas relacionadas com câmaras também são encaminhadas para `views.js`:

```js
function on_key(key) {
    onViewKey(key);

    // restantes controlos do rover...
}
```

O zoom é igualmente delegado:

```js
function on_wheel(dy) {
    onViewWheel(dy);
}
```

### Pan com o rato

A configuração de input utiliza eventos do canvas:

```js
canvas.addEventListener("pointerdown", ...);
canvas.addEventListener("pointermove", ...);
canvas.addEventListener("pointerup", ...);
```

Os eventos chamam:

```js
onViewPanStart(...);
onViewPanMove(...);
onViewPanEnd();
```

O pan é iniciado com o botão central do rato (`event.button === 1`).

### O que já está desenvolvido

Na versão que discutimos, o sistema já tinha:
- Quatro vistas.
- Seleção de uma vista individual ou das quatro em simultâneo.
- Vistas frontal, lateral, superior e axonométrica.
- Alternância entre projeção paralela e perspetiva.
- Zoom através da roda do rato.
- Pan através do rato.
- Ajuste da orientação da quarta vista.

A quarta vista utiliza dois parâmetros angulares, θ e γ, para definir a direção de observação.

### O que convém verificar em `views.js`

Não tenho neste momento a versão integral mais recente desse ficheiro, pelo que não quero garantir todos os detalhes da implementação. Os pontos que devem ser confirmados são:

- Os três presets axonométricos: isométrico, dimétrico e trimétrico.
- O comportamento da tecla `r`, que deve repor zoom e parâmetros de projeção.
- O cálculo do aspect ratio individual de cada viewport.
- O reposicionamento do centro das vistas quando o rover se desloca.
- Os labels de cada vista.
- A correspondência exata entre as teclas e as operações da câmara.

---

# 3. Iluminação e materiais

Esta é a parte em que é importante distinguir a infraestrutura já existente da implementação que ainda precisa de ser confirmada.

### Preparação no código JavaScript

Em `app.js`, a função `draw_primitive()` já prepara e envia vários parâmetros para os shaders.

O código inclui:

```js
gl.uniformMatrix4fv(
    gl.getUniformLocation(program, "u_model_view"),
    false,
    flatten(mv)
);
```

Também calcula a matriz normal:

```js
const nMatrix = normalMatrix(mv, true);

gl.uniformMatrix3fv(
    gl.getUniformLocation(program, "u_normal_matrix"),
    false,
    flatten(nMatrix)
);
```

E envia os parâmetros do material:

```js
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
```

Isto significa que a infraestrutura JavaScript para enviar as propriedades dos materiais e as normais já existe.

Os materiais são definidos nos próprios objetos da scene graph. A função `leaf()` cria um material com `Ka`, `Kd`, `Ks` e `shininess`, utilizando valores por defeito quando não são fornecidos.

### Shaders

A versão de vertex shader que analisámos contém:

```glsl
out vec3 v_position;
out vec3 v_normal;

void main() {
    vec4 position = u_model_view * a_position;

    v_position = position.xyz;
    v_normal = normalize(u_normal_matrix * a_normal);

    gl_Position = u_projection * position;
}
```

Portanto:
- A posição do vértice é transformada para coordenadas da câmara.
- A normal também é transformada para coordenadas da câmara.
- A posição final é calculada através da matriz de projeção.

Esta preparação é adequada para calcular iluminação em coordenadas da câmara.

**Atenção:** no código que consegui rever, a aplicação ainda carregava os ficheiros `flat.vert` e `flat.frag`. Não consegui confirmar uma versão final completa do shader Phong nem a existência de todos os uniforms das luzes. O envio de `Ka`, `Kd`, `Ks` e `shininess` não significa, por si só, que o modelo Phong esteja completo.

### Luzes previstas na arquitetura

A iluminação deve ser organizada em três tipos de fonte:

**1. Sun**
- Luz direcional.
- Direção definida por elevação e azimute.
- A direção é definida no referencial global.
- Para cada vista, deve ser transformada para coordenadas da câmara.

**2. Headlights**
- Dois focos na parte frontal do rover.
- Devem acompanhar o movimento e a rotação do rover.
- Devem apontar para a frente e ligeiramente para baixo.

**3. Wrist work light**
- Foco associado ao pulso do braço.
- Deve apontar na direção do gripper.
- Deve acompanhar todos os movimentos do braço.

### Geometria dos faróis já existente

Em `app.js`, existe uma função `build_headlights()`:

```js
function build_headlights() {
    return node("headlights", {}, [
        leaf("headlight_r", "cylinder", ...),
        leaf("headlight_l", "cylinder", ...)
    ]);
}
```

Estes dois cilindros fazem parte da geometria do rover. Na versão analisada, não são ainda uma implementação completa das fontes de luz: não encontrei nessa função a definição dos parâmetros de dois spotlights.

### Como as luzes devem ser transformadas

Este é provavelmente o ponto técnico mais importante da iluminação.

As luzes devem ser definidas no referencial local do respetivo nó. Depois, para cada vista, devem ser transformadas através da matriz do nó e da matriz da câmara.

Conceptualmente:

```js
lightPositionCamera =
    viewMatrix * worldMatrixOfLight * lightPositionLocal;
```

Para uma direção, deve usar-se `w = 0`, de forma a não aplicar a componente de translação.

Para a luz solar, que já está definida em coordenadas globais:

```js
sunDirectionCamera =
    viewMatrix * sunDirectionWorld;
```

Isto tem de ser feito para cada vista, porque cada câmara tem o seu próprio referencial.

Para os faróis e para a luz do pulso, a matriz global do respetivo nó permite que as luzes acompanhem automaticamente o rover e o braço.

### Modelo de spotlight

Cada spotlight precisa de:
- Posição.
- Eixo de orientação.
- Ângulo de abertura (`aperture`).
- Expoente de atenuação (`cutoff`).

A intensidade deve diminuir com o ângulo relativamente ao eixo do foco. Fora do cone de iluminação, a contribuição da luz deve ser zero.

### Materiais

A estrutura de materiais já está presente na função `leaf()`:

```js
material: {
    Ka: material.Ka ?? [1,1,1],
    Kd: material.Kd ?? [1,1,1],
    Ks: material.Ks ?? [0.3,0.3,0.3],
    shininess: material.shininess ?? 32
}
```

Isto permite atribuir materiais diferentes ao chassis, painel solar, pneus, metal, terreno e rochas.

O passo seguinte é garantir que o shader utiliza efetivamente estes parâmetros no cálculo da iluminação.

---

# 4. Backpanel e outros elementos da geometria

A função `build_backPanel()` já existe e é chamada durante a construção do corpo do rover.

O painel é uma primitiva `cube`:

```js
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
```

O painel está incluído como filho do nó `body`, pelo que acompanha o rover.

Também já existe uma função `build_receptacle()` que constrói o recipiente de amostras com cinco cubos: fundo e quatro paredes.

---

# 5. Próximos passos técnicos sugeridos

Para continuar o trabalho sem duplicar código, eu seguiria esta ordem:

1. **Inspecionar `views.js`** e confirmar a implementação final das quatro câmaras, presets e projeções.
2. **Consolidar o sistema de luzes** numa estrutura de dados JavaScript, com um array de fontes de luz.
3. **Completar o shader Phong**, incluindo a contribuição de cada luz e os materiais.
4. **Implementar a transformação das luzes para coordenadas da câmara**, separadamente em cada viewport.
5. **Adicionar os dois spotlights dos faróis** como fontes de luz reais, não apenas como geometria.
6. **Adicionar o spotlight do pulso**, ligado ao nó correspondente do braço.
7. **Implementar os controlos da iluminação**, incluindo modos dia/noite, intensidade, abertura dos focos e edição de materiais.
8. **Testar cada luz individualmente nas quatro vistas**, antes de combinar todas as fontes.

A prioridade deve ser garantir que a luz solar funciona corretamente em todas as câmaras. Depois, adicionar os focos do rover e, por último, a interface de controlo.

