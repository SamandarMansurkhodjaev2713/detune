import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from 'three';

/**
 * The studio as the glossy parts see it: one large soft window behind on the left, a weak cool one
 * on the right, a strip over the player and a dark wall that gives the black knobs an edge.
 */
export function room(gl: WebGLRenderer): Texture {
  const s = new Scene();
  const walls = new Mesh(
    new BoxGeometry(12, 7, 12),
    new MeshBasicMaterial({ color: new Color(0.63, 0.63, 0.64), side: BackSide }),
  );
  walls.position.y = 2.5;
  s.add(walls);
  const card = (
    at: [number, number, number],
    w: number,
    h: number,
    c: [number, number, number],
  ): void => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(...c) }));
    m.position.set(...at);
    m.lookAt(new Vector3(0, 0, 0));
    s.add(m);
  };
  card([-3.4, 3.9, -2.7], 3, 2.6, [12.6, 12.5, 12.3]);
  card([4.4, 3.4, 1.4], 2.6, 3.4, [2, 2.05, 2.15]);
  card([-0.6, 3.6, 4.4], 5, 0.7, [3.4, 3.4, 3.4]);
  card([3.2, 0.6, -4.6], 5, 2.6, [0.05, 0.05, 0.055]);
  card([-5, 0.4, 2.2], 4, 2, [0.1, 0.1, 0.1]);
  const p = new PMREMGenerator(gl);
  const t = p.fromScene(s, 0.018).texture;
  p.dispose();
  s.traverse((o) => {
    if (o instanceof Mesh) {
      (o.geometry as BoxGeometry).dispose();
      (o.material as MeshBasicMaterial).dispose();
    }
  });
  return t;
}
