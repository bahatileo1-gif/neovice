import * as THREE from 'three';
import type { VehicleType, WeaponId } from '../shared/types.ts';
import type { TextureLibrary } from './textures.ts';

export interface VehicleRig {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  bodyPaintMaterials: THREE.MeshPhysicalMaterial[];
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  sirenRed?: THREE.MeshStandardMaterial;
  sirenBlue?: THREE.MeshStandardMaterial;
  shadow: THREE.Mesh;
}

export interface CharacterRig {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  torso: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Object3D>;
}

const SHARED_TIRE_MAT = new THREE.MeshStandardMaterial({
  color: 0x16181d,
  roughness: 0.9,
  metalness: 0.08,
});

const SHARED_RIM_MAT = new THREE.MeshStandardMaterial({
  color: 0xd4d9e0,
  roughness: 0.22,
  metalness: 0.92,
});

const SHARED_TRIM_MAT = new THREE.MeshStandardMaterial({
  color: 0x1f242c,
  roughness: 0.65,
  metalness: 0.28,
});

const SHARED_GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: 0x0b1624,
  roughness: 0.08,
  metalness: 0.15,
  clearcoat: 1.0,
  clearcoatRoughness: 0.04,
  transparent: true,
  opacity: 0.88,
});

const SHARED_CHROME_MAT = new THREE.MeshStandardMaterial({
  color: 0xe5e9f0,
  roughness: 0.15,
  metalness: 0.96,
});

function buildWheel(radius: number, width: number): THREE.Group {
  const wheel = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, SHARED_TIRE_MAT);
  tire.castShadow = true;
  wheel.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.02, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, SHARED_RIM_MAT);
  wheel.add(rim);

  // Spokes for realistic rotational read
  const spokeGeo = new THREE.BoxGeometry(width + 0.04, radius * 1.15, radius * 0.14);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, SHARED_RIM_MAT);
    spoke.rotation.x = (i * Math.PI) / 3;
    wheel.add(spoke);
  }

  // Brake caliper hub
  const hubGeo = new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.06, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.35,
    metalness: 0.5,
  }));
  wheel.add(hub);
  return wheel;
}

function makeExtrudedSideHull(
  points: Array<[number, number]>,
  width: number,
  bevel = 0.08,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  // Center along Z then rotate so X=width, Y=up, Z=length (+Z forward)
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildVehicleModel(
  type: VehicleType,
  paintHex: string,
  textures: TextureLibrary,
): VehicleRig {
  const group = new THREE.Group();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintHex),
    metalness: type === 'mesa' ? 0.55 : 0.72,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const secondaryPaintMat = new THREE.MeshPhysicalMaterial({
    color: type === 'police' ? new THREE.Color('#f1f5f9') : new THREE.Color(paintHex),
    metalness: 0.55,
    roughness: 0.28,
    clearcoat: 0.9,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3c4,
    emissiveIntensity: 1.6,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  const wheels: THREE.Object3D[] = [];
  let sirenRed: THREE.MeshStandardMaterial | undefined;
  let sirenBlue: THREE.MeshStandardMaterial | undefined;

  let wheelRadius = 0.36;
  let wheelWidth = 0.26;
  let wheelTrack = 0.96;
  let wheelFrontZ = 1.42;
  let wheelRearZ = -1.36;
  let bodyLen = 4.5;
  let bodyWid = 2.05;

  if (type === 'infernus') {
    wheelRadius = 0.36;
    wheelWidth = 0.29;
    wheelTrack = 1.02;
    wheelFrontZ = 1.42;
    wheelRearZ = -1.38;
    bodyLen = 4.6;
    bodyWid = 2.1;

    // Low sculpted supercar wedge profile (x along shape becomes +Z forward)
    const hullGeo = makeExtrudedSideHull(
      [
        [-2.2, 0.28],
        [2.22, 0.24],
        [2.25, 0.48],
        [1.45, 0.72],
        [0.45, 0.84],
        [-0.95, 0.86],
        [-2.18, 0.78],
        [-2.26, 0.52],
      ],
      1.86,
      0.09,
    );
    const hull = new THREE.Mesh(hullGeo, paintMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Teardrop canopy greenhouse
    const cabinGeo = makeExtrudedSideHull(
      [
        [-1.08, 0.78],
        [0.98, 0.72],
        [0.24, 1.16],
        [-0.78, 1.15],
      ],
      1.42,
      0.06,
    );
    const cabin = new THREE.Mesh(cabinGeo, SHARED_GLASS_MAT);
    cabin.castShadow = true;
    group.add(cabin);

    // Carbon splitter & side skirts
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 0.46), SHARED_TRIM_MAT);
    splitter.position.set(0, 0.22, 2.08);
    group.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.28), SHARED_TRIM_MAT);
    diffuser.position.set(0, 0.3, -2.22);
    group.add(diffuser);

    // Rear GT wing spoiler
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.07, 0.38), SHARED_TRIM_MAT);
    wing.position.set(0, 1.16, -2.02);
    wing.rotation.x = 0.08;
    wing.castShadow = true;
    group.add(wing);
    for (const sx of [-0.55, 0.55]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.16), SHARED_TRIM_MAT);
      strut.position.set(sx, 0.96, -2.02);
      group.add(strut);
    }

    // Quad exhaust tips
    for (const ex of [-0.36, -0.18, 0.18, 0.36]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10), SHARED_CHROME_MAT);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.32, -2.32);
      group.add(pipe);
    }

    // Headlight & LED tail bar
    for (const hx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.12), headlightMat);
      hl.position.set(hx, 0.52, 2.26);
      group.add(hl);
    }
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.1, 0.09), brakeLightMat);
    tailBar.position.set(0, 0.72, -2.28);
    group.add(tailBar);
  } else if (type === 'saber') {
    wheelRadius = 0.37;
    wheelWidth = 0.27;
    wheelTrack = 0.98;
    wheelFrontZ = 1.48;
    wheelRearZ = -1.42;
    bodyLen = 4.75;
    bodyWid = 2.02;

    const hullGeo = makeExtrudedSideHull(
      [
        [-2.32, 0.3],
        [2.3, 0.3],
        [2.34, 0.84],
        [0.65, 0.9],
        [-2.32, 0.86],
      ],
      1.82,
      0.08,
    );
    const hull = new THREE.Mesh(hullGeo, paintMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Classic fastback cabin
    const cabinGeo = makeExtrudedSideHull(
      [
        [-1.35, 0.84],
        [0.72, 0.84],
        [0.32, 1.32],
        [-0.78, 1.32],
      ],
      1.5,
      0.06,
    );
    const cabin = new THREE.Mesh(cabinGeo, SHARED_GLASS_MAT);
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.16), paintMat);
    roof.position.set(0, 1.34, -0.24);
    roof.castShadow = true;
    group.add(roof);

    // Hood blower scoop
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.82), SHARED_TRIM_MAT);
    scoop.position.set(0, 0.94, 1.28);
    group.add(scoop);

    // Chrome bumpers
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 0.22), SHARED_CHROME_MAT);
    fBumper.position.set(0, 0.34, 2.38);
    group.add(fBumper);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 0.22), SHARED_CHROME_MAT);
    rBumper.position.set(0, 0.34, -2.38);
    group.add(rBumper);

    for (const hx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), headlightMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(hx, 0.64, 2.38);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.09), brakeLightMat);
      tl.position.set(hx, 0.64, -2.38);
      group.add(tl);
    }
  } else if (type === 'mesa') {
    wheelRadius = 0.44;
    wheelWidth = 0.32;
    wheelTrack = 1.06;
    wheelFrontZ = 1.56;
    wheelRearZ = -1.5;
    bodyLen = 4.95;
    bodyWid = 2.2;

    const hullGeo = makeExtrudedSideHull(
      [
        [-2.38, 0.38],
        [2.38, 0.38],
        [2.42, 1.08],
        [0.95, 1.14],
        [-2.38, 1.14],
      ],
      1.96,
      0.08,
    );
    const hull = new THREE.Mesh(hullGeo, paintMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Tall SUV cabin box
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 2.95), paintMat);
    upper.position.set(0, 1.48, -0.58);
    upper.castShadow = true;
    group.add(upper);

    // Wrap-around dark glass band
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.52, 2.75), SHARED_GLASS_MAT);
    glass.position.set(0, 1.48, -0.56);
    group.add(glass);

    // Roof rails
    for (const rx of [-0.72, 0.72]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 2.4), SHARED_CHROME_MAT);
      rail.position.set(rx, 1.9, -0.6);
      group.add(rail);
    }

    // Bull bar & rear spare
    const bull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 0.18), SHARED_TRIM_MAT);
    bull.position.set(0, 0.72, 2.5);
    group.add(bull);

    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.24, 14), SHARED_TIRE_MAT);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.06, -2.52);
    group.add(spare);

    for (const hx of [-0.72, 0.72]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.12), headlightMat);
      hl.position.set(hx, 0.88, 2.46);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.08), brakeLightMat);
      tl.position.set(hx * 1.15, 0.94, -2.44);
      group.add(tl);
    }
  } else if (type === 'police') {
    wheelRadius = 0.37;
    wheelWidth = 0.26;
    wheelTrack = 0.98;
    wheelFrontZ = 1.45;
    wheelRearZ = -1.42;
    bodyLen = 4.7;
    bodyWid = 2.04;

    const hullGeo = makeExtrudedSideHull(
      [
        [-2.3, 0.3],
        [2.28, 0.3],
        [2.32, 0.84],
        [0.7, 0.92],
        [-2.3, 0.88],
      ],
      1.86,
      0.08,
    );
    const hull = new THREE.Mesh(hullGeo, paintMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Classic white patrol doors panel
    const doorBand = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.56, 1.8), secondaryPaintMat);
    doorBand.position.set(0, 0.62, -0.05);
    group.add(doorBand);

    const cabinGeo = makeExtrudedSideHull(
      [
        [-1.3, 0.84],
        [0.82, 0.84],
        [0.42, 1.38],
        [-0.86, 1.38],
      ],
      1.56,
      0.06,
    );
    const cabin = new THREE.Mesh(cabinGeo, SHARED_GLASS_MAT);
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.25), secondaryPaintMat);
    roof.position.set(0, 1.4, -0.22);
    group.add(roof);

    // Flashing red/blue lightbar
    sirenRed = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.2,
    });
    sirenBlue = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 2.2,
    });
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.28), SHARED_TRIM_MAT);
    barBase.position.set(0, 1.48, -0.18);
    group.add(barBase);
    const redLamp = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.24), sirenRed);
    redLamp.position.set(-0.32, 1.54, -0.18);
    group.add(redLamp);
    const blueLamp = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.24), sirenBlue);
    blueLamp.position.set(0.32, 1.54, -0.18);
    group.add(blueLamp);

    // Front push bumper
    const push = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.42, 0.22), SHARED_TRIM_MAT);
    push.position.set(0, 0.56, 2.42);
    group.add(push);

    for (const hx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.12), headlightMat);
      hl.position.set(hx, 0.66, 2.38);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.09), brakeLightMat);
      tl.position.set(hx, 0.68, -2.38);
      group.add(tl);
    }
  } else {
    // banshee roadster convertible
    wheelRadius = 0.35;
    wheelWidth = 0.26;
    wheelTrack = 0.96;
    wheelFrontZ = 1.38;
    wheelRearZ = -1.3;
    bodyLen = 4.35;
    bodyWid = 1.98;

    const hullGeo = makeExtrudedSideHull(
      [
        [-2.08, 0.28],
        [2.08, 0.26],
        [2.12, 0.62],
        [1.15, 0.78],
        [-2.08, 0.78],
      ],
      1.78,
      0.09,
    );
    const hull = new THREE.Mesh(hullGeo, paintMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Open-top tan interior seats
    const interiorMat = new THREE.MeshStandardMaterial({
      color: 0xb68a5c,
      roughness: 0.78,
    });
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 1.45), SHARED_TRIM_MAT);
    tub.position.set(0, 0.66, -0.25);
    group.add(tub);
    for (const sx of [-0.38, 0.38]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 0.16), interiorMat);
      seat.position.set(sx, 0.88, -0.62);
      seat.rotation.x = -0.18;
      group.add(seat);
    }

    // Raked windshield & roll hoops
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.44, 0.08), SHARED_GLASS_MAT);
    windshield.position.set(0, 0.98, 0.56);
    windshield.rotation.x = -0.58;
    group.add(windshield);
    for (const rx of [-0.42, 0.42]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 12, Math.PI), SHARED_CHROME_MAT);
      hoop.position.set(rx, 0.86, -0.98);
      group.add(hoop);
    }

    for (const hx of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.12), headlightMat);
      hl.position.set(hx, 0.54, 2.16);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.09), brakeLightMat);
      tl.position.set(hx, 0.62, -2.16);
      group.add(tl);
    }
  }

  // Side mirrors
  for (const mx of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.16), paintMat);
    mirror.position.set(mx * (bodyWid * 0.5 + 0.02), 0.88, 0.58);
    group.add(mirror);
  }

  // 4 rotating wheels
  const wheelCoords: Array<[number, number]> = [
    [-wheelTrack, wheelFrontZ],
    [wheelTrack, wheelFrontZ],
    [-wheelTrack, wheelRearZ],
    [wheelTrack, wheelRearZ],
  ];
  for (const [wx, wz] of wheelCoords) {
    const w = buildWheel(wheelRadius, wheelWidth);
    w.position.set(wx, wheelRadius, wz);
    group.add(w);
    wheels.push(w);
  }

  // Soft radial contact shadow grounded beneath chassis
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(bodyWid * 1.48, bodyLen * 1.32),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  return {
    group,
    wheels,
    bodyPaintMaterials: [paintMat, secondaryPaintMat],
    brakeLightMat,
    headlightMat,
    sirenRed,
    sirenBlue,
    shadow,
  };
}

export function buildCharacterModel(
  variant: 'lucia' | 'mateo' | 'cop' | 'rival' | 'civilian' | 'remote',
  accentHex?: string,
): CharacterRig {
  const group = new THREE.Group();

  let skin = 0xc68e67;
  let topColor = 0x1e293b;
  let bottomColor = 0x1f2937;
  let shoeColor = 0xf1f5f9;
  let hairColor = 0x1a1412;

  if (variant === 'lucia') {
    skin = 0xc98f68;
    topColor = 0x222938; // dark bomber jacket
    bottomColor = 0x334155;
    hairColor = 0x1b1210;
  } else if (variant === 'mateo') {
    skin = 0xbe855c;
    topColor = 0x1d4e6b; // navy coastal linen
    bottomColor = 0xd4c2a2;
    hairColor = 0x161210;
  } else if (variant === 'cop') {
    skin = 0xd4a482;
    topColor = 0x172554;
    bottomColor = 0x0f172a;
    shoeColor = 0x090b10;
    hairColor = 0x1f1916;
  } else if (variant === 'rival') {
    skin = 0xb9825c;
    topColor = 0x991b1b;
    bottomColor = 0x18181b;
    shoeColor = 0x1f2937;
  } else if (variant === 'remote') {
    skin = 0xc9926c;
    topColor = accentHex ? new THREE.Color(accentHex).getHex() : 0xf97316;
    bottomColor = 0x1e293b;
  } else {
    const palette = [0xfb7185, 0x38bdf8, 0xfbbf24, 0x34d399, 0xa78bfa, 0xf8fafc];
    topColor = palette[Math.floor(Math.random() * palette.length)];
    bottomColor = 0x334155;
    const skins = [0xe0b695, 0xc98f68, 0x9d6844, 0xd8a883];
    skin = skins[Math.floor(Math.random() * skins.length)];
  }

  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.68 });
  const topMat = new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.72 });
  const bottomMat = new THREE.MeshStandardMaterial({ color: bottomColor, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.88 });

  const torso = new THREE.Group();
  torso.position.y = 0.92;
  group.add(torso);

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.24), bottomMat);
  pelvis.position.y = 0.0;
  pelvis.castShadow = true;
  torso.add(pelvis);

  // Jacket/chest
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.54, 0.26), topMat);
  chest.position.y = 0.34;
  chest.castShadow = true;
  torso.add(chest);

  // Shirt accent collar for Lucia
  if (variant === 'lucia') {
    const tank = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.42, 0.27),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 }),
    );
    tank.position.set(0, 0.34, 0.01);
    torso.add(tank);
  }

  // Head + neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 8), skinMat);
  neck.position.y = 0.66;
  torso.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.27, 0.24), skinMat);
  head.position.y = 0.82;
  head.castShadow = true;
  torso.add(head);

  const hair = new THREE.Mesh(
    new THREE.BoxGeometry(0.27, variant === 'lucia' ? 0.2 : 0.12, 0.27),
    variant === 'cop' ? topMat : hairMat,
  );
  hair.position.set(0, 0.93, variant === 'lucia' ? -0.02 : 0);
  torso.add(hair);

  // Sunglasses / visor
  if (variant === 'lucia' || variant === 'mateo' || variant === 'rival') {
    const glasses = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.06, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0b0e14, metalness: 0.9, roughness: 0.15 }),
    );
    glasses.position.set(0, 0.84, 0.13);
    torso.add(glasses);
  } else if (variant === 'cop') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.04, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.3 }),
    );
    visor.position.set(0, 0.92, 0.12);
    torso.add(visor);
  }

  // Arms
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.29, 0.56, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), topMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    pivot.add(sleeve);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.11), skinMat);
    hand.position.y = -0.4;
    pivot.add(hand);
    torso.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.11, 0.88, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.17), bottomMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), shoeMat);
    shoe.position.set(0, -0.78, 0.05);
    shoe.castShadow = true;
    pivot.add(shoe);
    group.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Attachable weapon models inside right hand
  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    metalness: 0.82,
    roughness: 0.28,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.75 });

  const fists = new THREE.Group();
  const pistol = new THREE.Group();
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.24), gunMetal);
  pBody.position.set(0, -0.44, 0.18);
  pistol.add(pBody);

  const smg = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.42), gunMetal);
  sBody.position.set(0, -0.44, 0.24);
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.06), gunMetal);
  sMag.position.set(0, -0.54, 0.22);
  smg.add(sBody, sMag);

  const shotgun = new THREE.Group();
  const shBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.74), gunMetal);
  shBarrel.position.set(0, -0.43, 0.34);
  const shStock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.26), woodMat);
  shStock.position.set(0, -0.44, 0.06);
  shotgun.add(shBarrel, shStock);

  const weaponMeshes: Record<WeaponId, THREE.Object3D> = {
    fists,
    pistol,
    smg,
    shotgun,
  };
  Object.values(weaponMeshes).forEach((m) => {
    m.visible = false;
    rightArm.add(m);
  });

  return { group, leftArm, rightArm, leftLeg, rightLeg, torso, weaponMeshes };
}

export function animateCharacter(
  rig: CharacterRig,
  moveSpeed: number,
  aiming: boolean,
  weapon: WeaponId,
  time: number,
): void {
  const amp = Math.min(0.65, moveSpeed * 0.085);
  const freq = moveSpeed > 6 ? 13 : 9;
  const swing = Math.sin(time * freq) * amp;

  rig.leftLeg.rotation.x = swing;
  rig.rightLeg.rotation.x = -swing;
  rig.leftArm.rotation.x = -swing * 0.85;

  if (aiming && weapon !== 'fists') {
    rig.rightArm.rotation.x = -Math.PI / 2.08;
    rig.rightArm.rotation.y = -0.06;
  } else {
    rig.rightArm.rotation.x = swing * 0.85;
    rig.rightArm.rotation.y = 0;
  }
  rig.torso.position.y = 0.92 + Math.abs(Math.cos(time * freq)) * amp * 0.05;

  for (const k of Object.keys(rig.weaponMeshes) as WeaponId[]) {
    rig.weaponMeshes[k].visible = k === weapon && weapon !== 'fists';
  }
}

export function buildPalmTree(scale = 1, seed = 1): THREE.Group {
  const group = new THREE.Group();
  const bend = ((seed % 7) - 3) * 0.25;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bend * 0.45, 3.2, bend * 0.15),
    new THREE.Vector3(bend * 0.95, 6.6, -bend * 0.2),
    new THREE.Vector3(bend * 1.15, 9.6, -bend * 0.1),
  ]);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x7c6047,
    roughness: 0.92,
  });
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.28, 7, false), trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const top = curve.getPoint(1);
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x3b7d3c,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const coconutMat = new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.85 });

  // Coconuts cluster
  for (let c = 0; c < 3; c++) {
    const a = (c * Math.PI * 2) / 3;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 7), coconutMat);
    nut.position.set(top.x + Math.cos(a) * 0.28, top.y - 0.15, top.z + Math.sin(a) * 0.28);
    group.add(nut);
  }

  // Arched radial palm fronds
  const frondGeo = new THREE.ConeGeometry(0.75, 4.6, 4);
  frondGeo.scale(1, 1, 0.16);
  frondGeo.translate(0, 2.3, 0);

  for (let i = 0; i < 8; i++) {
    const frond = new THREE.Mesh(frondGeo, frondMat);
    const angle = (i / 8) * Math.PI * 2 + seed * 0.3;
    frond.position.copy(top);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = angle;
    frond.rotation.x = 1.18 + (i % 2) * 0.28;
    frond.castShadow = true;
    group.add(frond);
  }

  group.scale.setScalar(scale);
  return group;
}

export function buildArtDecoHotel(
  w: number,
  d: number,
  h: number,
  styleIndex: number,
  textures: TextureLibrary,
  emissiveMaterials: THREE.MeshStandardMaterial[],
): THREE.Group {
  const group = new THREE.Group();
  const tex = textures.artDeco[styleIndex % textures.artDeco.length];
  const facadeMat = new THREE.MeshStandardMaterial({
    map: tex.map,
    emissive: 0xffffff,
    emissiveMap: tex.emissive,
    emissiveIntensity: 0.45,
    roughness: 0.72,
    metalness: 0.06,
  });
  emissiveMaterials.push(facadeMat);

  const trimColors = [0xfff5eb, 0xf1f5f9, 0xffe4e6, 0xecfdf5];
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColors[styleIndex % trimColors.length],
    roughness: 0.55,
  });

  // Main hotel mass
  const main = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
  main.position.y = h / 2;
  main.castShadow = true;
  main.receiveShadow = true;
  group.add(main);

  // Stepped Art Deco crown parapet
  const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 2.2, d * 0.78), trimMat);
  crown.position.y = h + 1.1;
  crown.castShadow = true;
  group.add(crown);

  const spireColors = [0xff5d8f, 0x38bdf8, 0xf59e0b, 0x34d399];
  const neonMat = new THREE.MeshStandardMaterial({
    color: spireColors[styleIndex % spireColors.length],
    emissive: spireColors[styleIndex % spireColors.length],
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  emissiveMaterials.push(neonMat);

  const neonFin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.4, d * 0.35), neonMat);
  neonFin.position.set(0, h + 3.2, 0);
  group.add(neonFin);

  // Eyebrow horizontal ledges
  for (let y = 5; y < h - 2; y += 5) {
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.35, d + 0.8), trimMat);
    ledge.position.y = y;
    group.add(ledge);
  }

  // Front awning
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.88, 0.35, 3.2),
    neonMat.clone(),
  );
  awning.material.emissiveIntensity = 0.15;
  awning.position.set(0, 4.2, -d / 2 - 1.4);
  group.add(awning);

  return group;
}

export function buildSkyscraper(
  w: number,
  d: number,
  h: number,
  styleIndex: number,
  textures: TextureLibrary,
  emissiveMaterials: THREE.MeshStandardMaterial[],
): THREE.Group {
  const group = new THREE.Group();
  const tex = textures.skyscrapers[styleIndex % textures.skyscrapers.length];

  const glassMat = new THREE.MeshStandardMaterial({
    map: tex.map,
    emissive: 0xffffff,
    emissiveMap: tex.emissive,
    emissiveIntensity: 0.55,
    roughness: 0.24,
    metalness: 0.78,
  });
  emissiveMaterials.push(glassMat);

  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    roughness: 0.72,
    metalness: 0.2,
  });

  // Podium base
  const podiumH = 8;
  const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 4, podiumH, d + 4), podiumMat);
  podium.position.y = podiumH / 2;
  podium.castShadow = true;
  podium.receiveShadow = true;
  group.add(podium);

  // Main tower shaft
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat);
  shaft.position.y = h / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  // Setback upper tier
  const topH = Math.min(18, h * 0.22);
  const topTier = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.76, topH, d * 0.76),
    glassMat,
  );
  topTier.position.y = h + topH / 2;
  topTier.castShadow = true;
  group.add(topTier);

  // Rooftop beacon / spire
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.0,
  });
  emissiveMaterials.push(beaconMat);
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.55, 10, 8),
    SHARED_CHROME_MAT,
  );
  spire.position.y = h + topH + 5;
  group.add(spire);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), beaconMat);
  tip.position.y = h + topH + 10.2;
  group.add(tip);

  return group;
}

export function buildVilla(
  w: number,
  d: number,
  h: number,
  tintHex: number,
  textures: TextureLibrary,
): THREE.Group {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: tintHex,
    map: textures.stucco,
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xb95c3c,
    map: textures.terracotta,
    roughness: 0.82,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Pitched hip roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.8, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roof.position.y = h + 1.9;
  roof.castShadow = true;
  group.add(roof);

  // Warm windows
  const winMat = new THREE.MeshStandardMaterial({ color: 0x26384d, roughness: 0.25, metalness: 0.5 });
  for (const wx of [-w * 0.28, w * 0.28]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, d + 0.2), winMat);
    win.position.set(wx, h * 0.55, 0);
    group.add(win);
  }
  return group;
}

export function buildStreetLamp(emissiveMaterials: THREE.MeshStandardMaterial[]): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 6.8, 8), poleMat);
  pole.position.y = 3.4;
  group.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.12), poleMat);
  arm.position.set(0.75, 6.7, 0);
  group.add(arm);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd27d,
    emissiveIntensity: 1.5,
  });
  emissiveMaterials.push(bulbMat);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.28), bulbMat);
  bulb.position.set(1.45, 6.56, 0);
  group.add(bulb);
  return group;
}

export function buildBeachUmbrella(colorHex: number): THREE.Group {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 }),
  );
  pole.position.y = 1.4;
  group.add(pole);
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(2.1, 0.75, 8),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.8 }),
  );
  canopy.position.y = 2.65;
  canopy.castShadow = true;
  group.add(canopy);
  return group;
}

export function buildShippingContainer(colorHex: number): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(12, 2.9, 2.8),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72, metalness: 0.32 }),
  );
  body.position.y = 1.45;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  return group;
}

export function buildSpeedboat(paintHex: number): THREE.Group {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(
    makeExtrudedSideHull(
      [
        [-5, 0.15],
        [4.5, 0.15],
        [5.8, 1.05],
        [-4.9, 1.15],
      ],
      2.6,
      0.12,
    ),
    new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, clearcoat: 1, roughness: 0.2 }),
  );
  group.add(hull);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 0.25, 7.6),
    new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.3 }),
  );
  stripe.position.set(0, 0.75, -0.2);
  group.add(stripe);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 1.4), SHARED_GLASS_MAT);
  screen.position.set(0, 1.42, 0.8);
  screen.rotation.x = -0.35;
  group.add(screen);
  return group;
}

export function buildStuntRamp(width: number, length: number, height: number): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-length / 2, 0);
  shape.lineTo(length / 2, 0);
  shape.lineTo(length / 2, height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();

  const ramp = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 }),
  );
  ramp.castShadow = true;
  ramp.receiveShadow = true;
  group.add(ramp);

  // Amber stripe edges
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.5,
  });
  for (const sx of [-width / 2 + 0.18, width / 2 - 0.18]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.25, length), edgeMat);
    rail.position.set(sx, height * 0.5, 0);
    rail.rotation.x = -Math.atan2(height, length);
    group.add(rail);
  }
  return group;
}
