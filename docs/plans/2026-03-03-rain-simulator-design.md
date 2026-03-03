# High-Performance Rain Simulator Design

## Overview

Web-based rain simulator using Vite + Three.js with GPU-accelerated rendering, custom GLSL shaders, procedural audio, and real-time parameter control.

## Tech Stack

- **Rendering**: Three.js (Core), GLSL (Custom Shaders)
- **Audio**: Web Audio API (procedural white noise)
- **UI**: Tweakpane (real-time parameter control)
- **Build**: Vite

## Project Structure

```
rain-simulator/
├── index.html
├── vite.config.js
├── package.json
├── src/
│   ├── main.js              # Entry: Scene/Camera/Renderer init, animation loop
│   ├── rain/
│   │   ├── RainSystem.js     # InstancedMesh-based raindrop system
│   │   ├── rain.vert.glsl    # Vertex: position, wind, motion blur stretch
│   │   └── rain.frag.glsl    # Fragment: alpha gradient, distance fade
│   ├── ripple/
│   │   ├── RippleSystem.js   # Ground ripple manager (pooling, frequency control)
│   │   ├── ripple.vert.glsl  # Ripple vertex shader
│   │   └── ripple.frag.glsl  # Ripple fragment shader (concentric waves, fadeout)
│   ├── environment/
│   │   └── SceneSetup.js     # Ground plane, Fog, lighting, camera
│   ├── audio/
│   │   └── RainAudio.js      # Web Audio: White noise + Low-pass filter
│   ├── ui/
│   │   └── ControlPanel.js   # Tweakpane: Density, Wind, Speed sliders
│   └── utils/
│       └── ScreenShake.js    # Storm camera shake logic
```

## Rendering Architecture (Raindrops)

- **Geometry**: `PlaneGeometry(0.02, 0.5)` — elongated quad for motion blur
- **Material**: `ShaderMaterial` + custom GLSL
- **InstancedMesh**: Up to 50,000 instances, `count` dynamically controlled by Density slider
- **Per-instance attributes**: `InstancedBufferAttribute` for `aOffset` (initial position), `aSpeed` (per-drop fall speed), `aPhase` (animation offset)
- **Vertex Shader**:
  - `uTime` for y-axis fall animation (modulo cycling)
  - `uWindIntensity` + `uWindDirection` for x/z displacement + quad tilt rotation
  - Camera distance-based quad scaling
- **Fragment Shader**:
  - Vertical alpha gradient (bright center, transparent ends)
  - Distance-based fade-out
  - Additive blending for luminous effect

## Ripple System

- Separate `InstancedMesh` (circular `RingGeometry` or `PlaneGeometry`)
- Pool of 500 ripple instances, recycling inactive ones
- Spawn rate proportional to `rainDensity`
- Shader: expanding radius with decreasing alpha (concentric wave)

## Environment

- **Ground**: Dark reflective surface (`MeshStandardMaterial`, low roughness)
- **Fog**: `THREE.FogExp2` — density linked to rainDensity (thicker during storm)
- **Lighting**: `AmbientLight` + `DirectionalLight` (moonlight/streetlight ambiance)
- **Camera**: `PerspectiveCamera`, slightly downward angle

## Audio

- **White Noise**: `AudioContext` + `createBuffer` for noise generation
- **Low-pass Filter**: `BiquadFilterNode` — cutoff frequency controlled by `rainDensity`
  - Light rain: high cutoff (soft hissing)
  - Storm: low cutoff + volume increase (rough rumbling)
- **Gain Node**: volume proportional to density

## UI (Tweakpane)

| Parameter | Range | Default | Linked To |
|-----------|-------|---------|-----------|
| Rain Density | 0 – 1 | 0.5 | InstancedMesh.count, ripple frequency, audio filter, fog |
| Wind Intensity | 0 – 1 | 0.2 | Shader uniform `uWindIntensity` |
| Rain Speed | 0.5 – 3.0 | 1.0 | Shader uniform `uSpeed` |

## Storm Mode

Triggers automatically when `rainDensity > 0.8`:
- Fog density increases
- Screen Shake: `sin`-based micro-vibration on camera position
- Audio low-pass cutoff drops sharply

## Resize Handling

- `window.addEventListener('resize', ...)`: updates `camera.aspect`, `renderer.setSize`, `renderer.setPixelRatio`
