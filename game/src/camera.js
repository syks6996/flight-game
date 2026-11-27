// camera.js — the chase camera. It follows behind and above the plane with a
// smooth lag, never snaps, and drifts a little with speed so the view feels
// fast without ever fighting the pilot.

// three.min.js is loaded by index.html as a classic script and sets window.THREE.
const THREE = window.THREE;

export function createCamera(camera) {
  const desired = new THREE.Vector3();
  const current = new THREE.Vector3(0, 120, 400);
  const lookTarget = new THREE.Vector3();
  let lookOffset = 0;
  // Shot closeup: the ?shot= frames pull the camera in so the plane fills
  // more of the frame (a screenshot-first differentiator). Gameplay is
  // untouched — closeup is only ever enabled by the shot staging path.
  let closeup = false;

  return {
    setCloseup(on) { closeup = Boolean(on); },
    /** Snap the camera behind the plane (used on reset and shot staging). */
    snap(planePos, heading, pitch) {
      const back = closeup ? 21 : 30;
      const up = closeup ? 6.5 : 9;
      current.set(
        planePos.x - Math.sin(heading) * back,
        planePos.y + up,
        planePos.z + Math.cos(heading) * back,
      );
      void pitch;
    },
    update(dt, planePos, heading, pitch, roll, speed, mouseLook) {
      const distance = closeup ? 21 + speed * 0.10 : 30 + speed * 0.16;
      const height = closeup ? 6.5 + speed * 0.04 : 9 + speed * 0.06;
      const backX = -Math.sin(heading);
      const backZ = Math.cos(heading);
      desired.set(
        planePos.x + backX * distance,
        planePos.y + height,
        planePos.z + backZ * distance,
      );
      // Mouse look: holding the button lets the pilot glance sideways.
      if (mouseLook) lookOffset = mouseLook.x * 14;
      else lookOffset *= Math.pow(0.05, dt);
      desired.x += Math.cos(heading) * lookOffset;
      desired.z += Math.sin(heading) * lookOffset;
      const groundMin = 4;
      if (desired.y < groundMin) desired.y = groundMin;
      // Smooth follow: position chases the desired spot, never teleports.
      const k = 1 - Math.pow(0.0015, dt);
      current.lerp(desired, k);
      camera.position.copy(current);
      const fwd = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading));
      lookTarget.copy(planePos).addScaledVector(fwd, 26);
      lookTarget.y += 2 + pitch * 8;
      lookTarget.x += Math.cos(heading) * lookOffset * 0.6;
      lookTarget.z += Math.sin(heading) * lookOffset * 0.6;
      camera.lookAt(lookTarget);
      // A touch of roll with the plane sells the bank without tilting the world.
      camera.rotation.z += roll * 0.12;
      camera.up.set(0, 1, 0);
    },
  };
}
