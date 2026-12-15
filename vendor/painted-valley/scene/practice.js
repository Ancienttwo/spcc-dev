import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { dressStudent } from './cast.js';
import {
  pianoSlots,
  pianoX,
  ballRadius,
  hoop,
  shotSeconds,
  shotSpread,
  shotTolerance,
} from '../../../src/walk/activities.ts';

// Temporarily use the same lit room, floor and equipment as the walk.
export function practiceView(renderer, scene, people, venue, structures) {
  const { kind, x, y, ground } = venue;
  const hidden = scene.children.filter((o) => o.visible && !o.isLight && !structures.includes(o));
  for (const o of hidden) o.visible = false;
  const group = new T.Group();
  group.position.set(x, ground, -y);
  scene.add(group);
  const cam = new T.PerspectiveCamera(50, 1, 0.025, 70);
  const disposable = new Set();
  function mesh(geo, color, parent = group) {
    const mat = new T.MeshStandardMaterial({ color, roughness: 0.72 });
    disposable.add(geo);
    disposable.add(mat);
    const m = new T.Mesh(geo, mat);
    parent.add(m);
    return m;
  }
  function companion(X, Z, angle) {
    const rig = clone(people.boy.scene);
    rig.traverse((o) => {
      if (o.isSkinnedMesh) disposable.add(o.skeleton);
      if (!o.isMesh) return;
      o.material = new T.MeshLambertMaterial({ map: o.material.map, side: T.DoubleSide });
      disposable.add(o.material);
    });
    dressStudent(rig, 'boy', 1, people);
    rig.traverse((o) => {
      if (o.isMesh) disposable.add(o.material);
    });
    rig.visible = true;
    rig.position.set(X, 0, Z);
    rig.rotation.y = angle;
    group.add(rig);
    const mixer = new T.AnimationMixer(rig);
    mixer.clipAction(people.boy.animations.find((c) => c.name.startsWith('idle'))).play();
    return { rig, mixer };
  }
  function aim(eye, target, fov) {
    cam.position.set(x + eye[0], ground + eye[1], -y + eye[2]);
    cam.lookAt(x + target[0], ground + target[1], -y + target[2]);
    cam.aspect = renderer.domElement.width / renderer.domElement.height;
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
  let update;
  if (kind === 'basketball') {
    const rim = -hoop.offset;
    const ball = mesh(new T.SphereGeometry(ballRadius, 32, 20), 0xdf6324);
    for (const angle of [
      [0, 0],
      [Math.PI / 2, 0],
      [0, Math.PI / 2],
    ]) {
      const line = mesh(new T.TorusGeometry(ballRadius, 0.003, 6, 48), 0x42231a, ball);
      line.rotation.set(...angle, 0);
    }
    const { mixer, rig } = companion(rim + 1.65, -1.68, 1.83);
    update = (s, dt) => {
      const aspect = renderer.domElement.width / renderer.domElement.height;
      rig.position.z = aspect > 1.75 ? 1.68 : -Math.min(1.68, aspect * 2.26);
      rig.rotation.y = rig.position.z > 0 ? 1.94 : 1.20;
      aim([rim + 6.75, 1.64, 0], [rim, 2.42, 0], aspect < 1 ? 68 : 57);
      mixer.update(dt);
      const t = s.phase === 'shot' ? s.time : 0;
      const u = Math.min(t / shotSeconds, 1);
      const miss = Math.abs(s.error) > shotTolerance;
      const after = Math.max(0, t - shotSeconds);
      const gravity = 9.81;
      const speed = (hoop.height - 1.62) / shotSeconds + (gravity * shotSeconds) / 2;
      const impactSpeed = Math.sqrt(speed * speed + 2 * gravity * (1.62 - ballRadius));
      const bounce = t - (speed + impactSpeed) / gravity;
      const height =
        bounce > 0
          ? ballRadius + bounce * (0.58 * impactSpeed - (gravity * bounce) / 2)
          : 1.62 + t * (speed - (gravity * t) / 2);
      const hitRim = miss && Math.abs(s.error * shotSpread) < hoop.radius + ballRadius;
      ball.visible = s.phase !== 'over';
      ball.position.set(
        rim + 5.23 * (1 - u) + (hitRim ? after * 2.1 : -after * 0.43),
        hitRim && after > 0 ? hoop.height + after * (1.25 - (gravity * after) / 2) : height,
        0.13 * (1 - u) - s.error * shotSpread * u - (hitRim ? after * Math.sign(s.error) : 0),
      );
      ball.rotation.z = t * 7;
    };
  } else if (kind === 'table') {
    const { mixer, rig } = companion(-1.96, -0.15, Math.PI / 2);
    const upper = rig.getObjectByName('upperarm_r');
    const lower = rig.getObjectByName('lowerarm_r');
    const hand = rig.getObjectByName('hand_r');
    const axis = new T.Vector3(),
      base = new T.Vector3(),
      goal = new T.Vector3();
    const parent = new T.Quaternion(),
      delta = new T.Quaternion();
    function bend(bone, tip, dx, dy, dz) {
      bone.getWorldPosition(base);
      tip.getWorldPosition(axis).sub(base).normalize();
      bone.parent.getWorldQuaternion(parent);
      delta.setFromUnitVectors(axis, goal.set(dx, dy, dz).normalize());
      bone.quaternion.premultiply(delta.multiply(parent).premultiply(parent.invert()));
    }
    function paddle(color) {
      const bat = new T.Group();
      group.add(bat);
      const rubber = mesh(new T.CylinderGeometry(0.104, 0.104, 0.018, 32), color, bat);
      rubber.rotation.z = Math.PI / 2;
      const handle = mesh(new T.BoxGeometry(0.02, 0.14, 0.038), 0xba8049, bat);
      handle.position.y = -0.142;
      return bat;
    }
    const near = paddle(0xb32b24),
      far = paddle(0x223235);
    const ball = mesh(new T.SphereGeometry(0.031, 20, 14), 0xffb515);
    const shade = mesh(new T.CircleGeometry(0.035, 18), 0x135466);
    shade.rotation.x = -Math.PI / 2;
    update = (s, dt) => {
      aim([3.05, 1.57, 0], [0, 0.91, 0], renderer.domElement.width < renderer.domElement.height ? 68 : 44);
      mixer.update(dt);
      const preparing = s.phase === 'return' && s.time < 0;
      const outgoing = s.phase === 'return' && !preparing;
      const t = Math.min(1, s.phase === 'ready' ? 0 : preparing ? 1+s.time : s.time);
      const sign = (s.score - Number(preparing)) % 2 === 0 ? 1 : -1;
      const swing = Math.sin(Math.PI * Math.min(1, t / 0.26));
      const forehand = outgoing ? 0 : swing;
      bend(upper, lower, 0.14, -0.3, 0.11);
      bend(lower, hand, 0.3, 0.055 + 0.08 * forehand, -0.04 - 0.15 * forehand);
      hand.getWorldPosition(base);
      group.worldToLocal(base);
      far.rotation.set(0.8 + 0.34 * forehand, 0, -0.42);
      far.position.copy(base).add(goal.set(0.06, 0.15, 0).applyEuler(far.rotation));
      const nearSide = sign * 0.33 * (outgoing ? -1 : 1);
      const travel = outgoing ? 1 - t : t;
      const z = T.MathUtils.lerp(far.position.z, nearSide, travel);
      // Both halves of a rally bounce on the receiving side of the net.
      const b = 0.72;
      const height = Math.max(.2, far.position.y - .807);
      const from = outgoing ? .25 : height, to = outgoing ? height : .25;
      const up = t < b ? (1 - t / b) * from + 1.75 * t * (b - t)
        : (t - b) * to / (1 - b) + 1.75 * (t - b) * (1 - t);
      ball.position.set(T.MathUtils.lerp(far.position.x + 0.04, 1.46, travel), 0.807 + up, z);
      ball.visible = s.phase !== 'over';
      shade.visible = ball.visible && Math.abs(ball.position.x) < 1.36;
      shade.position.set(ball.position.x, 0.782, z);
      const shift = outgoing ? T.MathUtils.smoothstep(t, 0.22, 0.98) : 0;
      near.position.set(1.51 - (outgoing ? 0.24 * swing : 0), 1.04, nearSide * (1 - 2 * shift));
      near.rotation.x = 0.62;
      near.rotation.z = outgoing ? -0.48 * swing : 0.12;
    };
  } else {
    const key = mesh(new T.BoxGeometry(0.046, 0.008, 0.3), 0xf1ac39);
    update = (s) => {
      const narrow = renderer.domElement.width < renderer.domElement.height;
      aim([0, 1.59, narrow ? 2.45 : 1.94], [0, 0.73, 0.15], narrow ? 77 : 43);
      const slot = pianoSlots[s.note] ?? 0;
      const black = !Number.isInteger(slot);
      key.visible = s.note >= 0;

      key.scale.set(black ? 0.62 : 1, 1, black ? 0.58 : 1);
      key.position.set(pianoX(14 + slot), black ? 0.882 : 0.834, black ? 0.25 : 0.328);
    };
  }
  return {
    draw(state, dt) {
      update(state, dt);
      renderer.info.reset();
      renderer.render(scene, cam);
    },
    close() {
      group.removeFromParent();
      for (const item of disposable) item.dispose();
      for (const o of hidden) o.visible = true;
    },
  };
}
