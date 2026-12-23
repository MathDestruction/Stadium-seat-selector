'use client';

import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  EXPLORE_POSE,
  LANDING_POSE,
  ZOOM_EXPLORE_THRESHOLD,
  ZOOM_LANDING_THRESHOLD,
  evalFlightArc,
  getSeatedPovPose,
  getSectionFocusPose,
  type CameraPose,
} from '@/lib/camera-math';
import { getStadiumDataset } from '@/lib/stadium-data';
import { transientScene, useStadiumStore } from '@/stores/stadium-store';

interface ActiveFlight {
  fromPos: [number, number, number];
  toPos: [number, number, number];
  fromTarget: [number, number, number];
  toTarget: [number, number, number];
  fromFov: number;
  toFov: number;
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
  const { camera, gl, scene } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const flightRef = useRef<ActiveFlight | null>(null);
  const prevKeyRef = useRef<string>('');
  const seatedDragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  const stage = useStadiumStore((s) => s.stage);
  const focusedSectionId = useStadiumStore((s) => s.focusedSectionId);
  const activePovSeatId = useStadiumStore((s) => s.activePovSeatId);

  const lookTargetVec = useRef(new THREE.Vector3());

  const startFlight = (pose: CameraPose, duration = 0.95, arcLift = 20) => {
    const controls = controlsRef.current;
    const fromTarget: [number, number, number] = controls
      ? [controls.target.x, controls.target.y, controls.target.z]
      : [...transientScene.camTarget];
    const persp = camera as THREE.PerspectiveCamera;
    flightRef.current = {
      fromPos: [camera.position.x, camera.position.y, camera.position.z],
      toPos: pose.position,
      fromTarget,
      toTarget: pose.target,
      fromFov: persp.fov,
      toFov: pose.fov,
      elapsed: 0,
      duration,
      arcLift,
    };
  };

  // Trigger smooth camera flights on stage / focusedSection / activePovSeat changes
  useEffect(() => {
    const key = `${stage}:${focusedSectionId ?? ''}:${activePovSeatId ?? ''}`;
    if (prevKeyRef.current === key) return;
    const isInitial = prevKeyRef.current === '';
    prevKeyRef.current = key;

    if (isInitial) {
      camera.position.set(...LANDING_POSE.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...LANDING_POSE.target);
        controlsRef.current.update();
      }
      return;
    }

    const ds = getStadiumDataset();
    if (stage === 'landing') {
      startFlight(LANDING_POSE, 1.0, 22);
    } else if (stage === 'explore') {
      startFlight(EXPLORE_POSE, 0.9, 18);
    } else if (stage === 'section' && focusedSectionId !== null) {
      const sec = ds.sectionMap.get(focusedSectionId);
      if (sec) startFlight(getSectionFocusPose(sec), 0.95, 16);
    } else if (stage === 'seated' && activePovSeatId !== null) {
      const seat = ds.seatMap.get(activePovSeatId);
      if (seat) {
        transientScene.seatedYaw = 0;
        transientScene.seatedPitch = 0;
        transientScene.seatedFov = 58;
        startFlight(getSeatedPovPose(seat), 0.95, 6);
      }
    }
  }, [activePovSeatId, camera, focusedSectionId, stage]);

  // Drag-to-look & FOV zoom when in Stage 3 ('seated')
  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (useStadiumStore.getState().stage !== 'seated') return;
      seatedDragRef.current = { active: true, x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!seatedDragRef.current.active || useStadiumStore.getState().stage !== 'seated') return;
      const dx = e.clientX - seatedDragRef.current.x;
      const dy = e.clientY - seatedDragRef.current.y;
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
      transientScene.seatedFov = THREE.MathUtils.clamp(
        transientScene.seatedFov + e.deltaY * 0.03,
        38,
        68
      );
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl]);

  // Expose read-only QA & recording debug interface on window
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
          roofOpacity: Number(transientScene.roofOpacityCurrent.toFixed(2)),
          isFlying: flightRef.current !== null,
        };
      },
      setCamera: (pos, target) => {
        flightRef.current = null;
        camera.position.set(...pos);
        if (controlsRef.current) {
          controlsRef.current.target.set(...target);
          controlsRef.current.update();
        }
      },
      snapFlight: () => {
        const flight = flightRef.current;
        const persp = camera as THREE.PerspectiveCamera;
        if (flight) {
          camera.position.set(...flight.toPos);
          if (controlsRef.current) {
            controlsRef.current.target.set(...flight.toTarget);
            controlsRef.current.update();
          } else {
            camera.lookAt(...flight.toTarget);
          }
          persp.fov = flight.toFov;
          persp.updateProjectionMatrix();
          flightRef.current = null;
        }
        const st = useStadiumStore.getState().stage;
        transientScene.roofOpacityCurrent = st === 'landing' || st === 'seated' ? 0.94 : 0.16;
      },
      store: useStadiumStore,
    };
    void scene;
    return () => {
      delete window.__STADIUM_DEBUG__;
    };
  }, [camera, gl, scene]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    const state = useStadiumStore.getState();
    const controls = controlsRef.current;
    const persp = camera as THREE.PerspectiveCamera;

    if (transientScene.resetRequested > 0) {
      transientScene.resetRequested = 0;
      if (state.stage === 'landing') {
        startFlight(LANDING_POSE, 0.85, 16);
      } else {
        state.returnToLanding();
      }
    }

    if (transientScene.zoomCommand !== 0 && state.stage !== 'seated' && controls) {
      const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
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
      const pos = evalFlightArc(flight.fromPos, flight.toPos, t, flight.arcLift);
      const tgt = evalFlightArc(flight.fromTarget, flight.toTarget, t, 0);

      camera.position.set(pos[0], pos[1], pos[2]);
      if (controls) {
        controls.target.set(tgt[0], tgt[1], tgt[2]);
        controls.update();
      } else {
        camera.lookAt(tgt[0], tgt[1], tgt[2]);
      }

      persp.fov = THREE.MathUtils.lerp(flight.fromFov, flight.toFov, t);
      persp.updateProjectionMatrix();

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

        if (Math.abs(persp.fov - transientScene.seatedFov) > 0.05) {
          persp.fov = THREE.MathUtils.lerp(persp.fov, transientScene.seatedFov, 1 - Math.exp(-delta * 10));
          persp.updateProjectionMatrix();
        }
      }
    } else if (controls) {
      const dist = camera.position.distanceTo(controls.target);
      if (state.stage === 'landing' && dist < ZOOM_EXPLORE_THRESHOLD) {
        state.enterExplore();
      } else if (state.stage === 'explore' && dist > ZOOM_LANDING_THRESHOLD) {
        state.returnToLanding();
      }
    }

    transientScene.camPos = [camera.position.x, camera.position.y, camera.position.z];
    if (controls) {
      transientScene.camTarget = [controls.target.x, controls.target.y, controls.target.z];
    }
    transientScene.camAzimuth = Math.atan2(camera.position.z, camera.position.x);
    transientScene.camRadius = Math.hypot(camera.position.x, camera.position.z);
  });

  const minDistance = stage === 'section' ? 45 : 110;
  const maxDistance = stage === 'section' ? 175 : 520;
  const maxPolarAngle = stage === 'section' ? Math.PI * 0.48 : Math.PI * 0.46;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={stage !== 'seated'}
      enableDamping
      dampingFactor={0.07}
      enablePan={stage === 'section'}
      minDistance={minDistance}
      maxDistance={maxDistance}
      minPolarAngle={0.22}
      maxPolarAngle={maxPolarAngle}
      onStart={() => {
        // Let user interrupt any flight cleanly on drag
        if (flightRef.current && useStadiumStore.getState().stage !== 'seated') {
          flightRef.current = null;
        }
      }}
    />
  );
}
