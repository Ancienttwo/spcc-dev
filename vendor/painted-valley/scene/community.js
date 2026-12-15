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
  const speed = person.run ? 2.75 : 1.18;
  const distance = seconds * speed;
  const t = (distance / span) % 2;
  const fraction = t < 1 ? t : 2 - t;
  const sign = t < 1 ? 1 : -1;
  return { x: x + dx * fraction, y: y + dy * fraction, heading: Math.atan2(dx * sign, dy * sign), distance };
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
        root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 11);
      }
      entered = true;
      action.time = person.to ? ((pose.distance / stride) % 1) * clip.duration : time % clip.duration;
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
      near.push({ person, pose, d: Math.min(d, Math.hypot(x-pose.x, y-pose.y)), time });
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
        const lane = crowd.pass(pose.x, pose.y, pose.heading, x, y, (X,Y) => clearsRail(X,Y) && streetHeight(X,Y) !== undefined);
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
