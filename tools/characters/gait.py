"""Walk and run cycles whose feet stay planted, for rig_student.py. Plain numpy, so it runs without Blender.

A cycle is one stride: two steps, the left foot landing at the start and the right foot halfway. The walk page
moves the cycle on by the distance walked (src/walk/controller.ts: WALK_STRIDE, RUN_STRIDE), so a foot on the
ground has to move back under the hips by exactly one stride per cycle. The ankle's path is laid out in metres
(planted, rolling up onto the toes, swinging through), the hips are kept as high as the legs can reach, and the
thigh and knee angles come from two-bone IK. The bone layout is rig_student.py's, as shares of body height.
"""
import math

import numpy as np

HIP, KNEE, ANKLE = 0.55, 0.29, 0.075  # joint heights over the ground, as shares of body height
TOE = (0.06, -0.055)  # toe tip from the ankle: forward, up
# stride and speed in metres; duty: share of the cycle a foot is down; ahead: share of the planted sweep in front
# of the hip; roll: share of stance spent rolling onto the toes, up to `toes` degrees; lift: swing height (share of
# body height), kick: how early in the swing the heel rises; sink: extra knee bend; lean, arm, fore in degrees.
WALK = dict(stride=1.15, speed=1.4, duty=0.57, ahead=0.42, roll=0.22, toes=30, lift=0.06, kick=1.0, sink=0.005,
            lean=3, arm=18, fore=-14)
RUN = dict(stride=2.2, speed=3.6, duty=0.3, ahead=0.42, roll=0.3, toes=38, lift=0.22, kick=0.6, sink=0.03,
           lean=9, arm=40, fore=-75)


def hermite(p0, v0, p1, v1, u):
    """cubic from p0 to p1 with slopes v0 and v1 (per unit u)."""
    u2, u3 = u * u, u * u * u
    return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * v0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * v1


def toe_roll(ground_x, phi, h):
    """ankle (forward, up) when the heel has lifted phi radians about the toe tip planted ahead of ground_x."""
    tx, tz = TOE[0] * h, TOE[1] * h
    ang = math.atan2(-tz, -tx) - phi  # the ankle as seen from the toe tip, turned up and over it
    r = math.hypot(tx, tz)
    return ground_x + tx + r * math.cos(ang), ANKLE * h + tz + r * math.sin(ang)


class Leg:
    """Where one ankle is (metres, forward of the hip joint, up from the ground) at a share p of the cycle."""

    def __init__(self, g, h):
        self.g, self.h = g, h
        self.land = g["stride"] * g["duty"] * g["ahead"]  # lands this far ahead; the toes reach the rest behind
        self.rise = g["roll"] * g["duty"]  # the last part of stance rolls up onto the toes

    def stance(self, p):
        g, h = self.g, self.h
        x = self.land - g["stride"] * p  # planted: the ground moves back one stride a cycle
        roll = (p - (g["duty"] - self.rise)) / self.rise
        if roll <= 0:
            return x, ANKLE * h, 0.0
        phi = math.radians(g["toes"]) * roll * roll
        ax, az = toe_roll(x, phi, h)
        return ax, az, phi

    def at(self, p):
        """ankle forward, ankle up, heel lift (radians)."""
        g = self.g
        p %= 1.0
        if p < g["duty"]:
            return self.stance(p)
        u = (p - g["duty"]) / (1 - g["duty"])
        x0, z0, phi0 = self.stance(g["duty"] - 1e-9)
        span = 1 - g["duty"]
        v0 = (x0 - self.stance(g["duty"] - 0.01)[0]) / 0.01 * span  # leave at the speed it rolled
        v1 = -g["stride"] * span  # land moving back with the ground, so there is no skid
        x = hermite(x0, v0, self.land, v1, u)
        up = math.sin(math.pi * u ** g["kick"]) ** 1.5  # a run kicks the heel up early in the swing
        z = (1 - u) * z0 + u * ANKLE * self.h + g["lift"] * self.h * up
        return x, z, phi0 * (1 - u) ** 2


def ik(dx, dz, h, reach=0.998):
    """thigh swing forward and knee bend (radians) that put the ankle at dx forward, dz below the hip."""
    lt, ls = (HIP - KNEE) * h, (KNEE - ANKLE) * h
    d = min(math.hypot(dx, dz), (lt + ls) * reach)
    base = math.atan2(dx, dz)
    open_ = math.acos(np.clip((lt * lt + d * d - ls * ls) / (2 * lt * d), -1, 1))
    knee = math.pi - math.acos(np.clip((lt * lt + ls * ls - d * d) / (2 * lt * ls), -1, 1))
    return base + open_, knee


def hip_height(legs, g, h, n=96):
    """the hips each moment: as high as the planted legs reach, smoothed round the cycle, then sunk a little."""
    lt, ls = (HIP - KNEE) * h, (KNEE - ANKLE) * h
    top = np.full(n, HIP * h)
    for i in range(n):
        for leg, off in legs:
            p = (i / n + off) % 1
            if p < g["duty"]:
                x, z, _ = leg.at(p)
                top[i] = min(top[i], z + math.sqrt(max((lt + ls) ** 2 * 0.995 - x * x, 0)))
    spec = np.fft.rfft(top)
    spec[5:] = 0  # keep the stride's own rise and fall, lose the corners
    smooth = np.fft.irfft(spec, n)
    return smooth - (smooth - top).clip(min=0).max() - g["sink"] * h  # never above what the legs reach


def cycle(kind, h, frames):
    """per frame: {bone: (rx, ry, rz) degrees} and the hips' rise in metres, for 'walk' or 'run'."""
    g = WALK if kind == "walk" else RUN
    leg = Leg(g, h)
    legs = [(leg, 0.0), (leg, 0.5)]
    hips = hip_height(legs, g, h)
    out = []
    for f in range(frames + 1):
        s = f / frames
        H = np.interp(s, np.arange(len(hips) + 1) / len(hips), np.append(hips, hips[0]))
        rot = {}
        for side, off in (("L", 0.0), ("R", 0.5)):
            x, z, phi = leg.at(s + off)
            th, kn = ik(x, H - z, h)
            rot[f"thigh.{side}"] = (-math.degrees(th), 0, 0)
            rot[f"shin.{side}"] = (math.degrees(kn), 0, 0)
            rot[f"foot.{side}"] = (math.degrees(th - kn + phi), 0, 0)
        out.append((rot | upper(g, 2 * math.pi * s), H - HIP * h))
    return out


def upper(g, t):
    """arms swing against the legs a touch late, the spine turns with them and the head keeps still."""
    c = math.cos(t - 0.35)
    fl = g["fore"] - 8 * max(0.0, -c) ** 1.5
    fr = g["fore"] - 8 * max(0.0, c) ** 1.5
    return {"upper_arm.L": (g["arm"] * c, 14, 0), "upper_arm.R": (-g["arm"] * c, -14, 0),
            "forearm.L": (fl, 0, 0), "forearm.R": (fr, 0, 0),
            "spine": (-g["lean"], 0, 4 * math.cos(t)), "chest": (0, 0, -3 * math.cos(t)),
            "head": (g["lean"] * 0.6, 0, -1.5 * math.cos(t))}


def ankles(frames, h):
    """forward kinematics back to the ankles (forward, up), to check the cycle: list of (L, R) per frame."""
    lt, ls = (HIP - KNEE) * h, (KNEE - ANKLE) * h
    rows = []
    for rot, rise in frames:
        H = HIP * h + rise
        pair = []
        for side in "LR":
            th = math.radians(-rot[f"thigh.{side}"][0])
            kn = math.radians(rot[f"shin.{side}"][0])
            pair.append((lt * math.sin(th) + ls * math.sin(th - kn), H - lt * math.cos(th) - ls * math.cos(th - kn)))
        rows.append(pair)
    return rows
