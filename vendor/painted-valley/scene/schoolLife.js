import * as T from 'three';
import { routeAt } from './community.js';
import { dressStudent, faculty, classCast } from './cast.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { pupilAt, pupilRoutes } from '../../../src/walk/pupilRoutes.ts';
import {
  insideHeight,
  nextLevel,
  LANDING,
  STAIR_START,
  HALF_HALL,
  DESK_SEAT_OFFSET,
  buildings,
  elevation,
  layoutAt,
  wingAt,
  indoorOpen,
} from '../../../src/walk/interior.ts';
import { classroomGroup, studentAt, phaseAt, gathering, timetable, DAY } from '../../../src/walk/schoolDay.ts';

const xAxis = new T.Vector3(1, 0, 0);
const axisTurn = new T.Quaternion(),
  parentTurn = new T.Quaternion();

// Pose in rig space, independently of the student's heading and Blender bone roll.
function turn(bone, radians, root) {
  bone.parent.getWorldQuaternion(parentTurn);
  parentTurn.premultiply(root.quaternion.clone().invert());
  axisTurn.setFromAxisAngle(xAxis, radians);
  bone.quaternion.premultiply(parentTurn.clone().invert().multiply(axisTurn).multiply(parentTurn));
}

// Selecting a player replaces the original GLTF material with the outdoor shader.
function uniformMap(material) {
  return material.isShaderMaterial ? material.uniforms.tBase.value : material.map;
}

function actor(people, scene, contact, kind, seed) {
  const teacher = kind === 'teacher';
  const source = people[teacher ? faculty[seed] : kind];
  const rig = clone(source.scene);
  const root = new T.Group();
  rig.visible = true;
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  const bones = {};
  rig.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    const map = uniformMap(o.material);
    o.material = new T.MeshLambertMaterial({ map, side: T.DoubleSide });
    o.frustumCulled = false;
  });
  const scale = teacher ? 1 : dressStudent(rig, kind, seed, people);
  const shadow = contact.clone();
  shadow.position.set(0, 0.012, 0);
  root.add(rig, shadow);
  scene.add(root);
  const mixer = new T.AnimationMixer(rig);
  const clip = (name) => source.animations.find((c) => c.name.split('.')[0] === name);
  const idle = mixer.clipAction(clip('idle')).play();
  const walk = clip('walk') && mixer.clipAction(clip('walk')).play();
  const restore = [];
  const originals = new Map();
  function remember(bone) {
    if (!originals.has(bone)) originals.set(bone, new T.Quaternion());
    originals.get(bone).copy(bone.quaternion);
    restore.push(bone);
  }
  function bend(name, angle) {
    const bone = bones[name];
    if (!bone) return;
    remember(bone);
    turn(bone, angle, root);
  }
  // The girl's idle holds her hands behind her back. Aim both rigs at the
  // desktop in world space instead of applying the same elbow rotation.
  const start = new T.Vector3(),
    goal = new T.Vector3(),
    direction = new T.Vector3();
  const aimRotation = new T.Quaternion();
  function aim(name, child, x, y, z, amount) {
    const bone = bones[name],
      tip = bones[child];
    if (!bone || !tip) return;
    remember(bone);
    bone.getWorldPosition(start);
    root
      .localToWorld(goal.set(x, y, z))
      .sub(start)
      .normalize();
    tip.getWorldPosition(direction).sub(start).normalize();
    bone.parent.getWorldQuaternion(parentTurn);
    axisTurn.setFromUnitVectors(direction, goal);
    aimRotation.copy(parentTurn).invert().multiply(axisTurn).multiply(parentTurn).multiply(bone.quaternion);
    bone.quaternion.slerp(aimRotation, amount);
  }
  // These rigs deform the entire hand from its wrist. Its local +Y axis
  // follows the fingers, while the two palms have opposite roll.
  const wrists = ['l', 'r'].map((side, i) => {
    const sign = i ? -1 : 1;
    const across = new T.Vector3(0, -sign, 0);
    const forward = new T.Vector3(-sign * (0.27 + 0.07 * seed), 0, 1).normalize();
    const normal = new T.Vector3().crossVectors(across, forward);
    const pose = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(across, forward, normal));
    return { bone: bones['hand_' + side], pose };
  });
  function place(p, origin, ground, time, teaching) {
    root.visible = true;
    root.position.set(origin + p.x, ground, -p.y);
    root.rotation.y = Math.PI - p.heading;
    // Restore the animated pose before adding a fresh sitting or teaching gesture.
    for (const bone of restore) bone.quaternion.copy(originals.get(bone));
    restore.length = 0;
    idle.time = (time + seed * 0.63) % idle.getClip().duration;
    idle.setEffectiveWeight(p.walking ? 0 : 1);
    if (walk) {
      walk.setEffectiveWeight(p.walking ? 1 : 0);
      if (p.walking) walk.time = ((p.travelled / (scale * rig.userData.walk_stride)) % 1) * walk.getClip().duration;
    }
    mixer.update(0);
    if (teacher) {
      const t = time + seed * 1.71;
      const wave = teaching ? 0.5 + 0.5 * Math.sin(t * 1.24) : 0;
      bend('upperarm_r', -0.21 * wave);
      bend('lowerarm_r', -0.79 * wave);
      bend('head', teaching ? 0.06 * Math.cos(t * 1.8) : 0.14);
      return;
    }
    const sit = p.sit;
    rig.position.y = -(0.347 + (scale - 1) * 0.89) * sit;
    if (sit > 0) {
      const reading = seed % 3 !== 0;
      bend('spine_01', (reading ? 0.1 : 0.035) * sit);
      for (const s of ['l', 'r']) {
        bend('thigh_' + s, -1.36 * sit);
        bend('calf_' + s, 1.37 * sit);
        bend('skirt_f' + s, -1.32 * sit);
        bend('skirt_b' + s, -1.05 * sit);
        const sign = s === 'l' ? 1 : -1;
        const writing = reading && s === 'r';
        const reach = writing ? 0.1 + 0.016 * Math.sin(time * 3 + seed) : 0.08;
        aim('upperarm_' + s, 'lowerarm_' + s, sign * 0.22, 0.74, reach, sit);
        aim('lowerarm_' + s, 'hand_' + s, sign * (writing ? 0.045 : 0.135), 0.825, writing ? 0.385 : 0.33, sit);
      }
      for (const { bone, pose } of wrists) {
        remember(bone);
        bone.parent.getWorldQuaternion(parentTurn);
        aimRotation.copy(parentTurn).invert().multiply(root.quaternion).multiply(pose);
        bone.quaternion.slerp(aimRotation, sit);
      }
      bend('neck_01', ((reading ? 0.13 : -0.14) + 0.09 * Math.sin(time * 0.85 + seed)) * sit);
    }
  }
  return { root, place };
}

export function schoolLife(scene, people, contact, crowd, inView) {
  const placed = new Set();
  const pool = new Map(),
    routes = new WeakMap();
  return function update(level, x, y, time, portrait) {
    const wing = wingAt(x),
      origin = buildings[wing].x,
      ground = elevation(wing, level);
    placed.clear();
    for (const a of pool.values()) a.root.visible = false;
    const feet = insideHeight(level, { X: x, Y: y });
    const phase = phaseAt(time);
    function show(kind, p, index, key = kind + index) {
      const teacher = kind === 'teacher';
      if (!people[teacher ? faculty[index] : kind]) return;

      if (placed.has(key)) return;
      placed.add(key);
      const floor = p.floor ?? level;
      const X = p.x + origin;
      const nearby = Math.abs((p.floor === undefined ? ground : insideHeight(floor, { X, Y: p.y })) - feet) < 1.5;
      if (p.walking && nearby) {
        const lane = crowd.pass(
          X,
          p.y,
          p.heading,
          x,
          y,
          (ax, ay) =>
            indoorOpen(floor, ax, ay) &&
            nextLevel(floor, { X, Y: p.y }, { X: ax, Y: ay }) === floor &&
            (p.y < STAIR_START || p.y >= LANDING || (ax - origin) * (X - origin) > 0),
        );
        p = { ...p, x: lane.x - origin, y: lane.y };
      }
      const h = p.floor === undefined ? ground : insideHeight(floor, { X: p.x + origin, Y: p.y });
      if (nearby) crowd.add(p.x + origin, p.y);
      if (!inView(p.x + origin, p.y, h)) return;
      let a = pool.get(key);
      if (!a) {
        a = actor(people, scene, contact, kind, index);
        pool.set(key, a);
      }
      a.place(p, origin, h, time, phase.teaching);
    }
    function travellers() {
      for (const [i, route] of pupilRoutes.entries()) {
        const pose = pupilAt(route, time);
        if (!pose || Math.hypot(pose.x - x, pose.y - y) > (portrait ? 13 : 18)) continue;
        const otherWing = wingAt(pose.x) !== wing;
        const stairs = y > STAIR_START && Math.abs(x - origin) < HALF_HALL;
        const otherFloor = level + (x < origin ? 1 : -1);
        if (
          otherWing
            ? Math.abs(insideHeight(pose.floor, { X: pose.x, Y: pose.y }) - feet) > 1.5
            : pose.floor !== level && !(stairs && pose.floor === otherFloor)
        )
          continue;
        show(i % 2 ? 'girl' : 'boy', { ...pose, x: pose.x - origin }, i < 2 ? 3 : 5, 'journey' + i);
      }
    }
    if (Math.abs(x - origin) > 11) return travellers();
    const plan = layoutAt(wing, level);
    const session = phase.session;
    if (wing === 'main' && session.floor === level) {
      const group = gathering(time);
      for (const [i, pose] of group.entries()) {
        if (portrait && i >= 4) break;
        if (Math.hypot(pose.x - x, pose.y - y) > 10) continue;
        show(i % 2 ? 'boy' : 'girl', pose, 1 + Math.floor(i / 2));
      }
    }
    travellers();
    if (session.id === 'home' || session.id === 'club' || session.id === 'lunch') return;
    let count = 0,
      occupiedSide = 0;
    for (const room of plan.rooms) {
      if (room.use !== 'classroom' || (room.id === 'main-3-0' && session.id !== 'math' && session.id !== 'recess'))
        continue;
      count++;
      occupiedSide = room.side;
      let group = routes.get(room);
      if (!group) {
        group = classroomGroup(room, plan.furniture);
        routes.set(room, group);
      }
      const { desks, lanes } = group;
      const { student: look, teacher } = classCast(wing, level, room.side);
      if (room.id !== 'main-3-0') {
        for (const [i, route] of lanes.entries()) {
          const p = studentAt(route, time, i);
          const kind = i ? 'girl' : 'boy';
          show(kind, p, look(kind, 0));
        }
      }
      if (Math.abs(room.center - y) > 9 || (x - origin) * room.side < -2.4) continue;
      const fixed = (x, y, heading, sit = 0) => ({ x, y, heading, sit, walking: false, travelled: 0 });
      show('teacher', fixed(room.side * 6.4, room.center + 3.66, Math.PI + 0.22 * Math.sin(time * 0.72)), teacher);
      if (!phase.teaching && session.id !== 'recess') continue;
      for (const i of portrait ? [4, 8] : [0, 4, 8, 10]) {
        const desk = desks[i];
        const kind = i === 4 || i === 8 ? 'girl' : 'boy';
        show(kind, fixed(desk.x, desk.y - DESK_SEAT_OFFSET, 0, 1), look(kind, i < 8 ? 1 : 2));
      }
    }
    if (!phase.teaching && count < 2 && !(wing === 'main' && level === 3)) {
      for (const i of count ? [1] : [0, 1]) {
        const t = (phase.time / phase.duration + i * 0.5) % 1;
        show(
          i ? 'boy' : 'girl',
          {
            x: count ? -occupiedSide * 0.94 : i ? 0.92 : -0.92,
            y: 2 + 15 * (1 - Math.abs(t * 2 - 1)),
            heading: t < 0.5 ? 0 : Math.PI,
            walking: true,
            travelled: t * 30,
            sit: 0,
          },
          classCast(wing, level, -occupiedSide).student(i ? 'boy' : 'girl', 0),
        );
      }
    }
  };
}

// Duty starts and ends at the arrival positions. Keep time across bells so
// neither prefect jumps when lessons change or the player returns outdoors.
const dutyDuration = DAY - timetable[0].duration - timetable.at(-1).duration;
function gateDuty(elapsed, i) {
  const time = (elapsed % DAY) - timetable[0].duration;
  const leg = dutyDuration / (i ? 14 : 16);
  const index = Math.floor(time / leg);
  const local = time - index * leg;
  const out = index % 2 === 0;
  const side = i ? 1 : -1;
  const length = i ? 2.8 : 3.5;
  const t = local - (i ? 6 : 2);
  const travel = length * 1.3;
  const u = T.MathUtils.clamp(t / travel, 0, 1);
  const distance = length * T.MathUtils.smoothstep(u, 0, 1);
  const speed = (6 * u * (1 - u) * length) / travel;
  const turn = T.MathUtils.smoothstep(t, -0.8, 0) - T.MathUtils.smoothstep(t, travel, travel + 0.8);
  const rest = -side * 0.45;
  const walking = (side * (out ? 1 : -1) * Math.PI) / 2;
  const facing = T.MathUtils.lerp(rest, walking, turn);
  return {
    x: (i ? 21 : 19) + side * (out ? distance : length - distance),
    rotation: T.MathUtils.lerp(Math.PI, facing, T.MathUtils.smoothstep(time, 0, 1.2)),
    moving: Math.min(1, speed / 0.8),
    metres: index * length + distance,
  };
}

export function gateTraffic(people, scene, field, material, crowd) {
  const walkers = [];
  function addWalker(name, i, yard) {
    const source = people[name];
    if (!source) return;
    const root = clone(source.scene);
    const mixer = new T.AnimationMixer(root);
    const clip = source.animations.find((c) => c.name.split('.')[0] === 'walk');
    if (!clip || !(root.userData.walk_stride > 0)) return;
    root.traverse((o) => {
      if (o.isSkinnedMesh) {
        o.material = material(name, uniformMap(o.material));
        o.frustumCulled = false;
      }
    });
    const scale = dressStudent(root, name, yard ? 4 : i + 1, people, material);
    scene.add(root);
    const walk = mixer.clipAction(clip).play();
    const idle = mixer.clipAction(source.animations.find((c) => c.name.split('.')[0] === 'idle')).play();
    walkers.push({ root, mixer, walk, idle, i, scale, yard });
  }
  addWalker('boy', 0);
  addWalker('girl', 1);
  let visited = false;
  function visitYard() {
    addWalker('boy', 0, { at: [-6, 1], to: [-13, 1], face: 0, pause: 3 });
    addWalker('girl', 1, { at: [-11, 3.1], to: [-6, 3.1], face: Math.PI, pause: 4 });
    visited = true;
  }
  return (elapsed, camera) => {
    const near = Math.hypot(camera.position.x - 18, camera.position.z - 149) < 42;
    const { session, time } = phaseAt(elapsed);
    const leaving = session.id === 'home';
    const inYard = Math.hypot(camera.position.x + 9, camera.position.z - 136) < 19;
    if (inYard && !visited) visitYard();
    for (const { root, mixer, walk, idle, i, scale, yard } of walkers) {
      root.visible = yard ? inYard : near;
      if (!root.visible) continue;
      // Finish at the entrance or pickup point instead of snapping eleven metres
      // backwards every time the walk reaches the end of the strip.
      const patrol = yard && routeAt(yard, elapsed + i * 2);
      const duty = !yard && !leaving && session.id !== 'arrival' ? gateDuty(elapsed, i) : null;
      const metres = patrol?.distance ?? duty?.metres ?? Math.min(11, Math.max(0, time - i * 1.7) * 1.24);
      const moving = patrol?.moving ?? duty?.moving ?? T.MathUtils.smoothstep(Math.min(metres, 11 - metres), 0, 0.45);
      walk.setEffectiveWeight(moving);
      idle.setEffectiveWeight(1 - moving);
      idle.time = elapsed % idle.getClip().duration;
      const direction = (i ? -1 : 1) * (leaving ? -1 : 1);
      const x = patrol?.x ?? duty?.x ?? (i ? 21 : 19) + direction * (leaving ? metres : metres - 11);
      const z = patrol ? 140 - patrol.y : 148.1 + i * 0.83;
      const { x: px, y: pz } = field.uniforms.uWalker.value;
      const lane = crowd.pass(x, 140 - z, (direction * Math.PI) / 2, px, 140 - pz, (_, Y) =>
        yard ? Y > 0 && Y < 4 : Y > -10 && Y < -7,
      );
      const depth = 140 - lane.y;
      crowd.add(x, lane.y);
      root.position.set(x, field.heightAt(x, depth), depth);
      if (patrol) {
        const delta = Math.PI - patrol.heading - root.rotation.y;
        root.rotation.y += 0.2 * Math.atan2(Math.sin(delta), Math.cos(delta));
      } else {
        root.rotation.y =
          duty?.rotation ??
          direction * (Math.PI / 2 + (leaving ? 0 : (Math.PI / 2) * T.MathUtils.smoothstep(metres, 10, 11)));
      }
      walk.time = ((metres / (scale * root.userData.walk_stride)) % 1) * walk.getClip().duration;
      mixer.update(0);
    }
  };
}
