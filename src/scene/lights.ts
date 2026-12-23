// The light of a warm late afternoon: a low sun with long shadows, and a sky around the scene that is cool above, golden
// toward the sun and warm where it comes back up from the ground. The sky is painted on the inside of a ball once and
// turned into an environment map, so steel and glass have something to reflect.

import {
  BackSide, Color, DirectionalLight, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import type { Texture, WebGLRenderer } from 'three';

// Where the sun stands: behind the viewer's left shoulder, so it lights the painted side, the open door and the load.
export const SUN_FROM = new Vector3(-0.46, 0.66, 0.6).normalize();

const SKY_FRAGMENT = /* glsl */ `
varying vec3 vWay;
uniform vec3 uSun;
void main() {
  vec3 way = normalize( vWay );
  vec3 high = vec3( 0.50, 0.68, 1.0 ) * 0.95;
  vec3 low = vec3( 1.0, 0.86, 0.70 ) * 1.05;
  vec3 ground = vec3( 0.62, 0.50, 0.38 ) * 0.62;
  vec3 sky = mix( low, high, smoothstep( 0.0, 0.75, way.y ) );
  sky = mix( ground, sky, smoothstep( -0.18, 0.06, way.y ) );
  float toward = max( dot( way, normalize( uSun ) ), 0.0 );
  sky += vec3( 1.0, 0.72, 0.42 ) * ( pow( toward, 6.0 ) * 0.7 + pow( toward, 60.0 ) * 3.0 );
  // Two bright panels, as a photographer would stand them, give polished metal a clean edge to show.
  float strip = smoothstep( 0.05, 0.0, abs( way.x - 0.55 ) - 0.09 ) * smoothstep( 0.0, 0.2, way.y ) * step( 0.0, way.z );
  sky += vec3( 1.0, 0.95, 0.88 ) * strip * 1.1;
  gl_FragColor = vec4( sky, 1.0 );
}
`;

// The sky as an environment map. The caller disposes the texture's target through the function returned with it.
export function skyMap(renderer: WebGLRenderer): { texture: Texture; dispose: () => void } {
  const geometry = new SphereGeometry(10, 48, 24);
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { uSun: { value: SUN_FROM } },
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: SKY_FRAGMENT,
  });
  const scene = new Scene();
  scene.add(new Mesh(geometry, material));
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.02, 0.1, 100);
  generator.dispose();
  geometry.dispose();
  material.dispose();
  return { texture: target.texture, dispose: () => target.dispose() };
}

export const SUN_COLOR = new Color('#FFEFD6');

export function sunLight(mapSize: number): DirectionalLight {
  const sun = new DirectionalLight(SUN_COLOR, 3.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  sun.shadow.radius = 8;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 1.1;
  return sun;
}
