// Brings a downloaded bike model to the game's size and axes: length along Z,
// centred, tyres on the ground. `turn` flips a model that faces backwards.
export function fitBike(THREE, model, { length = 2.05, turn = 0 } = {}) {
  const inner = new THREE.Group();
  inner.add(model);
  const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
  inner.rotation.y = (size.x > size.z ? Math.PI / 2 : 0) + turn;
  const long = Math.max(size.x, size.z);
  if (long > 0) inner.scale.setScalar(length / long);
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner), centre = box.getCenter(new THREE.Vector3());
  inner.position.set(-centre.x, -box.min.y, -centre.z);
  // Turning a model round reverses which way its wheel pieces have to spin.
  if (turn) model.traverse((o) => { if (/^Wheel_(Front|Rear)$/.test(o.name)) o.userData.spinDir = -1; });
  const root = new THREE.Group();
  root.add(inner);
  return root;
}
