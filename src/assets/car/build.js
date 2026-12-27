// The finished car: body from d/ (baked surfaces), wheels, cabin and driver from fittings/.
import { buildBody } from './d/build.js';
import { buildWheels, buildInterior, buildDriver, buildSteeringWheel } from './fittings/build.js';

/** For the game: groups that move on their own stay separate. */
let shared = null;
export function buildCarSet(id) {
  shared ||= { interior: buildInterior(), driver: buildDriver(), steeringWheel: buildSteeringWheel(), wheels: buildWheels() };
  return { ...shared, body: buildBody(id) };
}
/** For the viewer: everything in its rest position. */
export function buildCar() {
  const s = buildCarSet(), [x, y, z] = s.steeringWheel.pivot;
  const steering = s.steeringWheel.parts.map(p => ({ ...p, geometry: p.geometry.clone().translate(x, y, z) }));
  return { parts: [...s.body, ...s.interior, ...s.driver, ...steering], wheels: s.wheels.map(w => ({ position: w.position, parts: [...w.spin, ...w.fixed] })) };
}
