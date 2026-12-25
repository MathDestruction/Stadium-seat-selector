'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { selectionMarkers } from '@/lib/seat-labels';
import { findContiguousBlock } from '@/lib/seat-selection';
import { createRowTexture } from '@/lib/bowl-textures';
import { buildBlockOutline, buildPickSurface, buildRowPlates } from '@/lib/seat-surfaces';
import { getStadiumDataset } from '@/lib/stadium-data';
import { useStadiumStore } from '@/stores/stadium-store';
import type { SectionMeta } from '@/types/stadium';

const palette = ['#287d9a', '#214b67', '#5099ad'].map(c => new THREE.Color(c));
const gold = new THREE.Color('#ffc44c');
const pointerThrough = () => null;

function BlockBorder({ section }: { section: SectionMeta }) {
  const geometry = useMemo(() => buildBlockOutline(section), [section]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} raycast={pointerThrough} renderOrder={4}>
      <meshBasicMaterial transparent depthWrite={false} color="#ffce4e" toneMapped={false} />
    </mesh>
  );
}

function RowPlates({ section }: { section: SectionMeta }) {
  const geometry = useMemo(() => buildRowPlates(section), [section]);
  const texture = useMemo(() => createRowTexture(section.rows), [section.rows]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh geometry={geometry} raycast={pointerThrough}>
      <meshBasicMaterial map={texture} alphaTest={0.5} toneMapped={false} />
    </mesh>
  );
}

function SeatPin({ label, pos, joined }: ReturnType<typeof selectionMarkers>[number]) {
  const sprite = useRef<THREE.Sprite>(null);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(96, label.length * 28 + 48);
    canvas.height = joined ? 128 : 96;
    const ctx = canvas.getContext('2d')!;
    const mid = canvas.width / 2;
    ctx.fillStyle = '#064635';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(6, 6, canvas.width - 12, 84, 42);
    ctx.fill();
    ctx.stroke();
    if (joined) {
      ctx.beginPath();
      ctx.moveTo(mid - 17, 89);
      ctx.lineTo(mid, 118);
      ctx.lineTo(mid + 17, 89);
      ctx.stroke();
      ctx.fill();
    }
    ctx.font = 'bold 48px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mid, 50);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [label, joined]);
  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(({ camera, size }) => {
    if (!joined || !sprite.current) return;
    // The compact marker should maintain 12px type even as the lens changes.
    const unit = 0.5 / (camera.projectionMatrix.elements[5] * size.height);
    sprite.current.scale.set(texture.image.width * unit, texture.image.height * unit, 1);
  });

  return (
    <sprite ref={sprite} position={pos} center={[0.5, joined ? 0 : 0.5]} scale={0.83}
      renderOrder={5} raycast={pointerThrough}>
      <spriteMaterial map={texture} sizeAttenuation={!joined} toneMapped={false} depthTest={false} depthWrite={false} />
    </sprite>
  );
}

export function SelectionLayer({ section }: { section?: SectionMeta }) {
  const dataset = getStadiumDataset();
  const gl = useThree(state => state.gl);
  const hoverId = useStadiumStore(s => s.hoverTarget?.kind === 'section' ? s.hoverTarget.sectionId : null);
  const selected = useStadiumStore(s => s.selectedSeatIds);
  const compact = useThree(state => state.size.width <= 800 || state.size.height < 480);
  const markers = useMemo(() => selectionMarkers(
    selected.map(id => dataset.seatMap.get(id)!), compact
  ), [selected, compact, dataset]);
  const { geometry, faceIds } = useMemo(() => {
    if (section) return buildPickSurface([section], dataset.seatsBySection.get(section.id));
    const blocks = buildPickSurface(dataset.sections);
    const count = blocks.geometry.attributes.position.count;
    blocks.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    return blocks;
  }, [section, dataset]);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => () => {
    geometry.dispose();
    gl.domElement.style.cursor = '';
  }, [geometry, gl]);

  useLayoutEffect(() => {
    if (section) return;
    const colors = geometry.attributes.color;
    const index = geometry.index!;
    for (let i = 0; i < faceIds.length; i++) {
      const block = dataset.sectionMap.get(faceIds[i])!;
      const tint = block.id === hoverId ? gold : palette[block.tier];
      for (let j = 0; j < 3; j++) {
        colors.setXYZ(index.getX(3 * i + j), tint.r, tint.g, tint.b);
      }
    }
    colors.needsUpdate = true;
  }, [dataset, faceIds, geometry, hoverId, section]);

  function clearHover() {
    gl.domElement.style.cursor = '';
    const state = useStadiumStore.getState();
    if (state.hoverTarget) state.setHoverTarget(null);
  }

  function hover(e: ThreeEvent<PointerEvent>) {
    if (e.buttons || e.pointerType === 'touch' || e.faceIndex == null) return clearHover();
    e.stopPropagation();
    const id = faceIds[e.faceIndex];
    const state = useStadiumStore.getState();
    const screen = { screenX: e.clientX, screenY: e.clientY };
    if (!section) {
      gl.domElement.style.cursor = 'pointer';
      state.setHoverTarget({ kind: 'section', sectionId: id, ...screen });
      return;
    }
    const seat = dataset.seatMap.get(id)!;
    gl.domElement.style.cursor = seat.available ? 'pointer' : 'not-allowed';
    const group = seat.available && state.keepTogether && state.partySize > 1 &&
      (selected.length === 0 || selected.length === state.partySize) && !selected.includes(id);
    const preview = group
      ? findContiguousBlock(dataset.seatsBySection.get(section.id)!, id, state.partySize)
      : null;
    state.setHoverTarget({
      kind: 'seat', sectionId: section.id, seatId: id,
      previewSeatIds: seat.available ? preview ?? [id] : [], ...screen,
    });
  }

  function pick(e: ThreeEvent<MouseEvent>) {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || e.faceIndex == null || Math.hypot(start.x - e.clientX, start.y - e.clientY) > 6) return;
    e.stopPropagation();
    const id = faceIds[e.faceIndex];
    const state = useStadiumStore.getState();
    clearHover();
    if (section) state.clickSeat(id);
    else state.focusSection(id);
  }

  return (
    <>
      <mesh
        geometry={geometry}
        renderOrder={3}
        onPointerMove={hover}
        onPointerOut={clearHover}
        onPointerDown={e => { pointerStart.current = { x: e.clientX, y: e.clientY }; }}
        onClick={pick}
      >
        <meshBasicMaterial
          key={section ? 'cells' : 'blocks'}
          transparent side={THREE.DoubleSide} forceSinglePass depthWrite={false}
          vertexColors={!section} toneMapped={false} opacity={section ? 0 : 0.54}
          colorWrite={!section}
        />
      </mesh>
      {!section && hoverId && <BlockBorder section={dataset.sectionMap.get(hoverId)!} />}
      {section && <RowPlates section={section} />}
      {/* Size attenuation changes the sprite shader as well as the scale. */}
      {section && markers.map(marker => (
        <SeatPin key={`${marker.id}-${marker.joined}`} {...marker} />
      ))}
    </>
  );
}
