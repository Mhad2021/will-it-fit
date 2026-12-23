// The one material nearly everything is drawn with, and its glass twin. It is three's standard material with four things
// added, each read from the geometry or from a texture they all share, so a load of furniture needs no material per item:
//   - the roughness, the metal and the shading in corners come per point (`surface`, written by models/kit.ts);
//   - a grain is drawn over the colour: wood, cloth, card, stone, grass, or ink from the sheet of labels;
//   - the light of the sky is taken from a small volume of the scene (skyLight.ts), so a gap between two boxes is dark
//     and a floor near the open door is bright;
//   - a warm lamp fills the cargo box.

import { Data3DTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, Vector3 } from 'three';
import type { MeshStandardMaterialParameters, Texture } from 'three';
import { GRAIN } from './palette.ts';

export interface SharedUniforms {
  uNoise: { value: Texture };
  uLabels: { value: Texture };
  uSky: { value: Data3DTexture };
  // The corner of the sky volume nearest minus infinity, and its sides.
  uSkyLow: { value: Vector3 };
  uSkySize: { value: Vector3 };
  // The inside of the cargo box, which the lamp lights.
  uBoxLow: { value: Vector3 };
  uBoxHigh: { value: Vector3 };
  uLamp: { value: number };
  uTime: { value: number };
}

const NOISE = 256;

// Noise that repeats at the edges of the texture, from a lattice of `columns` by `rows` random values.
function lattice(columns: number, rows: number, random: () => number): (x: number, y: number) => number {
  const values = Array.from({ length: columns * rows }, random);
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [u, v] = [x * columns, y * rows];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [ease(u - i), ease(v - j)];
    const at = (a: number, b: number) => values[(b % rows) * columns + (a % columns)];
    return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
  };
}

// A generator of random numbers that gives the same ones every time, so every visitor gets the same planks.
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// Four patterns in one texture: speckle in red, the streaks of wood in green, a weave in blue, soft patches in alpha.
export function noiseTexture(): DataTexture {
  const random = seeded(7);
  const fine = lattice(128, 128, random);
  const finer = lattice(256, 256, random);
  const streaks = [lattice(4, 32, random), lattice(8, 96, random), lattice(16, 256, random)];
  const patches = [lattice(4, 4, random), lattice(9, 9, random), lattice(21, 21, random)];
  const data = new Uint8Array(NOISE * NOISE * 4);
  for (let y = 0; y < NOISE; y += 1) {
    for (let x = 0; x < NOISE; x += 1) {
      const [u, v] = [x / NOISE, y / NOISE];
      const weave = ((x >> 1) + (y >> 1)) % 2 === 0 ? 0.62 : 0.38;
      const values = [
        fine(u, v) * 0.4 + finer(u, v) * 0.6,
        streaks[0](u, v) * 0.35 + streaks[1](u, v) * 0.4 + streaks[2](u, v) * 0.25,
        weave * 0.6 + finer(u, v) * 0.4,
        patches[0](u, v) * 0.45 + patches[1](u, v) * 0.35 + patches[2](u, v) * 0.2,
      ];
      values.forEach((value, i) => {
        data[(y * NOISE + x) * 4 + i] = Math.round(value * 255);
      });
    }
  }
  const texture = new DataTexture(data, NOISE, NOISE, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec4 surface;
varying vec4 vSurface;
varying vec2 vGrain;
varying vec3 vPlace;
varying vec3 vLocal;
uniform float uTime;
`;

const VERTEX_BODY = /* glsl */ `
vSurface = surface;
vGrain = uv;
vLocal = position;
if ( abs( surface.w - ${GRAIN.leaf}.0 ) < 0.5 ) {
  // Leaves move in the wind, more the further they are from the stem.
  float reach = length( position.xz ) * 0.05;
  transformed.x += sin( uTime * 1.3 + position.y * 0.21 + position.z * 0.3 ) * reach;
  transformed.y += sin( uTime * 1.9 + position.x * 0.35 ) * reach * 0.6;
}
vPlace = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
`;

const FRAGMENT_HEAD = /* glsl */ `
precision highp sampler3D;
uniform sampler2D uNoise;
uniform sampler2D uLabels;
uniform sampler3D uSky;
uniform vec3 uSkyLow;
uniform vec3 uSkySize;
uniform vec3 uBoxLow;
uniform vec3 uBoxHigh;
uniform float uLamp;
varying vec4 vSurface;
varying vec2 vGrain;
varying vec3 vPlace;
varying vec3 vLocal;

bool isGrain( float grain ) {
  return abs( vSurface.w - grain ) < 0.5;
}

// How much brighter or darker the grain makes the plain colour here.
float grainShade() {
  // Cardboard takes its fibres from where they are on the item, so ink on it does not cover them.
  if ( isGrain( ${GRAIN.card}.0 ) || isGrain( ${GRAIN.inked}.0 ) ) {
    vec2 fibre = vec2( dot( vLocal, vec3( 0.009, 0.001, 0.009 ) ), dot( vLocal, vec3( 0.002, 0.05, 0.031 ) ) );
    return 0.93 + texture2D( uNoise, fibre ).g * 0.13;
  }
  vec2 scale = isGrain( ${GRAIN.wood}.0 ) ? vec2( 0.006, 0.055 )
    : isGrain( ${GRAIN.cloth}.0 ) ? vec2( 0.045 )
    : isGrain( ${GRAIN.grass}.0 ) ? vec2( 0.011 ) : vec2( 0.021 );
  vec4 noise = texture2D( uNoise, vGrain * scale );
  if ( isGrain( ${GRAIN.wood}.0 ) ) {
    return 0.74 + noise.g * 0.5;
  }
  if ( isGrain( ${GRAIN.cloth}.0 ) ) {
    return 0.9 + noise.b * 0.12 + noise.a * 0.08;
  }
  if ( isGrain( ${GRAIN.speckle}.0 ) ) {
    return 0.8 + noise.r * 0.24 + noise.a * 0.16;
  }
  if ( isGrain( ${GRAIN.grass}.0 ) ) {
    return 0.62 + noise.r * 0.36 + noise.a * 0.4;
  }
  return 1.0;
}

// The share of the sky that reaches a point facing this way, from the volume around it.
float skyShare( vec3 place, vec3 facing ) {
  vec3 cell = ( place + facing * 5.0 - uSkyLow ) / uSkySize;
  vec4 sky = texture( uSky, cell );
  return clamp( sky.a + dot( sky.rgb * 2.0 - 1.0, facing ), 0.0, 1.0 );
}

// 1 inside the cargo box, fading out over a hand's width around it.
float insideBox( vec3 place ) {
  vec3 in3 = smoothstep( uBoxLow - 5.0, uBoxLow + 1.0, place ) * ( 1.0 - smoothstep( uBoxHigh - 1.0, uBoxHigh + 5.0, place ) );
  return in3.x * in3.y * in3.z;
}
`;

const FRAGMENT_COLOR = /* glsl */ `
#include <color_fragment>
vec3 ink = texture2D( uLabels, vGrain ).rgb;
diffuseColor.rgb *= grainShade() * ( isGrain( ${GRAIN.print}.0 ) || isGrain( ${GRAIN.inked}.0 ) ? ink : vec3( 1.0 ) );
`;

// The sky and the lamp, in place of the light that three would let reach every corner alike.
const FRAGMENT_LIGHT = /* glsl */ `
#include <aomap_fragment>
{
  vec3 facing = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
  float corner = vSurface.z;
  float share = skyShare( vPlace, facing );
  float inside = insideBox( vPlace );
  float open = share * corner;
  // Light bounces between the walls of the box, so a corner in there is warm and never black.
  vec3 lamp = vec3( 1.0, 0.82, 0.6 ) * uLamp * inside * ( 0.45 + 0.55 * max( facing.y, 0.0 ) ) * mix( 0.45, 1.0, share ) * corner;
  // The sky is painted as bright as it looks in a reflection. As light on a wall it counts for less, beside the sun.
  reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * 0.5 * ( open * 0.94 + 0.06 ) + lamp * material.diffuseContribution;
  reflectedLight.indirectSpecular *= mix( 0.25, 1.0, open ) * mix( 1.0, 0.75, inside );
  reflectedLight.directDiffuse *= mix( 0.7, 1.0, corner );
  reflectedLight.directSpecular *= mix( 0.5, 1.0, corner );
  if ( isGrain( ${GRAIN.cloth}.0 ) ) {
    // The fuzz of a fabric catches light at its edges.
    float rim = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
    reflectedLight.indirectDiffuse += material.diffuseContribution * rim * 0.35 * open;
  }
}
`;

// Adds the scene's light and grain to a standard material.
export function patch(material: MeshStandardMaterial, uniforms: Partial<SharedUniforms>, extra: { fragment?: string } = {}): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <project_vertex>', `${VERTEX_BODY}\n#include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', FRAGMENT_COLOR + (extra.fragment ?? ''))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
      .replace('#include <aomap_fragment>', FRAGMENT_LIGHT);
  };
  material.customProgramCacheKey = () => `diorama:${extra.fragment ?? ''}`;
  return material;
}

export function dioramaMaterial(
  uniforms: Partial<SharedUniforms>, parameters: MeshStandardMaterialParameters = {}, extra?: { fragment?: string },
): MeshStandardMaterial {
  return patch(new MeshStandardMaterial({ vertexColors: true, ...parameters }), uniforms, extra);
}

export function glassMaterial(uniforms: Partial<SharedUniforms>): MeshStandardMaterial {
  return dioramaMaterial(uniforms, { transparent: true, opacity: 0.28, depthWrite: false });
}

// A volume that lets all the sky through, for a scene that has not worked out its own.
export function openSky(): Data3DTexture {
  const texture = new Data3DTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
  texture.format = RGBAFormat;
  texture.needsUpdate = true;
  return texture;
}
