// Community GLBs are independent, already compressed rigs. A single cache
// follows the active camera across indoor and outdoor scenes.
import * as T from 'three';
import roster from '../../../data/walk/community.json';
import { elevation, wingAt } from '../../../src/walk/interior.ts';
import { clearsRail, streetHeight } from '../../../src/walk/streets.ts';
import { toThreeZ } from '../../../src/walk/sceneApi.ts';

export function routeAt(person, seconds) {
  const [x, y] = person.at;
  if (!person.to) return { x, y, heading: person.face, distance: 0 };
  const dx = person.to[0] - x,
    dy = person.to[1] - y;
  const span = Math.hypot(dx, dy);
  const pause = person.pause ?? 0;
  const speed = person.run ? 2.75 : pause ? 0.92 : 1.18;
  const ease = pause ? 0.45 : 0;
  const travel = span / speed + ease;
  const leg = travel + pause;
  const index = Math.floor(seconds / leg);
  const back = index % 2 === 1;
  const local = seconds - index * leg;
  // Integrate the acceleration and braking ramps so the animation and feet
  // both come to rest before the worker turns toward the planting bed.
  const remaining = Math.max(0, travel - local);
  const ramp = ease ? Math.min(1, local / ease, remaining / ease) : 1;
  const metres =
    local >= travel
      ? span
      : local < ease
        ? (speed * local * local) / (2 * ease)
        : remaining < ease
          ? span - (speed * remaining * remaining) / (2 * ease)
          : speed * (local - ease / 2);
  const fraction = back ? 1 - metres / span : metres / span;
  const sign = back ? -1 : 1;
  const direction = Math.atan2(dx * sign, dy * sign);
  const heading = local >= travel ? person.face : direction;
  return {
    x: x + dx * fraction,
    y: y + dy * fraction,
    heading,
    // Keep the avoidance axis fixed through the pause and reversal, even
    // when a player is standing directly on the patrol endpoint.
    axis: Math.atan2(dx, dy),
    distance: index * span + metres,
    moving: ramp,
    cycle: leg * 2,
  };
}

function createActor(person, gltf, outdoorMaterial, contact) {
  const indoor = person.floor !== undefined;
  const root = gltf.scene;
  const mixer = new T.AnimationMixer(root);
  const name = person.run ? 'run' : person.to ? 'walk' : 'idle';
  const clip = gltf.animations.find((c) => c.name === name);
  const stride = root.userData[name + '_stride'];
  if (!clip || (person.to && !(stride > 0))) throw new Error('Missing animation for ' + person.id);
  const action = mixer.clipAction(clip).play();
  const idle = person.pause ? mixer.clipAction(gltf.animations.find((c) => c.name === 'idle')).play() : null;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const map = o.material.map;
    o.material.dispose();
    o.material = indoor
      ? new T.MeshLambertMaterial({ map, side: T.DoubleSide })
      : outdoorMaterial(person.id, map);
    o.frustumCulled = false;
  });
  const shadow = indoor ? contact.clone() : null;
  if (shadow) {
    shadow.position.set(0, 0.012, 0);
    root.add(shadow);
  }
  root.name = person.id;
  let entered = false;
  return {
    root,
    update(parent, pose, height, time, dt) {
      if (!root.parent) parent.add(root);
      root.visible = true;
      root.position.set(pose.x, height, indoor ? -pose.y : toThreeZ(pose.y));
      const target = Math.PI - pose.heading;
      if (!person.to || !entered) root.rotation.y = target;
      else {
        const delta = target - root.rotation.y;
        root.rotation.y +=
          Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * (person.pause ? 5 : 11));
      }
      entered = true;
      action.time = person.to ? ((pose.distance / stride) % 1) * clip.duration : time % clip.duration;
      if (idle) {
        idle.time = time % idle.getClip().duration;
        idle.setEffectiveWeight(1 - pose.moving);
        action.setEffectiveWeight(pose.moving);
      }
      mixer.update(0);
    },
    release() {
      root.removeFromParent();
      shadow?.removeFromParent();
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      root.traverse((o) => {
        if (!o.isMesh) return;
        const texture = indoor ? o.material.map : o.material.uniforms.tBase.value;
        texture?.dispose();
        texture?.image?.close?.();
        o.geometry.dispose();
        o.material.dispose();
        o.skeleton?.dispose();
      });
    },
  };
}

export function community(loader, base, field, crowd, outdoorMaterial) {
  const cache = new Map(),
    loading = new Set(),
    failed = new Set();
  let clock = 0;
  function request(person, contact) {
    const key = person.id;
    loading.add(key);
    loader
      .loadAsync(base + 'community/' + key + '.glb')
      .then((gltf) => {
        cache.set(key, createActor(person, gltf, outdoorMaterial, contact));
      })
      .catch((error) => {
        failed.add(key);
        console.error('Cannot load community member ' + key, error);
      })
      .finally(() => loading.delete(key));
  }
  return (scene, camera, dt, floor, x, y, contact, pickup = true, inView) => {
    clock += dt;
    const indoor = floor !== undefined;
    const small = camera.aspect < 0.85;
    for (const a of cache.values()) a.root.visible = false;
    if (!indoor && !field.uniforms.uWalker.value.w) return;
    const near = [];
    for (const [i, person] of roster.entries()) {
      if (person.floor !== floor || (person.pickup && !pickup)) continue;
      if (indoor && wingAt(x) !== wingAt(person.at[0])) continue;
      const time = clock + i * 1.37;
      const pose = routeAt(person, time);
      const d = Math.hypot(
        camera.position.x - pose.x,
        camera.position.z - (indoor ? -pose.y : toThreeZ(pose.y)),
      );
      if (d > (indoor ? 15 : 32)) continue;
      near.push({ person, pose, d: Math.min(d, Math.hypot(x - pose.x, y - pose.y)), time });
    }
    near.sort((a, b) => a.d - b.d);
    for (const { person, pose, time } of near.slice(0, small ? 4 : 6)) {
      const key = person.id;
      const a = cache.get(key);
      if (!a) {
        if (loading.size < 2 && !loading.has(key) && !failed.has(key)) request(person, contact);
        continue;
      }
      cache.delete(key);
      cache.set(key, a);
      if (person.to) {
        const lane = crowd.pass(
          pose.x,
          pose.y,
          pose.axis,
          x,
          y,
          (X, Y) => clearsRail(X, Y) && streetHeight(X, Y) !== undefined,
        );
        pose.x = lane.x;
        pose.y = lane.y;
      }
      crowd.add(pose.x, pose.y);
      const h = indoor
        ? elevation(wingAt(pose.x), floor)
        : (streetHeight(pose.x, pose.y) ?? field.heightAt(pose.x, toThreeZ(pose.y)));
      if (!indoor || inView(pose.x, pose.y, h)) a.update(scene, pose, h, time, dt);
    }
    for (const [key, a] of cache) {
      if (cache.size <= (small ? 7 : 10)) break;
      if (a.root.visible) continue;
      a.release();
      cache.delete(key);
    }
  };
}
