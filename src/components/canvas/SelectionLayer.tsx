'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { findContiguousBlock } from '@/lib/seat-selection';
import { buildBlockOutline, buildPickSurface } from '@/lib/seat-surfaces';
import { getStadiumDataset } from '@/lib/stadium-data';
import { useStadiumStore } from '@/stores/stadium-store';
import type { SeatMeta, SectionMeta } from '@/types/stadium';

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

function SeatPin({ seat }: { seat: SeatMeta }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.beginPath();
    ctx.arc(48, 48, 42, 0, Math.PI * 2);
    ctx.fillStyle = '#064635';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.font = 'bold 48px sans-serif';
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(seat.seatNumber), 48, 50);
    const label = new THREE.CanvasTexture(canvas);
    label.colorSpace = THREE.SRGBColorSpace;
    return label;
  }, [seat.seatNumber]);
  useEffect(() => () => texture.dispose(), [texture]);

  const [x, y, z] = seat.pos;
  return (
    <sprite position={[x, y + 0.65, z]} scale={0.83} renderOrder={5} raycast={pointerThrough}>
      <spriteMaterial map={texture} toneMapped={false} depthTest={false} depthWrite={false} />
    </sprite>
  );
}

export function SelectionLayer({ section }: { section?: SectionMeta }) {
  const dataset = getStadiumDataset();
  const gl = useThree(state => state.gl);
  const hoverId = useStadiumStore(s => s.hoverTarget?.kind === 'section' ? s.hoverTarget.sectionId : null);
  const selected = useStadiumStore(s => s.selectedSeatIds);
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
      {section && selected.map(id => <SeatPin key={id} seat={dataset.seatMap.get(id)!} />)}
    </>
  );
}
