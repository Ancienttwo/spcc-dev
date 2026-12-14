"""Plan one flat landing per shared path node, in site metres."""
import math
from collections import defaultdict


def plan(paths):
    arms = defaultdict(list)
    for path in paths:
        for a, b in zip(path['line'], path['line'][1:]):
            for start, end in ((a,b), (b,a)):
                dx, dy = end[0]-start[0], end[1]-start[1]
                arms[tuple(start)].append((math.atan2(dy,dx), path['width']/2, math.hypot(dx,dy)))
    radii = {}
    for point, approaches in arms.items():
        if len(approaches) < 2:
            continue
        approaches.sort()
        radius = 0
        for i, (angle, width, length) in enumerate(approaches):
            prev, other_width, other_length = approaches[i-1]
            gap = (angle-prev) % math.tau
            half = max(width,other_width)
            # Keep chords apart at the tightest inside corner. Limit the
            # nominal setback on short, nearly straight approaches.
            corner = abs(half/math.tan(gap/2))
            trim = max(min(.97,min(length,other_length)*.105), corner+.18)
            radius = max(radius,math.hypot(half,trim))
        radii[point] = round(radius,5)
    return radii


def setback(radii, point, width):
    radius = radii.get(tuple(point))
    return math.sqrt(radius**2-(width/2)**2) if radius else 0
