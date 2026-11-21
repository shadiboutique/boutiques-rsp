import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type CoutureFabricPalette = 'crimson' | 'emerald' | 'ivory' | 'obsidian';
export type CoutureCameraPreset = 'silhouette' | 'detail' | 'dramatic';
export type CoutureSilhouetteType = 'lehenga' | 'maxi' | 'sharara' | 'sherwani' | 'suit';

export interface CoutureAtelierCanvasProps {
  variant?: 'auth' | 'banner' | 'showroom' | 'showcase';
  fabricPalette?: CoutureFabricPalette;
  dressColor?: string;
  dressCategory?: string;
  silhouetteOverride?: CoutureSilhouetteType | null;
  dressTitle?: string;
  dressSubtitle?: string;
  dressImageUrl?: string;
  autoRotate?: boolean;
  floatingEnabled?: boolean;
  showFloatingTrio?: boolean;
  cameraPreset?: CoutureCameraPreset;
  presetSeq?: number;
  interactive?: boolean;
  className?: string;
}

const PALETTE_COLORS: Record<
  CoutureFabricPalette,
  { fabric: number; sheen: number; accent: number; trim: number }
> = {
  crimson: {
    fabric: 0x741225,
    sheen: 0xdfca95,
    accent: 0xb91c1c,
    trim: 0xd4af37,
  },
  emerald: {
    fabric: 0x0d4a3a,
    sheen: 0xf1d78a,
    accent: 0x10b981,
    trim: 0xdfca95,
  },
  ivory: {
    fabric: 0xd8cbb4,
    sheen: 0xfff3d6,
    accent: 0xc5a85c,
    trim: 0xc5a85c,
  },
  obsidian: {
    fabric: 0x181922,
    sheen: 0xe6c87a,
    accent: 0xd4af37,
    trim: 0xf1d78a,
  },
};

export function resolveDressColors(
  dressColor: string | undefined,
  fallbackPalette: CoutureFabricPalette
): { fabric: number; sheen: number } {
  const c = (dressColor || '').toLowerCase();
  if (!c) {
    const p = PALETTE_COLORS[fallbackPalette];
    return { fabric: p.fabric, sheen: p.sheen };
  }
  if (/maroon|mehroon|wine|burgundy/.test(c)) return { fabric: 0x4e0c1a, sheen: 0xdfca95 };
  if (/crimson|red|scarlet|coral|rust/.test(c)) return { fabric: 0x741225, sheen: 0xf1d78a };
  if (/mint|pistachio|sage/.test(c)) return { fabric: 0x457d6a, sheen: 0xf7e7b4 };
  if (/emerald|green|mehndi|olive|bottle/.test(c)) return { fabric: 0x0d4a3a, sheen: 0xf1d78a };
  if (/ivory|white|cream|champagne|beige|skin|pearl/.test(c)) return { fabric: 0xd9ccb6, sheen: 0xfff4db };
  if (/gold|golden|mustard|yellow|haldi|amber/.test(c)) return { fabric: 0x997020, sheen: 0xfff0bc };
  if (/rose|pink|blush|peach|magenta|fuchsia/.test(c)) return { fabric: 0x963854, sheen: 0xffd7df };
  if (/navy|royal|blue|teal|firozi|cobalt|ice/.test(c)) return { fabric: 0x153057, sheen: 0xdfca95 };
  if (/purple|plum|lilac|violet|lavender/.test(c)) return { fabric: 0x431d52, sheen: 0xe8c9ff };
  if (/silver|grey|gray|ash/.test(c)) return { fabric: 0x676d7c, sheen: 0xf2f0eb };
  if (/black|obsidian|charcoal|zardozi/.test(c)) return { fabric: 0x181922, sheen: 0xe6c87a };
  const p = PALETTE_COLORS[fallbackPalette];
  return { fabric: p.fabric, sheen: p.sheen };
}

export function resolveSilhouetteType(category: string | undefined): CoutureSilhouetteType {
  const cat = (category || '').toUpperCase();
  if (/SHERWANI|GROOM|PRINCE|WAISTCOAT/.test(cat)) return 'sherwani';
  if (/SHARARA|GHARARA/.test(cat)) return 'sharara';
  if (/MAXI|ANARKALI|GOWN|WALIMA/.test(cat)) return 'maxi';
  if (/LEHENGA|BRIDAL|BARAT/.test(cat)) return 'lehenga';
  if (/PARTY|FORMAL|SUIT|KAMEEZ|DRESS/.test(cat)) return 'suit';
  return 'lehenga';
}

// Module-scope reusable scratch objects (zero GC allocations inside render loop)
const _moteDummy = new THREE.Object3D();
const _targetFabricColor = new THREE.Color();
const _targetSheenColor = new THREE.Color();
const _targetCamPos = new THREE.Vector3();
const _targetCamLook = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createZardoziBrocadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }

    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 8; col++) {
        const cx = col * 64 + (row % 2 === 0 ? 32 : 0);
        const cy = 48 + row * 56;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = 'rgba(223, 202, 149, 0.44)';
        for (let p = 0; p < 4; p++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.ellipse(0, 5, 2.2, 4.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255, 240, 195, 0.78)';
        ctx.beginPath();
        ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    const grad = ctx.createLinearGradient(0, 385, 0, 512);
    grad.addColorStop(0, 'rgba(212, 175, 55, 0.05)');
    grad.addColorStop(0.25, 'rgba(212, 175, 55, 0.58)');
    grad.addColorStop(0.7, 'rgba(241, 215, 138, 0.90)');
    grad.addColorStop(1, 'rgba(197, 168, 92, 0.96)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 385, 512, 127);

    ctx.strokeStyle = 'rgba(255, 247, 220, 0.92)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 16; i++) {
      const ax = i * 32 + 16;
      ctx.beginPath();
      ctx.moveTo(ax - 16, 505);
      ctx.quadraticCurveTo(ax, 418, ax + 16, 505);
      ctx.stroke();

      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(ax, 456, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(3, 1);
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
    grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.38)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawWrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
) {
  const words = text.trim().split(/\s+/);
  let line = '';
  let lineCount = 0;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y + lineCount * lineHeight);
      line = words[i];
      lineCount += 1;
      if (lineCount >= maxLines - 1) {
        const rest = [line, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        ctx.fillText(trimmed.length < rest.length ? `${trimmed}...` : trimmed, x, y + lineCount * lineHeight);
        return;
      }
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y + lineCount * lineHeight);
  }
}

function renderLookbookPlaqueCanvas(
  canvas: HTMLCanvasElement,
  params: {
    category?: string;
    title?: string;
    subtitle?: string;
    fabricHex: number;
    loadedImage?: HTMLImageElement | null;
  }
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#14151c');
  bg.addColorStop(1, '#090a0e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.fillStyle = '#dfca95';
  ctx.font = '700 20px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  const catText = (params.category || 'BRIDAL COUTURE').toUpperCase().slice(0, 26);
  ctx.fillText(catText, w / 2, 56);

  const imgX = 36;
  const imgY = 74;
  const imgW = w - 72;
  const imgH = 445;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(imgX, imgY, imgW, imgH, 16);
  ctx.clip();

  if (params.loadedImage && params.loadedImage.naturalWidth > 0) {
    const iw = params.loadedImage.naturalWidth;
    const ih = params.loadedImage.naturalHeight;
    const scale = Math.max(imgW / iw, imgH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(params.loadedImage, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh);
  } else {
    const hexStr = `#${params.fabricHex.toString(16).padStart(6, '0')}`;
    const fg = ctx.createRadialGradient(w / 2, imgY + imgH * 0.4, 24, w / 2, imgY + imgH * 0.5, 290);
    fg.addColorStop(0, '#c5a85c33');
    fg.addColorStop(0.5, hexStr);
    fg.addColorStop(1, '#0c0d12');
    ctx.fillStyle = fg;
    ctx.fillRect(imgX, imgY, imgW, imgH);

    ctx.strokeStyle = 'rgba(241, 215, 138, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(imgX + 26, imgY + 26, imgW - 52, imgH - 52, [140, 140, 12, 12]);
    ctx.stroke();

    ctx.fillStyle = 'rgba(241, 215, 138, 0.9)';
    ctx.font = '700 42px "Cinzel", Georgia, serif';
    ctx.fillText('3D', w / 2, imgY + imgH / 2 - 12);
    ctx.fillStyle = 'rgba(223, 202, 149, 0.85)';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('COUTURE SHOWCASE', w / 2, imgY + imgH / 2 + 24);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(imgX, imgY, imgW, imgH, 16);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  drawWrapLines(ctx, params.title || 'Signature Couture Piece', w / 2, 560, w - 72, 28, 2);

  ctx.fillStyle = '#dfca95';
  ctx.font = '600 19px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((params.subtitle || 'Available for Rental & Purchase').slice(0, 40), w / 2, 636);
}

function getCameraTargetForPreset(
  variant: CoutureAtelierCanvasProps['variant'],
  preset: CoutureCameraPreset,
  hasPlaque: boolean
): { pos: [number, number, number]; look: [number, number, number] } {
  if (variant === 'banner') {
    return { pos: [-1.1, 2.35, 6.05], look: [-0.85, 2.02, 0] };
  }
  if (variant === 'auth') {
    return { pos: [0.3, 2.28, 6.8], look: [0, 1.98, 0] };
  }
  if (variant === 'showroom') {
    return { pos: [-1.35, 2.42, 6.4], look: [-0.85, 2.0, 0] };
  }
  if (preset === 'detail') {
    return { pos: [1.38, 2.95, 3.72], look: [hasPlaque ? 0.25 : 0, 2.55, 0.05] };
  }
  if (preset === 'dramatic') {
    return { pos: [-2.95, 1.58, 6.65], look: [hasPlaque ? 0.22 : 0, 2.06, 0] };
  }
  return { pos: [0.5, 2.25, 6.9], look: [hasPlaque ? 0.28 : 0, 2.04, 0] };
}

export const CoutureAtelierCanvas: React.FC<CoutureAtelierCanvasProps> = ({
  variant = 'showcase',
  fabricPalette = 'crimson',
  dressColor,
  dressCategory,
  silhouetteOverride = null,
  dressTitle,
  dressSubtitle,
  dressImageUrl,
  autoRotate = true,
  floatingEnabled = true,
  showFloatingTrio = false,
  cameraPreset = 'silhouette',
  presetSeq = 0,
  interactive = false,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const hasPlaque = Boolean(dressTitle || dressImageUrl);

  const paletteRef = useRef<CoutureFabricPalette>(fabricPalette);
  const dressColorRef = useRef<string | undefined>(dressColor);
  const silhouetteRef = useRef<CoutureSilhouetteType>(
    silhouetteOverride || resolveSilhouetteType(dressCategory)
  );
  const autoRotateRef = useRef<boolean>(autoRotate);
  const floatingEnabledRef = useRef<boolean>(floatingEnabled);
  const showFloatingTrioRef = useRef<boolean>(showFloatingTrio);
  const plaqueUpdateFnRef = useRef<(() => void) | null>(null);
  const plaqueDataRef = useRef<{
    category?: string;
    title?: string;
    subtitle?: string;
    imageUrl?: string;
    fabricHex: number;
  }>({
    category: dressCategory,
    title: dressTitle,
    subtitle: dressSubtitle,
    imageUrl: dressImageUrl,
    fabricHex: resolveDressColors(dressColor, fabricPalette).fabric,
  });

  const presetTransitionRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    look: [number, number, number];
  }>({
    active: false,
    pos: [0.5, 2.25, 6.9],
    look: [hasPlaque ? 0.28 : 0, 2.04, 0],
  });

  useEffect(() => {
    paletteRef.current = fabricPalette;
    dressColorRef.current = dressColor;
    silhouetteRef.current = silhouetteOverride || resolveSilhouetteType(dressCategory);
    plaqueDataRef.current = {
      category: dressCategory,
      title: dressTitle,
      subtitle: dressSubtitle,
      imageUrl: dressImageUrl,
      fabricHex: resolveDressColors(dressColor, fabricPalette).fabric,
    };
    plaqueUpdateFnRef.current?.();
  }, [
    fabricPalette,
    dressColor,
    dressCategory,
    silhouetteOverride,
    dressTitle,
    dressSubtitle,
    dressImageUrl,
  ]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    floatingEnabledRef.current = floatingEnabled;
  }, [floatingEnabled]);

  useEffect(() => {
    showFloatingTrioRef.current = showFloatingTrio;
  }, [showFloatingTrio]);

  useEffect(() => {
    if (presetSeq > 0) {
      const target = getCameraTargetForPreset(variant, cameraPreset, hasPlaque);
      presetTransitionRef.current = {
        active: true,
        pos: target.pos,
        look: target.look,
      };
    }
  }, [cameraPreset, presetSeq, variant, hasPlaque]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const initialWidth = Math.max(container.clientWidth || 400, 100);
    const initialHeight = Math.max(container.clientHeight || 300, 100);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initialWidth, initialHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvasEl = renderer.domElement;
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.display = 'block';
    canvasEl.style.outline = 'none';
    if (!interactive) {
      canvasEl.style.pointerEvents = 'none';
    }
    container.appendChild(canvasEl);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    canvasEl.addEventListener('webglcontextlost', onContextLost);
    canvasEl.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x09090d, 0.036);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, initialWidth / initialHeight, 0.1, 60);
    const initialCam = getCameraTargetForPreset(variant, cameraPreset, hasPlaque);
    camera.position.set(...initialCam.pos);
    camera.lookAt(...initialCam.look);

    // Three-Point Studio Lighting Rig
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.45);
    keyLight.position.set(4.5, 7.8, 5.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      const d = 4.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xa3b4dd, 0x24190d, 0.9);
    scene.add(hemiLight);

    const rimLight = new THREE.PointLight(0xe5c36c, 2.6, 16, 1.5);
    rimLight.position.set(-3.4, 4.0, -3.2);
    scene.add(rimLight);

    const fillAccentLight = new THREE.PointLight(0xd4af37, 1.4, 13, 1.5);
    fillAccentLight.position.set(2.8, 1.4, 2.6);
    scene.add(fillAccentLight);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const brocadeTexture = createZardoziBrocadeTexture(maxAniso);
    const shadowTexture = createContactShadowTexture();
    textures.push(brocadeTexture, shadowTexture);

    const initialCols = resolveDressColors(dressColorRef.current, paletteRef.current);

    const obsidianStoneMat = new THREE.MeshStandardMaterial({
      color: 0x111218,
      roughness: 0.72,
      metalness: 0.22,
    });
    const innerFormMat = new THREE.MeshStandardMaterial({
      color: 0x1a171c,
      roughness: 0.85,
      metalness: 0.08,
    });
    const brushedGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4af37,
      metalness: 0.94,
      roughness: 0.18,
      anisotropy: 0.82,
      clearcoat: 0.25,
    });
    const champagneTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1d78a,
      metalness: 0.9,
      roughness: 0.22,
      emissive: 0x45320c,
      emissiveIntensity: 0.3,
    });

    // Skirt / flowing drape PBR material with gentle GLSL silk breeze vertex displacement
    const silkWaveUniforms = {
      uTime: { value: 0 },
      uWaveAmp: { value: 1.0 },
    };

    const skirtFabricMat = new THREE.MeshPhysicalMaterial({
      color: initialCols.fabric,
      map: brocadeTexture,
      roughness: 0.58,
      metalness: 0.08,
      sheen: 1.0,
      sheenRoughness: 0.38,
      sheenColor: new THREE.Color(initialCols.sheen),
      clearcoat: 0.12,
    });
    skirtFabricMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = silkWaveUniforms.uTime;
      shader.uniforms.uWaveAmp = silkWaveUniforms.uWaveAmp;
      shader.vertexShader =
        `uniform float uTime;\nuniform float uWaveAmp;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float skirtMask = smoothstep(1.95, 0.05, transformed.y);
         float waveAngle = atan(transformed.z, transformed.x);
         float ripple = sin(waveAngle * 4.0 + uTime * 2.2) * 0.026 + cos(waveAngle * 2.0 - uTime * 1.55) * 0.018;
         transformed.x += ripple * skirtMask * uWaveAmp;
         transformed.z += cos(waveAngle * 3.0 + uTime * 1.9) * 0.024 * skirtMask * uWaveAmp;
         transformed.y += sin(waveAngle * 5.0 + uTime * 2.4) * 0.015 * skirtMask * uWaveAmp;`
      );
    };

    const bodiceFabricMat = new THREE.MeshPhysicalMaterial({
      color: initialCols.fabric,
      map: brocadeTexture,
      roughness: 0.56,
      metalness: 0.1,
      sheen: 1.0,
      sheenRoughness: 0.38,
      sheenColor: new THREE.Color(initialCols.sheen),
      clearcoat: 0.12,
    });

    const organzaVeilMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4e3b5,
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.34,
      clearcoat: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const crystalGemMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff3d4,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      emissive: 0x5c4414,
      emissiveIntensity: 0.45,
    });
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.46,
    });
    const levitationRingMat = new THREE.MeshBasicMaterial({
      color: 0xf1d78a,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });

    // Companion floating silhouettes materials (emerald & obsidian/crimson jewel tones)
    const companionLeftMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d4a3a,
      map: brocadeTexture,
      roughness: 0.58,
      metalness: 0.08,
      sheen: 1.0,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0xf1d78a),
    });
    const companionRightMat = new THREE.MeshPhysicalMaterial({
      color: 0x963854,
      map: brocadeTexture,
      roughness: 0.58,
      metalness: 0.08,
      sheen: 1.0,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0xffd7df),
    });

    // Dynamic Lookbook Plaque CanvasTexture
    const plaqueCanvas = document.createElement('canvas');
    plaqueCanvas.width = 512;
    plaqueCanvas.height = 700;
    const plaqueTexture = new THREE.CanvasTexture(plaqueCanvas);
    plaqueTexture.colorSpace = THREE.SRGBColorSpace;
    plaqueTexture.anisotropy = Math.max(1, maxAniso);
    textures.push(plaqueTexture);

    const plaqueFaceMat = new THREE.MeshBasicMaterial({
      map: plaqueTexture,
    });

    materials.push(
      obsidianStoneMat,
      innerFormMat,
      brushedGoldMat,
      champagneTrimMat,
      skirtFabricMat,
      bodiceFabricMat,
      organzaVeilMat,
      crystalGemMat,
      contactShadowMat,
      levitationRingMat,
      companionLeftMat,
      companionRightMat,
      plaqueFaceMat
    );

    const sculptureGroup = new THREE.Group();
    if (variant === 'banner') {
      sculptureGroup.position.set(1.05, 0, 0);
      sculptureGroup.scale.setScalar(0.92);
    } else if (variant === 'showroom') {
      sculptureGroup.position.set(1.15, -0.05, 0);
      sculptureGroup.scale.setScalar(0.92);
    } else if (variant === 'auth') {
      sculptureGroup.position.set(0, -0.1, 0);
      sculptureGroup.scale.setScalar(0.96);
    } else if (hasPlaque) {
      sculptureGroup.position.set(-0.42, 0, 0);
    }
    scene.add(sculptureGroup);

    // 1. Contact Shadow Plane (breathes with levitation height)
    const shadowPlaneGeo = new THREE.PlaneGeometry(3.4, 3.4);
    geometries.push(shadowPlaneGeo);
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, contactShadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.255;
    sculptureGroup.add(shadowPlane);

    // 2. Stepped Obsidian Plinth
    const plinthPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(1.22, 0.0),
      new THREE.Vector2(1.22, 0.11),
      new THREE.Vector2(1.08, 0.18),
      new THREE.Vector2(1.06, 0.25),
      new THREE.Vector2(0.0, 0.25),
    ];
    const plinthGeo = new THREE.LatheGeometry(plinthPts, 56);
    geometries.push(plinthGeo);
    const plinthMesh = new THREE.Mesh(plinthGeo, obsidianStoneMat);
    plinthMesh.receiveShadow = !isSoftwareGl;
    sculptureGroup.add(plinthMesh);

    // 3. Brushed Brass Plinth Collar Ring + Hovering Levitation Aura Ring
    const plinthGoldRingGeo = new THREE.TorusGeometry(1.13, 0.022, 16, 72);
    const levitationRingGeo = new THREE.TorusGeometry(0.98, 0.011, 12, 72);
    geometries.push(plinthGoldRingGeo, levitationRingGeo);

    const plinthGoldRing = new THREE.Mesh(plinthGoldRingGeo, brushedGoldMat);
    plinthGoldRing.rotation.x = Math.PI / 2;
    plinthGoldRing.position.y = 0.145;
    sculptureGroup.add(plinthGoldRing);

    const levitationRing = new THREE.Mesh(levitationRingGeo, levitationRingMat);
    levitationRing.rotation.x = Math.PI / 2;
    levitationRing.position.y = 0.39;
    sculptureGroup.add(levitationRing);

    // 4. Floating Garment Assembly (Levitating cleanly above the plinth!)
    const garmentGroup = new THREE.Group();
    const BASE_FLOAT_Y = 0.62;
    garmentGroup.position.y = BASE_FLOAT_Y;
    sculptureGroup.add(garmentGroup);

    // Shared helper to flute radial pleats into LatheGeometry
    const addPleats = (
      geo: THREE.LatheGeometry,
      minY: number,
      maxY: number,
      minR: number,
      maxAmp: number,
      freq: number
    ) => {
      const posAttr = geo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const z = posAttr.getZ(i);
        const r = Math.hypot(x, z);
        if (r > minR && y >= minY && y <= maxY) {
          const angle = Math.atan2(z, x);
          const t = THREE.MathUtils.clamp((y - minY) / Math.max(0.01, maxY - minY), 0, 1);
          const amp = THREE.MathUtils.lerp(maxAmp, maxAmp * 0.16, t);
          const scale = 1 + (Math.sin(angle * freq) * amp) / r;
          posAttr.setX(i, x * scale);
          posAttr.setZ(i, z * scale);
        }
      }
      geo.computeVertexNormals();
      geo.computeTangents();
    };

    // Shared Sculpted Cropped Bridal Choli Blouse (for Lehenga — clearly distinct two-piece!)
    const choliProfile = [
      new THREE.Vector2(0.0, 2.12),
      new THREE.Vector2(0.24, 2.12),
      new THREE.Vector2(0.25, 2.2),
      new THREE.Vector2(0.33, 2.44),
      new THREE.Vector2(0.32, 2.7),
      new THREE.Vector2(0.16, 2.84),
      new THREE.Vector2(0.11, 2.88),
      new THREE.Vector2(0.0, 2.88),
    ];
    const choliGeo = new THREE.LatheGeometry(choliProfile, 48);
    geometries.push(choliGeo);

    // Slim sculpted waist liner beneath Choli & Lehenga waistband gap
    const waistLinerPts = [
      new THREE.Vector2(0.0, 1.88),
      new THREE.Vector2(0.215, 1.88),
      new THREE.Vector2(0.21, 2.13),
      new THREE.Vector2(0.0, 2.13),
    ];
    const waistLinerGeo = new THREE.LatheGeometry(waistLinerPts, 36);
    geometries.push(waistLinerGeo);

    // Cap shoulder/sleeve petals for Choli
    const capSleeveGeo = new THREE.SphereGeometry(0.125, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.58);
    geometries.push(capSleeveGeo);

    const kamarbandGeo = new THREE.TorusGeometry(0.24, 0.024, 16, 56);
    const choliHemBandGeo = new THREE.TorusGeometry(0.245, 0.016, 12, 48);
    const necklineTrimGeo = new THREE.TorusGeometry(0.145, 0.015, 12, 42);
    geometries.push(kamarbandGeo, choliHemBandGeo, necklineTrimGeo);

    // --- SILHOUETTE 1: BRIDAL LEHENGA & CHOLI ---
    const lehengaGroup = new THREE.Group();
    const lehengaSkirtPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(1.04, 0.02),
      new THREE.Vector2(0.99, 0.18),
      new THREE.Vector2(0.81, 0.58),
      new THREE.Vector2(0.59, 1.08),
      new THREE.Vector2(0.39, 1.54),
      new THREE.Vector2(0.245, 1.9),
      new THREE.Vector2(0.0, 1.9),
    ];
    const lehengaGeo = new THREE.LatheGeometry(lehengaSkirtPts, 76);
    addPleats(lehengaGeo, 0.02, 1.86, 0.24, 0.055, 20);
    geometries.push(lehengaGeo);
    const lehengaSkirt = new THREE.Mesh(lehengaGeo, skirtFabricMat);
    lehengaSkirt.castShadow = !isSoftwareGl;
    lehengaSkirt.receiveShadow = !isSoftwareGl;
    lehengaGroup.add(lehengaSkirt);

    // Triple Zardozi / Gota Kinari hem tiers
    const lehengaHemGeo = new THREE.TorusGeometry(1.03, 0.025, 16, 76);
    const lehengaMidBorderGeo = new THREE.TorusGeometry(0.95, 0.014, 14, 72);
    geometries.push(lehengaHemGeo, lehengaMidBorderGeo);
    const lehengaHem = new THREE.Mesh(lehengaHemGeo, champagneTrimMat);
    lehengaHem.rotation.x = Math.PI / 2;
    lehengaHem.position.y = 0.04;
    const lehengaMidBorder = new THREE.Mesh(lehengaMidBorderGeo, brushedGoldMat);
    lehengaMidBorder.rotation.x = Math.PI / 2;
    lehengaMidBorder.position.y = 0.22;
    lehengaGroup.add(lehengaHem, lehengaMidBorder);

    // Slim waist form + Lehenga Kamarband belt + Choli blouse + cap sleeves + Latkan tassels
    const lehengaWaistForm = new THREE.Mesh(waistLinerGeo, innerFormMat);
    const lehengaBelt = new THREE.Mesh(kamarbandGeo, brushedGoldMat);
    lehengaBelt.rotation.x = Math.PI / 2;
    lehengaBelt.position.y = 1.9;

    const lehengaCholi = new THREE.Mesh(choliGeo, bodiceFabricMat);
    lehengaCholi.castShadow = !isSoftwareGl;

    const choliHemTrim = new THREE.Mesh(choliHemBandGeo, champagneTrimMat);
    choliHemTrim.rotation.x = Math.PI / 2;
    choliHemTrim.position.y = 2.13;

    const choliNeckTrim = new THREE.Mesh(necklineTrimGeo, brushedGoldMat);
    choliNeckTrim.rotation.x = Math.PI / 2;
    choliNeckTrim.position.y = 2.86;

    const leftCap = new THREE.Mesh(capSleeveGeo, bodiceFabricMat);
    leftCap.position.set(-0.31, 2.66, 0);
    leftCap.rotation.z = 0.65;
    const rightCap = new THREE.Mesh(capSleeveGeo, bodiceFabricMat);
    rightCap.position.set(0.31, 2.66, 0);
    rightCap.rotation.z = -0.65;

    // Hanging bridal latkan tassel drop at side waist
    const latkanCordGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8);
    const latkanOrbGeo = new THREE.OctahedronGeometry(0.038, 0);
    geometries.push(latkanCordGeo, latkanOrbGeo);
    const latkanCord = new THREE.Mesh(latkanCordGeo, brushedGoldMat);
    latkanCord.position.set(0.28, 1.72, 0.14);
    latkanCord.rotation.z = 0.16;
    const latkanOrb = new THREE.Mesh(latkanOrbGeo, crystalGemMat);
    latkanOrb.position.set(0.31, 1.54, 0.14);

    lehengaGroup.add(
      lehengaWaistForm,
      lehengaBelt,
      lehengaCholi,
      choliHemTrim,
      choliNeckTrim,
      leftCap,
      rightCap,
      latkanCord,
      latkanOrb
    );
    garmentGroup.add(lehengaGroup);

    // --- SILHOUETTE 2: SIGNATURE MAXI / ANARKALI GOWN ---
    const maxiGroup = new THREE.Group();
    const maxiPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.84, 0.02),
      new THREE.Vector2(0.73, 0.45),
      new THREE.Vector2(0.52, 1.05),
      new THREE.Vector2(0.35, 1.65),
      new THREE.Vector2(0.24, 2.15),
      new THREE.Vector2(0.32, 2.48),
      new THREE.Vector2(0.31, 2.72),
      new THREE.Vector2(0.15, 2.86),
      new THREE.Vector2(0.11, 2.9),
      new THREE.Vector2(0.0, 2.9),
    ];
    const maxiGeo = new THREE.LatheGeometry(maxiPts, 72);
    addPleats(maxiGeo, 0.02, 2.08, 0.24, 0.04, 22);
    geometries.push(maxiGeo);
    const maxiMesh = new THREE.Mesh(maxiGeo, skirtFabricMat);
    maxiMesh.castShadow = !isSoftwareGl;
    maxiGroup.add(maxiMesh);

    const maxiHemGeo = new THREE.TorusGeometry(0.84, 0.022, 16, 72);
    geometries.push(maxiHemGeo);
    const maxiHem = new THREE.Mesh(maxiHemGeo, champagneTrimMat);
    maxiHem.rotation.x = Math.PI / 2;
    maxiHem.position.y = 0.035;
    maxiGroup.add(maxiHem);

    const empireBeltGeo = new THREE.TorusGeometry(0.25, 0.02, 14, 56);
    geometries.push(empireBeltGeo);
    const empireBelt = new THREE.Mesh(empireBeltGeo, brushedGoldMat);
    empireBelt.rotation.x = Math.PI / 2;
    empireBelt.position.y = 2.22;
    const maxiNeckTrim = new THREE.Mesh(necklineTrimGeo, brushedGoldMat);
    maxiNeckTrim.rotation.x = Math.PI / 2;
    maxiNeckTrim.position.y = 2.88;
    maxiGroup.add(empireBelt, maxiNeckTrim);
    garmentGroup.add(maxiGroup);

    // --- SILHOUETTE 3: SHARARA / GHARARA ENSEMBLE ---
    const shararaGroup = new THREE.Group();
    const legPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.37, 0.02),
      new THREE.Vector2(0.31, 0.42),
      new THREE.Vector2(0.175, 0.85),
      new THREE.Vector2(0.145, 1.38),
      new THREE.Vector2(0.0, 1.38),
    ];
    const legGeo = new THREE.LatheGeometry(legPts, 48);
    addPleats(legGeo, 0.02, 0.9, 0.14, 0.034, 16);
    geometries.push(legGeo);

    const leftLeg = new THREE.Mesh(legGeo, skirtFabricMat);
    leftLeg.position.x = -0.22;
    leftLeg.castShadow = !isSoftwareGl;
    const rightLeg = new THREE.Mesh(legGeo, skirtFabricMat);
    rightLeg.position.x = 0.22;
    rightLeg.castShadow = !isSoftwareGl;
    shararaGroup.add(leftLeg, rightLeg);

    const legRingGeo = new THREE.TorusGeometry(0.18, 0.017, 12, 42);
    geometries.push(legRingGeo);
    const lRing = new THREE.Mesh(legRingGeo, champagneTrimMat);
    lRing.rotation.x = Math.PI / 2;
    lRing.position.set(-0.22, 0.86, 0);
    const rRing = new THREE.Mesh(legRingGeo, champagneTrimMat);
    rRing.rotation.x = Math.PI / 2;
    rRing.position.set(0.22, 0.86, 0);
    shararaGroup.add(lRing, rRing);

    const peplumKurtiPts = [
      new THREE.Vector2(0.0, 1.16),
      new THREE.Vector2(0.49, 1.16),
      new THREE.Vector2(0.34, 1.65),
      new THREE.Vector2(0.23, 2.04),
      new THREE.Vector2(0.32, 2.45),
      new THREE.Vector2(0.31, 2.7),
      new THREE.Vector2(0.15, 2.86),
      new THREE.Vector2(0.11, 2.9),
      new THREE.Vector2(0.0, 2.9),
    ];
    const peplumGeo = new THREE.LatheGeometry(peplumKurtiPts, 52);
    geometries.push(peplumGeo);
    const peplumMesh = new THREE.Mesh(peplumGeo, bodiceFabricMat);
    peplumMesh.castShadow = !isSoftwareGl;
    shararaGroup.add(peplumMesh);

    const peplumBorderGeo = new THREE.TorusGeometry(0.49, 0.019, 14, 56);
    geometries.push(peplumBorderGeo);
    const peplumBorder = new THREE.Mesh(peplumBorderGeo, champagneTrimMat);
    peplumBorder.rotation.x = Math.PI / 2;
    peplumBorder.position.y = 1.17;
    const shararaNeckTrim = new THREE.Mesh(necklineTrimGeo, brushedGoldMat);
    shararaNeckTrim.rotation.x = Math.PI / 2;
    shararaNeckTrim.position.y = 2.88;
    shararaGroup.add(peplumBorder, shararaNeckTrim);
    garmentGroup.add(shararaGroup);

    // --- SILHOUETTE 4: GROOM SHERWANI ---
    const sherwaniGroup = new THREE.Group();
    const sherwaniCoatPts = [
      new THREE.Vector2(0.0, 0.65),
      new THREE.Vector2(0.37, 0.65),
      new THREE.Vector2(0.34, 1.35),
      new THREE.Vector2(0.28, 1.98),
      new THREE.Vector2(0.36, 2.48),
      new THREE.Vector2(0.35, 2.74),
      new THREE.Vector2(0.14, 2.88),
      new THREE.Vector2(0.12, 3.02),
      new THREE.Vector2(0.0, 3.02),
    ];
    const sherwaniCoatGeo = new THREE.LatheGeometry(sherwaniCoatPts, 48);
    geometries.push(sherwaniCoatGeo);
    const sherwaniCoat = new THREE.Mesh(sherwaniCoatGeo, bodiceFabricMat);
    sherwaniCoat.castShadow = !isSoftwareGl;
    sherwaniGroup.add(sherwaniCoat);

    const trouserPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.24, 0.02),
      new THREE.Vector2(0.22, 0.72),
      new THREE.Vector2(0.0, 0.72),
    ];
    const trouserGeo = new THREE.LatheGeometry(trouserPts, 36);
    geometries.push(trouserGeo);
    const trouserMesh = new THREE.Mesh(trouserGeo, obsidianStoneMat);
    sherwaniGroup.add(trouserMesh);

    const collarGeo = new THREE.TorusGeometry(0.135, 0.02, 12, 40);
    geometries.push(collarGeo);
    const collarMesh = new THREE.Mesh(collarGeo, brushedGoldMat);
    collarMesh.rotation.x = Math.PI / 2;
    collarMesh.position.y = 2.98;
    sherwaniGroup.add(collarMesh);

    const btnGeo = new THREE.SphereGeometry(0.026, 12, 12);
    geometries.push(btnGeo);
    for (let b = 0; b < 6; b++) {
      const btn = new THREE.Mesh(btnGeo, brushedGoldMat);
      btn.position.set(0, 2.74 - b * 0.24, 0.31);
      sherwaniGroup.add(btn);
    }
    garmentGroup.add(sherwaniGroup);

    // --- SILHOUETTE 5: FORMAL SUIT / PARTY WEAR ---
    const suitGroup = new THREE.Group();
    const suitSkirtPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.58, 0.02),
      new THREE.Vector2(0.49, 0.65),
      new THREE.Vector2(0.37, 1.35),
      new THREE.Vector2(0.25, 1.98),
      new THREE.Vector2(0.32, 2.42),
      new THREE.Vector2(0.31, 2.68),
      new THREE.Vector2(0.16, 2.86),
      new THREE.Vector2(0.11, 2.9),
      new THREE.Vector2(0.0, 2.9),
    ];
    const suitGeo = new THREE.LatheGeometry(suitSkirtPts, 60);
    addPleats(suitGeo, 0.02, 1.85, 0.25, 0.028, 16);
    geometries.push(suitGeo);
    const suitMesh = new THREE.Mesh(suitGeo, skirtFabricMat);
    suitMesh.castShadow = !isSoftwareGl;
    suitGroup.add(suitMesh);

    const suitHemGeo = new THREE.TorusGeometry(0.58, 0.019, 14, 60);
    geometries.push(suitHemGeo);
    const suitHem = new THREE.Mesh(suitHemGeo, champagneTrimMat);
    suitHem.rotation.x = Math.PI / 2;
    suitHem.position.y = 0.035;
    suitGroup.add(suitHem);

    const suitBelt = new THREE.Mesh(kamarbandGeo, brushedGoldMat);
    suitBelt.rotation.x = Math.PI / 2;
    suitBelt.position.y = 1.98;
    const suitNeckTrim = new THREE.Mesh(necklineTrimGeo, brushedGoldMat);
    suitNeckTrim.rotation.x = Math.PI / 2;
    suitNeckTrim.position.y = 2.88;
    suitGroup.add(suitBelt, suitNeckTrim);
    garmentGroup.add(suitGroup);

    const silhouetteGroups: Record<CoutureSilhouetteType, THREE.Group> = {
      lehenga: lehengaGroup,
      maxi: maxiGroup,
      sharara: shararaGroup,
      sherwani: sherwaniGroup,
      suit: suitGroup,
    };

    const applySilhouetteVisibility = (type: CoutureSilhouetteType) => {
      (Object.keys(silhouetteGroups) as CoutureSilhouetteType[]).forEach((k) => {
        silhouetteGroups[k].visible = k === type;
      });
    };
    applySilhouetteVisibility(silhouetteRef.current);

    // 7. Subtle Tailor's Neck Cap + Floating Minimalist Royal Crown Halo (above neckline)
    const neckCapPts = [
      new THREE.Vector2(0.0, 2.86),
      new THREE.Vector2(0.105, 2.86),
      new THREE.Vector2(0.095, 2.96),
      new THREE.Vector2(0.0, 2.98),
    ];
    const neckCapGeo = new THREE.LatheGeometry(neckCapPts, 32);
    geometries.push(neckCapGeo);
    const neckCapMesh = new THREE.Mesh(neckCapGeo, innerFormMat);
    garmentGroup.add(neckCapMesh);

    const crownOrbitGroup = new THREE.Group();
    crownOrbitGroup.position.y = 3.16;
    const floatingCrownRingGeo = new THREE.TorusGeometry(0.18, 0.01, 12, 48);
    const crownGemGeo = new THREE.OctahedronGeometry(0.045, 0);
    geometries.push(floatingCrownRingGeo, crownGemGeo);

    const floatingCrownRing = new THREE.Mesh(floatingCrownRingGeo, brushedGoldMat);
    floatingCrownRing.rotation.x = Math.PI / 2;
    const crownGemMesh = new THREE.Mesh(crownGemGeo, crystalGemMat);
    crownGemMesh.position.y = 0.07;
    crownGemMesh.scale.set(0.85, 1.3, 0.85);
    crownOrbitGroup.add(floatingCrownRing, crownGemMesh);
    garmentGroup.add(crownOrbitGroup);

    // 8. Twin Sweeping Translucent Organza Dupatta / Veil Ribbons billowing in air
    const veilCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 2.74, 0.16),
      new THREE.Vector3(-0.88, 2.48, -0.34),
      new THREE.Vector3(-0.62, 1.68, -0.92),
      new THREE.Vector3(0.58, 1.15, -0.78),
      new THREE.Vector3(1.16, 0.65, 0.14),
      new THREE.Vector3(0.68, 0.34, 0.98),
    ]);
    const veilGeo = new THREE.TubeGeometry(veilCurve, 64, 0.2, 8, false);
    veilGeo.scale(1.0, 1.0, 0.52);
    geometries.push(veilGeo);
    const veilMesh = new THREE.Mesh(veilGeo, organzaVeilMat);
    veilMesh.renderOrder = 4;
    garmentGroup.add(veilMesh);

    const trailVeilCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.3, 2.7, 0.15),
      new THREE.Vector3(0.76, 2.24, -0.32),
      new THREE.Vector3(0.86, 1.44, -0.68),
      new THREE.Vector3(0.12, 0.88, -0.88),
      new THREE.Vector3(-0.78, 0.56, -0.52),
    ]);
    const trailVeilGeo = new THREE.TubeGeometry(trailVeilCurve, 56, 0.15, 8, false);
    trailVeilGeo.scale(1.0, 1.0, 0.45);
    geometries.push(trailVeilGeo);
    const trailVeilMesh = new THREE.Mesh(trailVeilGeo, organzaVeilMat);
    trailVeilMesh.renderOrder = 4;
    garmentGroup.add(trailVeilMesh);

    // 9. Twin Sculptural Atelier Halo Rings
    const haloGroup = new THREE.Group();
    haloGroup.position.y = 2.15;
    sculptureGroup.add(haloGroup);

    const outerHaloGeo = new THREE.TorusGeometry(1.62, 0.012, 14, 96);
    const innerHaloGeo = new THREE.TorusGeometry(1.32, 0.009, 12, 84);
    geometries.push(outerHaloGeo, innerHaloGeo);

    const outerHalo = new THREE.Mesh(outerHaloGeo, brushedGoldMat);
    outerHalo.rotation.set(Math.PI / 2.35, 0.32, 0);
    haloGroup.add(outerHalo);

    const innerHalo = new THREE.Mesh(innerHaloGeo, champagneTrimMat);
    innerHalo.rotation.set(-Math.PI / 2.6, -0.28, 0.2);
    haloGroup.add(innerHalo);

    const claspGeo = new THREE.OctahedronGeometry(0.04, 0);
    geometries.push(claspGeo);
    const claspA = new THREE.Mesh(claspGeo, crystalGemMat);
    claspA.position.set(1.62, 0, 0);
    outerHalo.add(claspA);
    const claspB = new THREE.Mesh(claspGeo, crystalGemMat);
    claspB.position.set(-1.62, 0, 0);
    outerHalo.add(claspB);

    // 10. Optional Companion Floating Dresses (Maxi & Sharara levitating on flanks)
    const trioGroup = new THREE.Group();
    trioGroup.visible = showFloatingTrioRef.current;
    sculptureGroup.add(trioGroup);

    const buildMiniFloatingDress = (
      skirtGeometry: THREE.BufferGeometry,
      mat: THREE.Material,
      hemGeometry: THREE.BufferGeometry,
      x: number,
      y: number,
      z: number
    ) => {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.scale.setScalar(0.56);
      const skirt = new THREE.Mesh(skirtGeometry, mat);
      const hem = new THREE.Mesh(hemGeometry, champagneTrimMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = 0.035;
      const ring = new THREE.Mesh(levitationRingGeo, levitationRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.18;
      ring.scale.setScalar(0.85);
      grp.add(skirt, hem, ring);
      return grp;
    };

    const companionLeft = buildMiniFloatingDress(
      maxiGeo,
      companionLeftMat,
      maxiHemGeo,
      -2.18,
      0.88,
      -1.08
    );
    const companionRight = buildMiniFloatingDress(
      suitGeo,
      companionRightMat,
      suitHemGeo,
      2.22,
      0.96,
      -1.22
    );
    trioGroup.add(companionLeft, companionRight);

    // 11. Floating Gold-Framed 3D Category Dress Lookbook Plaque
    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(1.78, 2.04, 0.38);
    plaqueGroup.rotation.y = -0.34;
    plaqueGroup.visible = hasPlaque;
    sculptureGroup.add(plaqueGroup);

    const plaqueFrameGeo = new THREE.BoxGeometry(1.12, 1.52, 0.045);
    const plaqueFaceGeo = new THREE.PlaneGeometry(1.04, 1.44);
    geometries.push(plaqueFrameGeo, plaqueFaceGeo);

    const plaqueFrameMesh = new THREE.Mesh(plaqueFrameGeo, brushedGoldMat);
    plaqueFrameMesh.castShadow = !isSoftwareGl;
    plaqueGroup.add(plaqueFrameMesh);

    const plaqueFrontMesh = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
    plaqueFrontMesh.position.z = 0.024;
    plaqueGroup.add(plaqueFrontMesh);

    const plaqueBackMesh = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
    plaqueBackMesh.position.z = -0.024;
    plaqueBackMesh.rotation.y = Math.PI;
    plaqueGroup.add(plaqueBackMesh);

    let plaqueImageLoadSeq = 0;
    const refreshPlaqueCanvas = () => {
      const data = plaqueDataRef.current;
      const shouldShow = Boolean(data.title || data.imageUrl);
      plaqueGroup.visible = shouldShow;
      if (!shouldShow) return;

      renderLookbookPlaqueCanvas(plaqueCanvas, {
        category: data.category,
        title: data.title,
        subtitle: data.subtitle,
        fabricHex: data.fabricHex,
        loadedImage: null,
      });
      plaqueTexture.needsUpdate = true;

      const currentUrl = (data.imageUrl || '').trim();
      if (!currentUrl) return;
      const seq = ++plaqueImageLoadSeq;
      const img = new Image();
      if (!currentUrl.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        if (disposed || seq !== plaqueImageLoadSeq) return;
        try {
          renderLookbookPlaqueCanvas(plaqueCanvas, {
            category: data.category,
            title: data.title,
            subtitle: data.subtitle,
            fabricHex: data.fabricHex,
            loadedImage: img,
          });
          plaqueTexture.needsUpdate = true;
        } catch {
          // Fallback already rendered safely without taint
        }
      };
      img.src = currentUrl;
    };
    plaqueUpdateFnRef.current = refreshPlaqueCanvas;

    // 12. Instanced Golden Kundan Light Motes
    const MOTE_COUNT = 52;
    const moteGeo = new THREE.OctahedronGeometry(0.022, 0);
    geometries.push(moteGeo);
    const moteInstanced = new THREE.InstancedMesh(moteGeo, crystalGemMat, MOTE_COUNT);
    moteInstanced.frustumCulled = false;

    const moteSeeds = Array.from({ length: MOTE_COUNT }, (_, idx) => ({
      radius: 1.08 + ((idx * 17) % 100) / 80,
      speed: 0.18 + ((idx * 23) % 100) / 250,
      phase: (idx / MOTE_COUNT) * Math.PI * 2,
      baseY: 0.45 + ((idx * 31) % 100) / 27,
      bobAmp: 0.09 + ((idx * 13) % 10) * 0.013,
      scale: 0.65 + ((idx * 19) % 10) * 0.075,
    }));

    for (let i = 0; i < MOTE_COUNT; i++) {
      const s = moteSeeds[i];
      _moteDummy.position.set(
        Math.cos(s.phase) * s.radius,
        s.baseY,
        Math.sin(s.phase) * s.radius
      );
      _moteDummy.scale.setScalar(s.scale);
      _moteDummy.updateMatrix();
      moteInstanced.setMatrixAt(i, _moteDummy.matrix);
    }
    moteInstanced.instanceMatrix.needsUpdate = true;
    moteInstanced.computeBoundingSphere();
    sculptureGroup.add(moteInstanced);

    let controls: OrbitControls | null = null;
    if (interactive) {
      controls = new OrbitControls(camera, canvasEl);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 2.8;
      controls.maxDistance = 10.2;
      controls.minPolarAngle = 0.38;
      controls.maxPolarAngle = Math.PI / 2 - 0.03;
      controls.target.set(...initialCam.look);
      controls.update();

      controls.addEventListener('start', () => {
        presetTransitionRef.current.active = false;
      });
    }

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (interactive) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!mountRef.current) return;
      const w = Math.max(mountRef.current.clientWidth, 100);
      const h = Math.max(mountRef.current.clientHeight, 100);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const timer = new THREE.Timer();
    timer.connect(document);
    let frameId = 0;
    let disposed = false;

    refreshPlaqueCanvas();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    let lastSilhouette = silhouetteRef.current;

    const advanceScene = (delta: number, elapsed: number) => {
      if (lastSilhouette !== silhouetteRef.current) {
        lastSilhouette = silhouetteRef.current;
        applySilhouetteVisibility(lastSilhouette);
      }

      trioGroup.visible = showFloatingTrioRef.current;

      const targetCols = resolveDressColors(dressColorRef.current, paletteRef.current);
      _targetFabricColor.setHex(targetCols.fabric);
      _targetSheenColor.setHex(targetCols.sheen);
      skirtFabricMat.color.lerp(_targetFabricColor, 1 - Math.exp(-5 * delta));
      skirtFabricMat.sheenColor.lerp(_targetSheenColor, 1 - Math.exp(-5 * delta));
      bodiceFabricMat.color.lerp(_targetFabricColor, 1 - Math.exp(-5 * delta));
      bodiceFabricMat.sheenColor.lerp(_targetSheenColor, 1 - Math.exp(-5 * delta));

      // Floating & Levitation Kinematics
      const isFloating = floatingEnabledRef.current;
      silkWaveUniforms.uTime.value = elapsed;
      silkWaveUniforms.uWaveAmp.value = THREE.MathUtils.damp(
        silkWaveUniforms.uWaveAmp.value,
        isFloating ? 1.0 : 0.15,
        4.0,
        delta
      );

      const floatBob = isFloating ? Math.sin(elapsed * 1.45) * 0.16 : 0;
      const targetFloatY = isFloating ? BASE_FLOAT_Y + floatBob : 0.26;
      garmentGroup.position.y = THREE.MathUtils.damp(garmentGroup.position.y, targetFloatY, 5.2, delta);

      const targetTiltZ = isFloating ? Math.sin(elapsed * 0.9) * 0.036 : 0;
      const targetTiltX = isFloating ? Math.cos(elapsed * 0.72) * 0.022 : 0;
      garmentGroup.rotation.z = THREE.MathUtils.damp(garmentGroup.rotation.z, targetTiltZ, 4.5, delta);
      garmentGroup.rotation.x = THREE.MathUtils.damp(garmentGroup.rotation.x, targetTiltX, 4.5, delta);

      // Dynamic Contact Shadow + Levitation Aura Ring beneath floating garment
      const heightRatio = THREE.MathUtils.clamp((garmentGroup.position.y - 0.25) / 0.6, 0, 1);
      contactShadowMat.opacity = THREE.MathUtils.lerp(0.62, 0.34, heightRatio);
      const shadowScale = THREE.MathUtils.lerp(1.06, 0.78, heightRatio);
      shadowPlane.scale.set(shadowScale, shadowScale, 1);

      levitationRing.visible = isFloating;
      levitationRing.position.y = 0.36 + (garmentGroup.position.y - BASE_FLOAT_Y) * 0.35;
      levitationRingMat.opacity = 0.38 + Math.sin(elapsed * 2.1) * 0.16;

      if (autoRotateRef.current) {
        garmentGroup.rotation.y += delta * (interactive ? 0.38 : 0.26);
      }

      // Billowing Dupatta Veils + Hovering Crown Ring
      veilMesh.rotation.y = Math.sin(elapsed * 0.85) * 0.09;
      veilMesh.position.y = Math.sin(elapsed * 1.25) * 0.035;
      trailVeilMesh.rotation.y = -Math.cos(elapsed * 0.78) * 0.08;
      trailVeilMesh.position.y = Math.cos(elapsed * 1.15) * 0.03;

      crownOrbitGroup.position.y = 3.16 + Math.sin(elapsed * 1.8) * 0.04;
      crownOrbitGroup.rotation.y = elapsed * 0.95;

      if (trioGroup.visible) {
        companionLeft.position.y = 0.88 + Math.sin(elapsed * 1.3 + 1.4) * 0.16;
        companionLeft.rotation.y += delta * 0.42;
        companionLeft.rotation.z = Math.sin(elapsed * 0.85 + 1.0) * 0.04;

        companionRight.position.y = 0.96 + Math.sin(elapsed * 1.3 + 3.1) * 0.16;
        companionRight.rotation.y -= delta * 0.38;
        companionRight.rotation.z = Math.cos(elapsed * 0.85 + 2.2) * 0.04;
      }

      if (plaqueGroup.visible) {
        plaqueGroup.position.y = 2.04 + Math.sin(elapsed * 1.15) * 0.06;
        plaqueGroup.rotation.y = -0.34 + Math.sin(elapsed * 0.6) * 0.06;
      }

      outerHalo.rotation.z = elapsed * 0.24;
      innerHalo.rotation.z = -elapsed * 0.32;

      for (let i = 0; i < MOTE_COUNT; i++) {
        const s = moteSeeds[i];
        const theta = s.phase + elapsed * s.speed;
        _moteDummy.position.set(
          Math.cos(theta) * s.radius,
          s.baseY + Math.sin(elapsed * 0.95 + s.phase) * s.bobAmp,
          Math.sin(theta) * s.radius
        );
        _moteDummy.rotation.set(elapsed * 0.7 + s.phase, elapsed * 1.1, 0);
        _moteDummy.scale.setScalar(s.scale * (0.85 + Math.sin(elapsed * 1.6 + s.phase) * 0.15));
        _moteDummy.updateMatrix();
        moteInstanced.setMatrixAt(i, _moteDummy.matrix);
      }
      moteInstanced.instanceMatrix.needsUpdate = true;

      if (!interactive) {
        sculptureGroup.rotation.y = THREE.MathUtils.damp(
          sculptureGroup.rotation.y,
          pointerX * 0.22,
          4.5,
          delta
        );
        sculptureGroup.rotation.x = THREE.MathUtils.damp(
          sculptureGroup.rotation.x,
          pointerY * 0.07,
          4.5,
          delta
        );
      } else if (controls) {
        if (presetTransitionRef.current.active) {
          _targetCamPos.set(...presetTransitionRef.current.pos);
          _targetCamLook.set(...presetTransitionRef.current.look);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 5.5, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 5.5, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 5.5, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetCamLook.x, 5.5, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetCamLook.y, 5.5, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetCamLook.z, 5.5, delta);
          if (camera.position.distanceTo(_targetCamPos) < 0.02) {
            presetTransitionRef.current.active = false;
          }
        }
        controls.update();
      }
    };

    const tick = (timestamp?: number) => {
      if (disposed) return;
      timer.update(timestamp);
      const delta = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();
      advanceScene(delta, elapsed);
      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      plaqueUpdateFnRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      resizeObserver.disconnect();
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      canvasEl.removeEventListener('webglcontextrestored', onContextRestored);

      timer.dispose();
      controls?.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envRT.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, [interactive, variant, hasPlaque]);

  if (webglUnavailable) {
    return (
      <div
        className={`w-full h-full bg-[radial-gradient(circle_at_60%_35%,rgba(197,168,92,0.18)_0%,rgba(14,15,19,0.95)_65%)] ${className}`}
      />
    );
  }

  return <div ref={mountRef} className={`w-full h-full ${className}`} />;
};
