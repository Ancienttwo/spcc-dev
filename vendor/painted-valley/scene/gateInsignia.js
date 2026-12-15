import * as T from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import inscriptions from './inscriptions.json';
import mark from './spcc-mark.jpg';

export function gateInsignia(detail, celFor, shadowCasters, sunLayer) {
  function mount(name, geometry, material, y, z) {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(5.24, y, z);
    mesh.layers.enable(sunLayer);
    shadowCasters.push(mesh);
    detail.add(mesh);
  }
  const bronze = celFor({ name: 'lettering', color: new T.Color(0x493426) }, 0);
  const loader = new SVGLoader();
  for (const [name, y, face, width, height] of [
    ['聖保羅男女中學', 5.55, .02, 2.62, .306],
    ["ST. PAUL'S CO-EDUCATIONAL COLLEGE", 4.146, .3475, 4.31, .204],
  ]) {
    const shapes = loader.parse(inscriptions[name]).paths.flatMap(path => path.toShapes());
    const geometry = new T.ExtrudeGeometry(shapes, {
      depth: 90, bevelThickness: 9, bevelSize: 8, bevelSegments: 1, curveSegments: 3,
    });
    geometry.center();
    geometry.computeBoundingBox();
    const size = geometry.boundingBox.getSize(new T.Vector3());
    geometry.rotateX(Math.PI);
    geometry.scale(width / size.x, height / size.y, .036 / size.z);
    mount(name, geometry, bronze, y, face + .018);
  }

  // The cross occupies the left 142 px of the 782 × 142 school wordmark.
  const outline = [[30,2],[112,2],[93,33],[110,50],[141,30],[141,112],[110,93],[93,110],
    [112,141],[30,141],[50,110],[32,93],[2,112],[2,30],[32,50],[50,32]];
  const shape = new T.Shape(outline.map(([x,y]) => new T.Vector2(x-71,71-y)));
  const backing = new T.ExtrudeGeometry(shape, { depth: 9, bevelThickness: 1.4, bevelSize: 1.5, bevelSegments: 1 });
  mount('crest-frame', backing.scale(.012,.012,.012), celFor({name:'ivory',color:new T.Color(0xeee3cb)},0), 10.29, .393);
  const badge = new T.ShapeGeometry(shape);
  const { position, uv } = badge.attributes;
  for (let i=0; i<position.count; i++) uv.setXY(i,(position.getX(i)+71)/782,(position.getY(i)+71)/142);
  const map = new T.TextureLoader().load(mark);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  mount('school-crest', badge.scale(.012,.012,.012), celFor({name:'crest',color:new T.Color(0xffffff),map},0), 10.29, .527);
}
