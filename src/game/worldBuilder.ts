import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { KingdomEventId } from './types';

export interface PrisonCellSlot {
  index: number;
  center: THREE.Vector3;
  doorPivot: THREE.Group;
  doorOpen: boolean;
}

export interface TorchHandle {
  flame: THREE.Mesh;
  light?: THREE.PointLight;
  baseY: number;
  phase: number;
}

export interface BannerHandle {
  mesh: THREE.Mesh;
  basePositions: Float32Array;
  phase: number;
}

export interface KingdomWorld {
  portcullis: THREE.Group;
  prisonCells: PrisonCellSlot[];
  torches: TorchHandle[];
  banners: BannerHandle[];
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  windowMaterials: THREE.MeshStandardMaterial[];
  skyMat: THREE.MeshBasicMaterial;
  update: (time: number, dt: number, gateOpenTarget: number, windBoost?: number) => void;
  setFogDensity: (density: number) => void;
  setAtmosphereEvent: (eventId: KingdomEventId | null, lowQuality?: boolean) => void;
  dispose: () => void;
}

export function buildKingdomWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): KingdomWorld {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Materials with calibrated PBR roughness/metalness contrast
  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.stoneMap,
      bumpMap: textures.stoneBump,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const darkStoneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.stoneMap,
      color: 0x8f8a84,
      bumpMap: textures.stoneBump,
      bumpScale: 0.1,
      roughness: 0.92,
      metalness: 0.06,
    }),
  );
  const roofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x26384d,
      roughness: 0.62,
      metalness: 0.18,
    }),
  );
  const timberMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const ironMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2b2f36,
      roughness: 0.36,
      metalness: 0.86,
    }),
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe5a93c,
      roughness: 0.24,
      metalness: 0.92,
    }),
  );
  const bannerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.bannerMap,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const windowGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffd580,
      emissive: 0xffa733,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    }),
  );
  const windowMaterials: THREE.MeshStandardMaterial[] = [windowGlowMat];

  // 1. Extended Ground Terrain & Cobblestone Approach Road (no floating box!)
  const groundGeo = track(new THREE.CircleGeometry(140, 48));
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.grassMap,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Cobblestone road extending from outer road through gate into royal citadel
  const roadGeo = track(new THREE.BoxGeometry(5.2, 0.08, 72));
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.cobbleMap,
      bumpMap: textures.cobbleBump,
      bumpScale: 0.06,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.position.set(0, 0.0, -4);
  road.receiveShadow = true;
  scene.add(road);

  // Side stone curb strips along road
  const curbGeo = track(new THREE.BoxGeometry(0.45, 0.14, 28));
  const curbL = new THREE.Mesh(curbGeo, darkStoneMat);
  curbL.position.set(-2.75, 0.06, 12.5);
  curbL.receiveShadow = true;
  scene.add(curbL);
  const curbR = curbL.clone();
  curbR.position.x = 2.75;
  scene.add(curbR);

  // Branch stone path connecting main road to the 3D Prison Wing
  const prisonPath = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.5, 0.06, 2.8)),
    roadMat,
  );
  prisonPath.position.set(-6.8, 0.0, 5.2);
  prisonPath.receiveShadow = true;
  scene.add(prisonPath);

  // 2. Monumental Castle Gatehouse & Curtain Walls
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, -1.5);
  scene.add(gateGroup);

  // Twin flanking Gatehouse Towers
  const addTower = (x: number, z: number, radius: number, height: number, hasRoof = true) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, 0, z);

    const base = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius + 0.35, radius + 0.55, 1.4, 14)),
      darkStoneMat,
    );
    base.position.y = 0.7;
    base.receiveShadow = true;
    base.castShadow = true;
    tGroup.add(base);

    const shaft = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius, radius + 0.2, height, 14)),
      stoneMat,
    );
    shaft.position.y = height / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    tGroup.add(shaft);

    // Battlement corbel ring
    const crown = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius + 0.45, radius + 0.1, 0.9, 14)),
      darkStoneMat,
    );
    crown.position.y = height + 0.25;
    crown.castShadow = true;
    tGroup.add(crown);

    // Merlons (crenellations)
    const merlonCount = 8;
    const merlonGeo = track(new THREE.BoxGeometry(0.68, 0.95, 0.55));
    for (let i = 0; i < merlonCount; i++) {
      const a = (i / merlonCount) * Math.PI * 2;
      const m = new THREE.Mesh(merlonGeo, stoneMat);
      m.position.set(
        Math.cos(a) * (radius + 0.15),
        height + 1.05,
        Math.sin(a) * (radius + 0.15),
      );
      m.rotation.y = -a + Math.PI / 2;
      m.castShadow = true;
      tGroup.add(m);
    }

    // Glowing tower windows
    const winGeo = track(new THREE.BoxGeometry(0.58, 1.15, 0.2));
    for (let w = 0; w < 2; w++) {
      const win = new THREE.Mesh(winGeo, windowGlowMat);
      win.position.set(0, height * 0.48 + w * 2.5, radius + 0.04);
      tGroup.add(win);
    }

    if (hasRoof) {
      const roof = new THREE.Mesh(
        track(new THREE.ConeGeometry(radius + 0.68, 4.4, 14)),
        roofMat,
      );
      roof.position.y = height + 2.85;
      roof.castShadow = true;
      tGroup.add(roof);

      const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.12, 1.8, 8)), goldMat);
      spire.position.y = height + 5.6;
      tGroup.add(spire);
      const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 10, 8)), goldMat);
      finial.position.y = height + 6.5;
      tGroup.add(finial);
    }

    gateGroup.add(tGroup);
  };

  addTower(-4.5, 0.4, 2.1, 9.8, true);
  addTower(4.5, 0.4, 2.1, 9.8, true);
  addTower(-18, -0.4, 2.3, 9.0, true);
  addTower(18, -0.4, 2.3, 9.0, true);

  // Arch bridge connecting the twin gate towers above the road
  const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 4.2, 3.8)), stoneMat);
  bridge.position.set(0, 7.6, 0.1);
  bridge.castShadow = true;
  bridge.receiveShadow = true;
  gateGroup.add(bridge);

  // Gate arch stone jambs & crest lintel
  const jambGeo = track(new THREE.BoxGeometry(0.95, 5.8, 4.0));
  const jambL = new THREE.Mesh(jambGeo, darkStoneMat);
  jambL.position.set(-2.65, 2.9, 0.1);
  jambL.castShadow = true;
  jambL.receiveShadow = true;
  gateGroup.add(jambL);
  const jambR = jambL.clone();
  jambR.position.x = 2.65;
  gateGroup.add(jambR);

  // Decorative Golden Royal Crest Plaque above gate arch
  const crestShield = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 1.65, 0.25)), goldMat);
  crestShield.position.set(0, 7.3, 2.02);
  gateGroup.add(crestShield);
  const crestInner = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.75, 1.3, 0.28)),
    track(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 })),
  );
  crestInner.position.set(0, 7.3, 2.04);
  gateGroup.add(crestInner);
  const crestCrown = new THREE.Mesh(track(new THREE.ConeGeometry(0.55, 0.6, 5)), goldMat);
  crestCrown.position.set(0, 7.35, 2.2);
  gateGroup.add(crestCrown);

  // Battlements on bridge
  for (let i = -2; i <= 2; i++) {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 1.0, 0.6)), stoneMat);
    m.position.set(i * 1.25, 10.15, 1.75);
    m.castShadow = true;
    gateGroup.add(m);
  }

  // Curtain Walls extending outward left and right with buttresses & walkway parapet
  const wallGeo = track(new THREE.BoxGeometry(28, 7.2, 2.4));
  const wallL = new THREE.Mesh(wallGeo, stoneMat);
  wallL.position.set(-19.5, 3.6, -0.4);
  wallL.castShadow = true;
  wallL.receiveShadow = true;
  gateGroup.add(wallL);
  const wallR = wallL.clone();
  wallR.position.x = 19.5;
  gateGroup.add(wallR);

  // Wall buttress pilasters & rear parapet
  const buttressGeo = track(new THREE.BoxGeometry(0.9, 7.0, 0.75));
  for (let i = 0; i < 6; i++) {
    const bx = 8.4 + i * 4.4;
    const bl = new THREE.Mesh(buttressGeo, darkStoneMat);
    bl.position.set(-bx, 3.5, 0.95);
    bl.castShadow = true;
    gateGroup.add(bl);
    const br = bl.clone();
    br.position.x = bx;
    gateGroup.add(br);
  }

  // Merlons along curtain walls (front & back parapet)
  const wallMerlonGeo = track(new THREE.BoxGeometry(1.0, 1.0, 0.6));
  for (let i = 0; i < 11; i++) {
    const mx = 7.6 + i * 2.2;
    const ml = new THREE.Mesh(wallMerlonGeo, darkStoneMat);
    ml.position.set(-mx, 7.7, 0.55);
    gateGroup.add(ml);
    const mr = ml.clone();
    mr.position.x = mx;
    gateGroup.add(mr);
  }

  // Dedicated Guard Watchtower (Menara Penjaga) overlooking the outer checkpoint
  const watchtower = new THREE.Group();
  watchtower.position.set(8.2, 0, 4.4);
  watchtower.rotation.y = -0.35;
  scene.add(watchtower);

  const wtPlinth = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 1.6, 3.8)), darkStoneMat);
  wtPlinth.position.y = 0.8;
  wtPlinth.castShadow = true;
  wtPlinth.receiveShadow = true;
  watchtower.add(wtPlinth);

  const wtShaft = new THREE.Mesh(track(new THREE.BoxGeometry(3.1, 6.2, 3.1)), stoneMat);
  wtShaft.position.y = 4.5;
  wtShaft.castShadow = true;
  wtShaft.receiveShadow = true;
  watchtower.add(wtShaft);

  // Timber lookout platform & corner posts
  const wtDeck = new THREE.Mesh(track(new THREE.BoxGeometry(4.1, 0.32, 4.1)), timberMat);
  wtDeck.position.y = 7.7;
  wtDeck.castShadow = true;
  watchtower.add(wtDeck);

  const wtPostGeo = track(new THREE.CylinderGeometry(0.11, 0.13, 2.3, 8));
  [
    [-1.7, -1.7],
    [1.7, -1.7],
    [-1.7, 1.7],
    [1.7, 1.7],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(wtPostGeo, timberMat);
    post.position.set(px, 8.95, pz);
    post.castShadow = true;
    watchtower.add(post);
  });

  // Guard tower parapet rails & roof
  const railGeo = track(new THREE.BoxGeometry(3.8, 0.55, 0.16));
  const railF = new THREE.Mesh(railGeo, timberMat);
  railF.position.set(0, 8.15, 1.85);
  watchtower.add(railF);
  const railS = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.55, 3.8)), timberMat);
  railS.position.set(-1.85, 8.15, 0);
  watchtower.add(railS);

  const wtRoof = new THREE.Mesh(track(new THREE.ConeGeometry(3.35, 2.8, 4)), roofMat);
  wtRoof.position.y = 11.4;
  wtRoof.rotation.y = Math.PI / 4;
  wtRoof.castShadow = true;
  watchtower.add(wtRoof);

  const wtLantern = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.48, 0.32)), windowGlowMat);
  wtLantern.position.set(-1.35, 8.6, 1.85);
  watchtower.add(wtLantern);

  const wtSlit = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 1.0, 0.18)), windowGlowMat);
  wtSlit.position.set(0, 5.2, 1.56);
  watchtower.add(wtSlit);

  // Animated Iron Portcullis (slides vertically!)
  const portcullis = new THREE.Group();
  portcullis.position.set(0, 0, 1.15);
  gateGroup.add(portcullis);

  const barGeoV = track(new THREE.CylinderGeometry(0.085, 0.085, 5.5, 8));
  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(barGeoV, ironMat);
    bar.position.set(i * 0.64, 2.85, 0);
    bar.castShadow = true;
    portcullis.add(bar);
    // Spikes at bottom
    const spike = new THREE.Mesh(track(new THREE.ConeGeometry(0.09, 0.32, 6)), ironMat);
    spike.position.set(i * 0.64, 0.05, 0);
    spike.rotation.x = Math.PI;
    portcullis.add(spike);
  }
  const barGeoH = track(new THREE.BoxGeometry(4.45, 0.16, 0.16));
  [1.2, 2.4, 3.6, 4.8].forEach((by) => {
    const hb = new THREE.Mesh(barGeoH, ironMat);
    hb.position.set(0, by, 0);
    hb.castShadow = true;
    portcullis.add(hb);
  });

  // 3. Distant Royal Citadel & Spires inside the kingdom walls
  const citadelGroup = new THREE.Group();
  citadelGroup.position.set(0, 0, -28);
  scene.add(citadelGroup);

  const keepBody = new THREE.Mesh(track(new THREE.BoxGeometry(16, 15, 11)), stoneMat);
  keepBody.position.set(0, 7.5, 0);
  keepBody.receiveShadow = true;
  citadelGroup.add(keepBody);

  const keepTowerSpecs = [
    { x: 0, y: 0, z: -2, r: 3.6, h: 24 },
    { x: -6.8, y: 0, z: 2.5, r: 2.2, h: 18 },
    { x: 6.8, y: 0, z: 2.5, r: 2.2, h: 18 },
    { x: -11, y: 0, z: -4, r: 2.0, h: 14 },
    { x: 11, y: 0, z: -4, r: 2.0, h: 14 },
  ];
  keepTowerSpecs.forEach((s) => {
    const cyl = new THREE.Mesh(track(new THREE.CylinderGeometry(s.r * 0.92, s.r, s.h, 12)), stoneMat);
    cyl.position.set(s.x, s.h / 2, s.z);
    citadelGroup.add(cyl);
    const roof = new THREE.Mesh(
      track(new THREE.ConeGeometry(s.r * 1.25, 6.2, 12)),
      roofMat,
    );
    roof.position.set(s.x, s.h + 3.0, s.z);
    citadelGroup.add(roof);
    const fin = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 8, 8)), goldMat);
    fin.position.set(s.x, s.h + 6.3, s.z);
    citadelGroup.add(fin);
    // Warm window lights
    const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 1.4, 0.25)), windowGlowMat);
    win.position.set(s.x, s.h * 0.72, s.z + s.r * 0.96);
    citadelGroup.add(win);
  });

  // Town buildings peeking left and right behind the wall
  const houseSpecs = [
    { x: -13.5, z: -13, w: 4.5, h: 5.5, d: 4.5 },
    { x: 13.5, z: -12, w: 5.0, h: 6.2, d: 4.8 },
    { x: -20, z: -16, w: 5.2, h: 5.0, d: 4.8 },
    { x: 21, z: -15, w: 4.8, h: 5.8, d: 4.5 },
  ];
  houseSpecs.forEach((h) => {
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(h.w, h.h, h.d)), stoneMat);
    box.position.set(h.x, h.h / 2, h.z);
    scene.add(box);
    const r = new THREE.Mesh(track(new THREE.ConeGeometry(h.w * 0.76, 3.2, 4)), roofMat);
    r.position.set(h.x, h.h + 1.55, h.z);
    r.rotation.y = Math.PI / 4;
    scene.add(r);
  });

  // 3B. Inner Kingdom Town Square, Market Stalls & Fountain (for the citizen crowd!)
  const plaza = new THREE.Mesh(track(new THREE.BoxGeometry(24, 0.06, 16)), roadMat);
  plaza.position.set(0, 0.0, -14.5);
  plaza.receiveShadow = true;
  scene.add(plaza);

  const addMarketStall = (x: number, z: number, rotY: number, awningColor: number) => {
    const stall = new THREE.Group();
    stall.position.set(x, 0, z);
    stall.rotation.y = rotY;
    scene.add(stall);

    const sPostGeo = track(new THREE.CylinderGeometry(0.07, 0.08, 2.35, 6));
    [
      [-1.1, -0.65],
      [1.1, -0.65],
      [-1.1, 0.65],
      [1.1, 0.65],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(sPostGeo, timberMat);
      p.position.set(px, 1.18, pz);
      p.castShadow = true;
      stall.add(p);
    });

    const counter = new THREE.Mesh(track(new THREE.BoxGeometry(2.35, 0.85, 0.85)), timberMat);
    counter.position.set(0, 0.42, 0.25);
    counter.castShadow = true;
    counter.receiveShadow = true;
    stall.add(counter);

    const awning = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.6, 0.14, 1.75)),
      track(new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.85 })),
    );
    awning.position.set(0, 2.38, 0.05);
    awning.rotation.x = 0.16;
    awning.castShadow = true;
    stall.add(awning);

    const crate = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.45, 0.5)), timberMat);
    crate.position.set(-0.65, 1.07, 0.25);
    stall.add(crate);
    const barrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.24, 0.24, 0.65, 10)),
      timberMat,
    );
    barrel.position.set(1.45, 0.32, 0.2);
    stall.add(barrel);
  };

  addMarketStall(-7.2, -11.5, 0.42, 0x9b2c2c);
  addMarketStall(7.2, -11.8, -0.45, 0x2b6cb0);

  // Town stone well/fountain in left-rear courtyard
  const wellGroup = new THREE.Group();
  wellGroup.position.set(-5.2, 0, -17.2);
  scene.add(wellGroup);
  const wellWall = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.15, 1.25, 0.85, 14)),
    darkStoneMat,
  );
  wellWall.position.y = 0.42;
  wellWall.castShadow = true;
  wellWall.receiveShadow = true;
  wellGroup.add(wellWall);
  const wellWater = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.92, 0.92, 0.1, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.15, metalness: 0.2 })),
  );
  wellWater.position.y = 0.65;
  wellGroup.add(wellWater);

  // 4. Fluttering Royal Banners (cloth wave animation)
  const banners: BannerHandle[] = [];
  const addBanner = (x: number, y: number, z: number, w: number, h: number, phase: number) => {
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, w + 0.5, 8)), goldMat);
    pole.position.set(x, y, z);
    pole.rotation.z = Math.PI / 2;
    scene.add(pole);

    const geo = track(new THREE.PlaneGeometry(w, h, 4, 8));
    geo.translate(0, -h / 2, 0);
    const mesh = new THREE.Mesh(geo, bannerMat);
    mesh.position.set(x, y - 0.05, z + 0.04);
    mesh.castShadow = true;
    scene.add(mesh);

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    banners.push({
      mesh,
      basePositions: new Float32Array(posAttr.array as Float32Array),
      phase,
    });
  };

  addBanner(-4.5, 8.2, 1.12, 1.45, 3.4, 0.0);
  addBanner(4.5, 8.2, 1.12, 1.45, 3.4, 1.5);
  addBanner(-10.5, 6.2, -0.5, 1.2, 2.8, 0.8);
  addBanner(10.5, 6.2, -0.5, 1.2, 2.8, 2.3);

  // 5. Guard Checkpoint Booth & Inspection Table (right side of road)
  const booth = new THREE.Group();
  booth.position.set(3.85, 0, 3.1);
  booth.rotation.y = -0.3;
  scene.add(booth);

  // Small stone guardhouse back shelter
  const postGeo = track(new THREE.CylinderGeometry(0.11, 0.13, 3.1, 8));
  [
    [-1.1, -1.1],
    [1.1, -1.1],
    [-1.1, 1.1],
    [1.1, 1.1],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(postGeo, timberMat);
    p.position.set(px, 1.55, pz);
    p.castShadow = true;
    booth.add(p);
  });
  const boothRoof = new THREE.Mesh(track(new THREE.ConeGeometry(2.05, 1.35, 4)), roofMat);
  boothRoof.position.set(0, 3.7, 0);
  boothRoof.rotation.y = Math.PI / 4;
  boothRoof.castShadow = true;
  booth.add(boothRoof);

  // Wooden inspection table
  const tableTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 0.12, 0.95)), timberMat);
  tableTop.position.set(-0.2, 1.02, 0.45);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  booth.add(tableTop);
  const legGeo = track(new THREE.BoxGeometry(0.12, 1.0, 0.12));
  [
    [-0.95, 0.1],
    [0.55, 0.1],
    [-0.95, 0.8],
    [0.55, 0.8],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, timberMat);
    leg.position.set(lx, 0.5, lz);
    booth.add(leg);
  });
  // Ledger scroll & royal seal wax on table
  const scroll = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.45, 0.03, 0.34)),
    track(new THREE.MeshStandardMaterial({ color: 0xefe3c8, roughness: 0.9 })),
  );
  scroll.position.set(-0.4, 1.1, 0.45);
  scroll.rotation.y = 0.18;
  booth.add(scroll);
  const waxSeal = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10)),
    track(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.4 })),
  );
  waxSeal.position.set(-0.28, 1.12, 0.52);
  booth.add(waxSeal);

  // Desk lantern
  const deskLantern = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.1, 0.24, 8)), windowGlowMat);
  deskLantern.position.set(0.32, 1.2, 0.45);
  booth.add(deskLantern);

  // 6. Working 3D Prison Wing (Left side, 4 cells clearly visible!)
  const prisonGroup = new THREE.Group();
  prisonGroup.position.set(-10.8, 0, 5.2);
  prisonGroup.rotation.y = 0.62;
  scene.add(prisonGroup);

  const prisonFloor = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 0.24, 4.0)), darkStoneMat);
  prisonFloor.position.y = 0.12;
  prisonFloor.receiveShadow = true;
  prisonGroup.add(prisonFloor);

  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 3.6, 0.45)), stoneMat);
  backWall.position.set(0, 1.9, -1.78);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  prisonGroup.add(backWall);

  const sideWallGeo = track(new THREE.BoxGeometry(0.38, 3.6, 4.0));
  const prisonRoof = new THREE.Mesh(track(new THREE.BoxGeometry(9.4, 0.42, 4.6)), darkStoneMat);
  prisonRoof.position.set(0, 3.85, 0);
  prisonRoof.castShadow = true;
  prisonGroup.add(prisonRoof);

  const prisonCells: PrisonCellSlot[] = [];
  const cellWidth = 2.05;

  for (let i = 0; i < 4; i++) {
    const cx = -3.1 + i * cellWidth;

    // Partition wall
    const part = new THREE.Mesh(sideWallGeo, stoneMat);
    part.position.set(cx - cellWidth / 2, 1.9, 0);
    part.castShadow = true;
    part.receiveShadow = true;
    prisonGroup.add(part);

    if (i === 3) {
      const endPart = new THREE.Mesh(sideWallGeo, stoneMat);
      endPart.position.set(cx + cellWidth / 2, 1.9, 0);
      endPart.castShadow = true;
      prisonGroup.add(endPart);
    }

    // Wooden prisoner bench inside cell
    const bench = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.1, 0.45)), timberMat);
    bench.position.set(cx, 0.56, -1.1);
    prisonGroup.add(bench);

    // Front iron bars + hinged door pivot
    const doorPivot = new THREE.Group();
    doorPivot.position.set(cx - 0.85, 0.24, 1.72);
    prisonGroup.add(doorPivot);

    const doorBarGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 3.35, 6));
    for (let b = 0; b < 5; b++) {
      const bar = new THREE.Mesh(doorBarGeo, ironMat);
      bar.position.set(0.18 + b * 0.34, 1.68, 0);
      bar.castShadow = true;
      doorPivot.add(bar);
    }
    const crossBarGeo = track(new THREE.BoxGeometry(1.72, 0.09, 0.09));
    [0.55, 1.7, 2.9].forEach((hy) => {
      const cb = new THREE.Mesh(crossBarGeo, ironMat);
      cb.position.set(0.86, hy, 0);
      doorPivot.add(cb);
    });

    // World-space center of this cell for placing imprisoned NPCs
    const localCenter = new THREE.Vector3(cx, 0.24, 0.2);
    localCenter.applyAxisAngle(new THREE.Vector3(0, 1, 0), prisonGroup.rotation.y);
    localCenter.add(prisonGroup.position);

    prisonCells.push({
      index: i,
      center: localCenter,
      doorPivot,
      doorOpen: false,
    });
  }

  // Hanging lantern beam on prison roof
  const pSignBeam = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.38, 0.16)), timberMat);
  pSignBeam.position.set(0, 4.3, 1.95);
  prisonGroup.add(pSignBeam);
  const prisonLanternMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.28, 0.42, 0.28)),
    windowGlowMat,
  );
  prisonLanternMesh.position.set(0, 3.25, 2.15);
  prisonGroup.add(prisonLanternMesh);

  // 7. Flickering Torches & Braziers (capped point lights for performance)
  const torches: TorchHandle[] = [];
  const flameGeo = track(new THREE.ConeGeometry(0.2, 0.56, 7));
  const flameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffa62b,
    }),
  );

  const addTorch = (x: number, y: number, z: number, withLight: boolean, phase: number) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, y, z);

    const stand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.14, 1.45, 8)), ironMat);
    stand.position.y = -0.72;
    stand.castShadow = true;
    tGroup.add(stand);

    const bowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.12, 0.24, 8)), ironMat);
    bowl.position.y = 0.08;
    tGroup.add(bowl);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = 0.4;
    tGroup.add(flame);

    let light: THREE.PointLight | undefined;
    if (withLight) {
      light = new THREE.PointLight(0xff9b38, 8.5, 14, 1.6);
      light.position.set(0, 0.65, 0);
      tGroup.add(light);
    }

    scene.add(tGroup);
    torches.push({ flame, light, baseY: 0.4, phase });
  };

  addTorch(-2.7, 1.5, 1.9, true, 0.2);
  addTorch(2.7, 1.5, 1.9, true, 1.7);
  addTorch(-3.3, 1.4, 8.4, false, 2.9);
  addTorch(3.3, 1.4, 8.4, false, 4.1);
  addTorch(-7.4, 1.6, 8.2, !isSoftwareGl, 0.9);

  // 8. Surrounding Natural Landscape: Mountains & Instanced Stylized Trees
  const mountainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      roughness: 0.96,
      metalness: 0.02,
    }),
  );
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const dist = 62 + (i % 3) * 14;
    const r = 16 + (i % 4) * 5;
    const h = 18 + (i % 5) * 7;
    const m = new THREE.Mesh(track(new THREE.ConeGeometry(r, h, 7)), mountainMat);
    m.position.set(Math.cos(angle) * dist, h / 2 - 2, Math.sin(angle) * dist - 10);
    m.rotation.y = angle;
    scene.add(m);
  }

  // Instanced Pine Trees around outer bailey & meadow (no boxing void!)
  const treePositions: { x: number; z: number; s: number }[] = [
    { x: -16.5, z: 10.5, s: 1.1 },
    { x: -18.5, z: 15.0, s: 1.25 },
    { x: -14.2, z: 18.2, s: 0.95 },
    { x: -22.0, z: 6.5, s: 1.3 },
    { x: 10.5, z: 7.5, s: 1.1 },
    { x: 13.8, z: 11.2, s: 1.28 },
    { x: 9.8, z: 14.5, s: 0.92 },
    { x: 16.5, z: 16.0, s: 1.22 },
    { x: 20.5, z: 8.5, s: 1.15 },
    { x: -9.5, z: 16.5, s: 1.0 },
    { x: -24.5, z: 13.5, s: 1.35 },
    { x: 24.5, z: 13.5, s: 1.18 },
    { x: -26, z: 22, s: 1.3 },
    { x: 26, z: 22, s: 1.25 },
    { x: -11, z: 24, s: 1.05 },
    { x: 11, z: 24, s: 1.08 },
    { x: -30, z: 5, s: 1.3 },
    { x: 30, z: 5, s: 1.22 },
    { x: -6.5, z: 22, s: 0.95 },
    { x: 6.8, z: 21, s: 1.02 },
    { x: -17, z: -26, s: 1.3 },
    { x: 18, z: -26, s: 1.2 },
    { x: -25, z: -20, s: 1.1 },
    { x: 25, z: -20, s: 1.15 },
  ];

  const trunkGeo = track(new THREE.CylinderGeometry(0.24, 0.34, 2.0, 7));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x4a3425, roughness: 0.92 }));
  const canopyGeo = track(new THREE.ConeGeometry(1.55, 4.2, 8));
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x2f5335, roughness: 0.88 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();

  treePositions.forEach((tp, idx) => {
    dummy.position.set(tp.x, 1.0 * tp.s, tp.z);
    dummy.scale.setScalar(tp.s);
    dummy.rotation.set(0, idx * 1.1, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tp.x, 3.6 * tp.s, tp.z);
    dummy.updateMatrix();
    canopies.setMatrixAt(idx, dummy.matrix);
    cColor.setHSL(0.32 + (idx % 5) * 0.015, 0.34, 0.24 + (idx % 4) * 0.03);
    canopies.setColorAt(idx, cColor);
  });
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.castShadow = true;
  canopies.castShadow = true;
  scene.add(trunks);
  scene.add(canopies);

  // Subtle decorative fence posts along outer approach road
  const fencePostGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 1.15, 6));
  for (let z = 9; z <= 19; z += 3.2) {
    const fl = new THREE.Mesh(fencePostGeo, timberMat);
    fl.position.set(-4.4, 0.55, z);
    fl.castShadow = true;
    scene.add(fl);
    const fr = fl.clone();
    fr.position.x = 4.4;
    scene.add(fr);
  }

  // 9. Sky Backdrop Dome (matches fog smoothly)
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x1b2038,
      side: THREE.BackSide,
      fog: false,
    }),
  );
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(155, 24, 16)), skyMat);
  scene.add(skyDome);

  // 10. Balanced 3-Point Warm/Cool Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0x8aa8d8, 0x3b3126, 0.85);
  hemiLight.position.set(0, 40, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe0b2, 2.2);
  sunLight.position.set(16, 22, 18);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 70;
  const d = 22;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0x7ca2e8, 0.65);
  rimLight.position.set(-14, 14, -18);
  scene.add(rimLight);

  // Smoothly interpolated atmosphere state (daylight, dusk, heavy fog, moonlit night)
  interface AtmosphereTarget {
    skyColor: THREE.Color;
    fogColor: THREE.Color;
    fogDensity: number;
    sunColor: THREE.Color;
    sunIntensity: number;
    sunPos: THREE.Vector3;
    hemiSkyColor: THREE.Color;
    hemiGroundColor: THREE.Color;
    hemiIntensity: number;
    windowEmissive: number;
    torchMult: number;
    windMult: number;
  }

  const makeTarget = (
    skyHex: number,
    fogHex: number,
    fogDensity: number,
    sunHex: number,
    sunIntensity: number,
    sunPos: [number, number, number],
    hemiSkyHex: number,
    hemiGroundHex: number,
    hemiIntensity: number,
    windowEmissive: number,
    torchMult: number,
    windMult: number,
  ): AtmosphereTarget => ({
    skyColor: new THREE.Color(skyHex),
    fogColor: new THREE.Color(fogHex),
    fogDensity,
    sunColor: new THREE.Color(sunHex),
    sunIntensity,
    sunPos: new THREE.Vector3(...sunPos),
    hemiSkyColor: new THREE.Color(hemiSkyHex),
    hemiGroundColor: new THREE.Color(hemiGroundHex),
    hemiIntensity,
    windowEmissive,
    torchMult,
    windMult,
  });

  const ATMOSPHERE_PRESETS: Record<'default' | KingdomEventId, AtmosphereTarget> = {
    default: makeTarget(0x88b3dc, 0x88b3dc, 0.0095, 0xffeacc, 2.45, [18, 26, 16], 0xcbe2fa, 0x4f4332, 1.0, 0.85, 1.0, 1.0),
    inspeksi_raja: makeTarget(0x92bee6, 0x92bee6, 0.0082, 0xfff1d6, 2.68, [16, 28, 16], 0xd6ebff, 0x544836, 1.08, 0.8, 1.0, 1.32),
    kabut_tebal: makeTarget(0x98a7b5, 0xa2b0bd, 0.036, 0xd8e0e8, 1.48, [12, 20, 18], 0xb8c5d1, 0x44494f, 0.92, 1.45, 1.35, 1.2),
    festival_kerajaan: makeTarget(0xd6966b, 0xdfa379, 0.0108, 0xffbf75, 2.35, [22, 16, 18], 0xffcf9e, 0x573f2c, 0.98, 1.45, 1.35, 1.48),
    serangan_bandit: makeTarget(0x4b556b, 0x505a70, 0.0165, 0xd9a886, 1.52, [-16, 16, 20], 0x7382a3, 0x2f2b33, 0.78, 1.6, 1.45, 1.75),
    kunjungan_pedagang_kaya: makeTarget(0x8dc2eb, 0x94c6ec, 0.0085, 0xfff0cc, 2.58, [20, 25, 14], 0xd6ecff, 0x594933, 1.05, 0.9, 1.05, 1.15),
    malam_tanpa_bulan: makeTarget(0x161d36, 0x1a223d, 0.0155, 0x8aa8e8, 0.72, [-18, 24, -14], 0x3b4d7a, 0x1a1722, 0.64, 2.15, 1.75, 1.1),
  };

  let targetAtmo: AtmosphereTarget = ATMOSPHERE_PRESETS.default;
  let targetFogDensityOverride: number | null = null;
  let currentTorchMult = 1.0;
  let currentEventWindMult = 1.0;

  const skyBg = new THREE.Color(0x88b3dc);
  scene.background = skyBg;
  const fogExp = new THREE.FogExp2(0x88b3dc, 0.0095);
  scene.fog = fogExp;
  skyMat.color.copy(skyBg);
  sunLight.color.setHex(0xffeacc);
  sunLight.intensity = 2.45;
  sunLight.position.set(18, 26, 16);
  hemiLight.color.setHex(0xcbe2fa);
  hemiLight.groundColor.setHex(0x4f4332);
  hemiLight.intensity = 1.0;
  windowGlowMat.emissiveIntensity = 0.85;

  let currentGateOpen = 0;

  const update = (
    time: number,
    dt: number,
    gateOpenTarget: number,
    windBoost = 1,
  ) => {
    // Smooth atmosphere interpolation (fog density, sky, daylight/dusk/night)
    const desiredFog = targetFogDensityOverride ?? targetAtmo.fogDensity;
    fogExp.density = THREE.MathUtils.damp(fogExp.density, desiredFog, 1.8, dt);

    const colorStep = Math.min(1, 1 - Math.exp(-1.9 * dt));
    skyBg.lerp(targetAtmo.skyColor, colorStep);
    skyMat.color.copy(skyBg);
    fogExp.color.lerp(targetAtmo.fogColor, colorStep);
    sunLight.color.lerp(targetAtmo.sunColor, colorStep);
    sunLight.position.lerp(targetAtmo.sunPos, colorStep);
    sunLight.intensity = THREE.MathUtils.damp(sunLight.intensity, targetAtmo.sunIntensity, 2.0, dt);
    hemiLight.color.lerp(targetAtmo.hemiSkyColor, colorStep);
    hemiLight.groundColor.lerp(targetAtmo.hemiGroundColor, colorStep);
    hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, targetAtmo.hemiIntensity, 2.0, dt);
    windowGlowMat.emissiveIntensity = THREE.MathUtils.damp(
      windowGlowMat.emissiveIntensity,
      targetAtmo.windowEmissive,
      2.0,
      dt,
    );
    currentTorchMult = THREE.MathUtils.damp(currentTorchMult, targetAtmo.torchMult, 2.0, dt);
    currentEventWindMult = THREE.MathUtils.damp(currentEventWindMult, targetAtmo.windMult, 2.2, dt);

    // Smooth iron portcullis raise/lower
    currentGateOpen = THREE.MathUtils.damp(currentGateOpen, gateOpenTarget, 3.8, dt);
    portcullis.position.y = currentGateOpen * 4.35;

    // Hinged prison cell doors
    for (const cell of prisonCells) {
      const targetRotY = cell.doorOpen ? -Math.PI * 0.52 : 0;
      cell.doorPivot.rotation.y = THREE.MathUtils.damp(
        cell.doorPivot.rotation.y,
        targetRotY,
        6,
        dt,
      );
    }

    // Flickering flames & warm point lights
    for (const t of torches) {
      const flick =
        1 +
        Math.sin(time * 9.5 + t.phase) * 0.14 +
        Math.sin(time * 17.3 + t.phase * 2) * 0.08;
      t.flame.scale.set(
        (0.9 + flick * 0.12) * Math.min(1.3, 0.85 + currentTorchMult * 0.15),
        flick * Math.min(1.35, 0.85 + currentTorchMult * 0.18),
        (0.9 + flick * 0.12) * Math.min(1.3, 0.85 + currentTorchMult * 0.15),
      );
      t.flame.position.y = t.baseY + (flick - 1) * 0.12;
      if (t.light) {
        t.light.intensity = 7.5 * flick * currentTorchMult;
      }
    }

    // Fluttering royal banners in wind (boosted during Like streaks / events)
    const combinedWind = Math.max(windBoost, currentEventWindMult);
    const speedMult = 3.4 * Math.min(2.4, Math.max(1, combinedWind));
    const ampMult = 0.22 * Math.min(2.1, Math.max(1, combinedWind));
    for (const b of banners) {
      const posAttr = b.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = b.basePositions;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const weight = Math.min(1, Math.abs(by) / 3.0);
        arr[i * 3 + 2] =
          base[i * 3 + 2] +
          Math.sin(time * speedMult + b.phase + by * 1.4 + bx * 0.6) * ampMult * weight;
      }
      posAttr.needsUpdate = true;
      b.mesh.geometry.computeVertexNormals();
    }
  };

  const setFogDensity = (density: number) => {
    targetFogDensityOverride = Number.isFinite(density) ? Math.max(0.002, density) : null;
  };

  const setAtmosphereEvent = (eventId: KingdomEventId | null, lowQuality = false) => {
    targetFogDensityOverride = null;
    const preset = eventId ? ATMOSPHERE_PRESETS[eventId] : ATMOSPHERE_PRESETS.default;
    if (lowQuality && eventId === 'kabut_tebal') {
      targetAtmo = {
        ...preset,
        fogDensity: 0.024,
      };
    } else {
      targetAtmo = preset;
    }
  };

  return {
    portcullis,
    prisonCells,
    torches,
    banners,
    sunLight,
    hemiLight,
    rimLight,
    windowMaterials,
    skyMat,
    update,
    setFogDensity,
    setAtmosphereEvent,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
