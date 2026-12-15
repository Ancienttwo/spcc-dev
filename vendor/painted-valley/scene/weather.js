import * as T from 'three';

// One camera-local shower, using the exterior depth buffer for roofs and walls.
export function weather(scene, field, small) {
  let drops;
  let previous;
  let clearHaze;
  function makeRain() {
    const count = small ? 420 : 1100;
    const geometry = new T.BufferGeometry();
    const vertices = new T.BufferAttribute(new Float32Array(count * 6), 3);
    vertices.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', vertices);
    const rain = new T.LineSegments(geometry, new T.LineBasicMaterial({
      color: 0xc8e3ef, transparent: true, opacity: .38, depthWrite: false,
    }));
    rain.frustumCulled = false;
    const seeds = Array.from({length: count}, () => ({
      x: Math.random()*20, y: Math.random()*10, z: Math.random()*20, speed: 8+Math.random()*3,
    }));
    scene.add(rain);
    return { rain, vertices, seeds };
  }
  return (mode, camera, dt, relit, covered) => {
    if (previous === undefined || relit) clearHaze = field.uniforms.uFogDensity.value;
    if (previous !== mode || relit) {
      field.setLight({ fogDensity: mode === 'mist' ? .009 : mode === 'rain' ? .0035 : clearHaze,
        cloudShade: mode === 'sun' ? .15 : .56 });
      previous = mode;
    }
    if (mode !== 'rain' || covered) {
      if (drops) drops.rain.visible = false;
      return;
    }
    drops ??= makeRain();
    const {rain, vertices, seeds} = drops;
    rain.visible = true;
    // Keep the streaks anchored in world space while the player moves.
    const {x,y,z} = camera.position;
    for (const [i,seed] of seeds.entries()) {
      seed.y -= dt*seed.speed;
      seed.x += dt*1.2;
      const px = seed.x + Math.round((x-seed.x)/20)*20;
      const py = seed.y + Math.round((y-seed.y)/10)*10;
      const pz = seed.z + Math.round((z-seed.z)/20)*20;
      vertices.setXYZ(i*2,px,py,pz);
      vertices.setXYZ(i*2+1,px-.022,py+seed.speed*.017,pz);
    }
    vertices.needsUpdate = true;
  };
}
