'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  getExplorePose,
  getLandingPose,
  zoomDestination,
  evaluateFlight,
  getSeatedPovPose,
  getSectionFocusPose,
  type CameraPose,
} from '@/lib/camera-math';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { getStadiumDataset } from '@/lib/stadium-data';
import { transientScene, useStadiumStore } from '@/stores/stadium-store';

interface ActiveFlight {
  from: CameraPose;
  to: CameraPose;
  turn: boolean;
  elapsed: number;
  duration: number;
  arcLift: number;
}

declare global {
  interface Window {
    __STADIUM_DEBUG__?: {
      getInfo: () => {
        stage: string;
        drawCalls: number;
        triangles: number;
        geometries: number;
        textures: number;
        sectionsCount: number;
        seatsCount: number;
        selectedSeatIds: number[];
        focusedSectionId: number | null;
        hideRoof: boolean;
        cameraPos: [number, number, number];
        fov: number;
        roofOpacity: number;
        isFlying: boolean;
      };
      setCamera: (pos: [number, number, number], target: [number, number, number]) => void;
      snapFlight: () => void;
      store: typeof useStadiumStore;
    };
  }
}

export function CameraRig() {
  const { camera, gl, size, invalidate } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const reduceMotion = useReducedMotion();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const flightRef = useRef<ActiveFlight | null>(null);
  const prevKeyRef = useRef('');
  const manualRadius = useRef<number | null>(null);
  const seatedDragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  const stage = useStadiumStore((s) => s.stage);
  const focusedSectionId = useStadiumStore((s) => s.focusedSectionId);
  const activePovSeatId = useStadiumStore((s) => s.stage === 'seated' ? s.activePovSeatId : null);

  const lookTargetVec = useRef(new THREE.Vector3());

  // Set the look direction directly. OrbitControls clamps an intermediate
  // target to its stage limits, which used to cause jumps near a seat.
  const applyPose = useCallback((pose: CameraPose) => {
    const lens = camera as THREE.PerspectiveCamera;
    lens.position.set(...pose.position);
    controlsRef.current?.target.set(...pose.target);
    lens.lookAt(...pose.target);
    if (lens.fov !== pose.fov) {
      lens.fov = pose.fov;
      lens.updateProjectionMatrix();
    }
  }, [camera]);

  const moveTo = useCallback((to: CameraPose, duration: number, arcLift: number, turn = false) => {
    const controls = controlsRef.current;
    invalidate();
    if (duration === 0 && manualRadius.current !== null) {
      // Keep a visitor's orbit and pan when a browser toolbar or resize changes
      // the viewport. Only refit the lens to the new aspect ratio.
      const lens = camera as THREE.PerspectiveCamera;
      lens.fov = to.fov;
      lens.updateProjectionMatrix();
      return;
    }
    manualRadius.current = null;
    const from: CameraPose = {
      position: camera.position.toArray(),
      target: controls?.target.toArray() ?? [...transientScene.camTarget],
      fov: (camera as THREE.PerspectiveCamera).fov,
    };
    if (controls?.enableDamping) {
      // Drain any momentum from a preceding drag before taking over the lens.
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = true;
      applyPose(from);
    }
    if (reduceMotion || duration === 0) {
      flightRef.current = null;
      applyPose(to);
      return;
    }
    flightRef.current = {from, to, elapsed: 0, duration, arcLift, turn};
  }, [applyPose, camera, invalidate, reduceMotion]);

  useLayoutEffect(() => {
    const pov = activePovSeatId;
    const key = [stage, focusedSectionId, pov].join('/');
    const previous = prevKeyRef.current;
    const resize = !previous || previous === key;
    const wasSeated = previous.startsWith('seated/');
    prevKeyRef.current = key;
    const ds = getStadiumDataset();

    if (stage === 'landing') {
      moveTo(getLandingPose(aspect), resize ? 0 : 1, 22);
    } else if (stage === 'explore') {
      moveTo(getExplorePose(aspect), resize ? 0 : 0.95, 18);
    } else if (stage === 'section' && focusedSectionId !== null) {
      const section = ds.sectionMap.get(focusedSectionId);
      if (section) moveTo(getSectionFocusPose(section, aspect), resize ? 0 : 1.05, wasSeated ? 4 : 12, wasSeated);
    } else if (pov !== null) {
      const seat = ds.seatMap.get(pov);
      if (!seat) return;
      const pose = getSeatedPovPose(seat);
      if (!resize) {
        transientScene.seatedYaw = 0;
        transientScene.seatedPitch = 0;
        transientScene.seatedFov = pose.fov;
      }
      moveTo(pose, resize ? 0 : wasSeated ? 0.42 : 1.35, wasSeated ? 0.1 : 4, true);
    }
  }, [activePovSeatId, aspect, focusedSectionId, moveTo, stage]);

  // Drag-to-look & FOV zoom when in Stage 3 ('seated')
  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (useStadiumStore.getState().stage !== 'seated' || flightRef.current) return;
      seatedDragRef.current = { active: true, x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!seatedDragRef.current.active || useStadiumStore.getState().stage !== 'seated') return;
      const dx = e.clientX - seatedDragRef.current.x;
      const dy = e.clientY - seatedDragRef.current.y;
      invalidate();
      seatedDragRef.current.x = e.clientX;
      seatedDragRef.current.y = e.clientY;

      transientScene.seatedYaw = THREE.MathUtils.clamp(
        transientScene.seatedYaw - dx * 0.0045,
        -1.45,
        1.45
      );
      transientScene.seatedPitch = THREE.MathUtils.clamp(
        transientScene.seatedPitch - dy * 0.0038,
        -0.5,
        0.55
      );
    };
    const onPointerUp = () => {
      seatedDragRef.current.active = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (useStadiumStore.getState().stage !== 'seated') return;
      e.preventDefault();
      invalidate();
      transientScene.seatedFov = THREE.MathUtils.clamp(
        transientScene.seatedFov + e.deltaY * 0.03,
        38,
        68
      );
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl, invalidate]);

  // The recording harness uses these for reproducible camera views.
  useEffect(() => {
    const ds = getStadiumDataset();
    window.__STADIUM_DEBUG__ = {
      getInfo: () => {
        const s = useStadiumStore.getState();
        return {
          stage: s.stage,
          drawCalls: gl.info.render.calls,
          triangles: gl.info.render.triangles,
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
          sectionsCount: ds.sections.length,
          seatsCount: ds.seats.length,
          selectedSeatIds: s.selectedSeatIds,
          focusedSectionId: s.focusedSectionId,
          hideRoof: s.hideRoof,
          cameraPos: [
            Number(camera.position.x.toFixed(1)),
            Number(camera.position.y.toFixed(1)),
            Number(camera.position.z.toFixed(1)),
          ],
          fov: (camera as THREE.PerspectiveCamera).fov,
          roofOpacity: Number(transientScene.roofOpacityCurrent.toFixed(2)),
          isFlying: flightRef.current !== null,
        };
      },
      setCamera: (pos, target) => {
        flightRef.current = null;
        invalidate();
        camera.position.set(...pos);
        if (controlsRef.current) {
          controlsRef.current.target.set(...target);
          controlsRef.current.update();
        }
      },
      snapFlight: () => {
        invalidate();
        const flight = flightRef.current;
        if (flight) {
          applyPose(flight.to);
          flightRef.current = null;
        }
        const st = useStadiumStore.getState().stage;
        transientScene.roofOpacityCurrent = st === 'landing' || st === 'seated' ? 0.94 : 0;
      },
      store: useStadiumStore,
    };
    return () => {
      delete window.__STADIUM_DEBUG__;
    };
  }, [applyPose, camera, gl, invalidate]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    const state = useStadiumStore.getState();
    const controls = controlsRef.current;
    const persp = camera as THREE.PerspectiveCamera;

    if (transientScene.resetRequested > 0) {
      transientScene.resetRequested = 0;
      if (state.stage === 'landing') {
        moveTo(getLandingPose(aspect), 0.85, 16);
      } else {
        queueMicrotask(state.returnToLanding);
      }
    }

    if (transientScene.zoomCommand !== 0 && state.stage !== 'seated' && controls) {
      const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
      manualRadius.current = dir.length();
      const factor = transientScene.zoomCommand > 0 ? 0.82 : 1.22;
      const newLen = THREE.MathUtils.clamp(dir.length() * factor, 55, 520);
      dir.setLength(newLen);
      camera.position.copy(controls.target).add(dir);
      transientScene.zoomCommand = 0;
    }

    const flight = flightRef.current;
    if (flight) {
      flight.elapsed += delta;
      const t = Math.min(1, flight.elapsed / flight.duration);
      applyPose(evaluateFlight(flight.from, flight.to, t, flight.arcLift, flight.turn));
      if (t >= 1) flightRef.current = null;
    } else if (state.stage === 'seated' && state.activePovSeatId !== null) {
      // Exact spherical forward vector facing center spot (zero Euler sign ambiguity)
      const seat = getStadiumDataset().seatMap.get(state.activePovSeatId);
      if (seat) {
        const pose = getSeatedPovPose(seat);
        camera.position.set(...pose.position);

        const dx = pose.target[0] - pose.position[0];
        const dy = pose.target[1] - pose.position[1];
        const dz = pose.target[2] - pose.position[2];
        const horiz = Math.hypot(dx, dz) || 1;
        const baseYaw = Math.atan2(dx, dz);
        const basePitch = Math.atan2(dy, horiz);

        const yaw = baseYaw + transientScene.seatedYaw;
        const pitch = THREE.MathUtils.clamp(basePitch + transientScene.seatedPitch, -0.78, 0.72);
        const cosP = Math.cos(pitch);

        lookTargetVec.current.set(
          pose.position[0] + cosP * Math.sin(yaw) * 40,
          pose.position[1] + Math.sin(pitch) * 40,
          pose.position[2] + cosP * Math.cos(yaw) * 40
        );
        camera.lookAt(lookTargetVec.current);
        controls?.target.copy(lookTargetVec.current);

        if (Math.abs(persp.fov - transientScene.seatedFov) > 0.05) {
          persp.fov = reduceMotion
            ? transientScene.seatedFov
            : THREE.MathUtils.lerp(persp.fov, transientScene.seatedFov, 1 - Math.exp(-delta * 10));
          persp.updateProjectionMatrix();
        }
      }
    } else if (controls && manualRadius.current !== null) {
      const dist = camera.position.distanceTo(controls.target);
      const next = zoomDestination(state.stage, manualRadius.current, dist);
      manualRadius.current = dist;
      if (next === 'explore') queueMicrotask(state.enterExplore);
      if (next === 'landing') queueMicrotask(state.returnToLanding);
    }

    camera.position.toArray(transientScene.camPos);
    if (controls) {
      controls.target.toArray(transientScene.camTarget);
    }
    transientScene.camAzimuth = Math.atan2(camera.position.z, camera.position.x);
    transientScene.camRadius = Math.hypot(camera.position.x, camera.position.z);
  });

  const minDistance = stage === 'section' ? 8 : 110;
  const maxDistance = stage === 'section' ? 175 : 520;
  const maxPolarAngle = stage === 'section' ? Math.PI * 0.48 : Math.PI * 0.46;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={stage !== 'seated'}
      enableDamping={!reduceMotion}
      dampingFactor={0.07}
      enablePan={stage === 'section'}
      minDistance={minDistance}
      maxDistance={maxDistance}
      minPolarAngle={0.22}
      maxPolarAngle={maxPolarAngle}
      onStart={() => {
        const controls = controlsRef.current;
        if (!controls || useStadiumStore.getState().stage === 'seated') return;
        flightRef.current = null;
        manualRadius.current = camera.position.distanceTo(controls.target);
      }}
    />
  );
}
