import * as THREE from 'three';
import { GuardAnimState, NPCAnimState, NPCAppearance } from './types';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape?: THREE.Mesh;
  weapon?: THREE.Group;
  shadowPlane: THREE.Mesh;
  headWorldHeight: number;
}

export function createContactShadow(texture: THREE.Texture, radius = 0.78): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

/**
 * Multi-part armored Royal Gatekeeper knight with crested plumed helm,
 * pauldrons, royal crimson cape, tabard, greaves, shield trim, and halberd.
 */
export function createRoyalGuardRig(
  shadowTexture: THREE.Texture,
  isOfficer = false,
): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.92;
  root.add(body);

  const armorSteel = new THREE.MeshStandardMaterial({
    color: isOfficer ? 0x6b7280 : 0x9ca3af,
    metalness: 0.85,
    roughness: 0.28,
  });
  const darkIron = new THREE.MeshStandardMaterial({
    color: 0x30343c,
    metalness: 0.75,
    roughness: 0.45,
  });
  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xe5a93c,
    metalness: 0.9,
    roughness: 0.22,
  });
  const royalCloth = new THREE.MeshStandardMaterial({
    color: isOfficer ? 0x1e3a5f : 0x8b1e24,
    metalness: 0.05,
    roughness: 0.85,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2619,
    metalness: 0.05,
    roughness: 0.78,
  });

  // Cuirass (primary torso)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.78, 10), armorSteel);
  torso.position.y = 0.36;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Chest gold band / tabard emblem
  const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.86, 0.44), royalCloth);
  tabard.position.set(0, 0.14, 0.02);
  tabard.castShadow = true;
  body.add(tabard);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12), leatherMat);
  belt.position.y = 0.05;
  body.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), goldTrim);
  buckle.position.set(0, 0.05, 0.26);
  body.add(buckle);

  // Pauldrons (shoulders)
  const pauldronGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const pLeft = new THREE.Mesh(pauldronGeo, armorSteel);
  pLeft.scale.set(1.1, 0.8, 1.0);
  pLeft.position.set(-0.37, 0.68, 0);
  pLeft.castShadow = true;
  body.add(pLeft);
  const pRight = pLeft.clone();
  pRight.position.x = 0.37;
  body.add(pRight);

  // Gold shoulder rims
  const rimGeo = new THREE.TorusGeometry(0.14, 0.025, 8, 14);
  const rLeft = new THREE.Mesh(rimGeo, goldTrim);
  rLeft.position.set(-0.37, 0.62, 0);
  rLeft.rotation.x = Math.PI / 2;
  body.add(rLeft);
  const rRight = rLeft.clone();
  rRight.position.x = 0.37;
  body.add(rRight);

  // Royal flowing cape
  const capeGeo = new THREE.BoxGeometry(0.62, 1.12, 0.05);
  capeGeo.translate(0, -0.56, 0);
  const cape = new THREE.Mesh(capeGeo, royalCloth);
  cape.position.set(0, 0.68, -0.26);
  cape.rotation.x = 0.14;
  cape.castShadow = true;
  body.add(cape);

  // Head & Crested Helm
  const head = new THREE.Group();
  head.position.set(0, 0.86, 0);
  body.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.18, 10), darkIron);
  neck.position.y = 0.04;
  head.add(neck);

  const helmDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), armorSteel);
  helmDome.position.y = 0.28;
  helmDome.scale.set(0.95, 1.08, 1.0);
  helmDome.castShadow = true;
  head.add(helmDome);

  // Visor plate with glowing/dark slit
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.22), darkIron);
  visor.position.set(0, 0.24, 0.16);
  head.add(visor);

  const visorBar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.06), goldTrim);
  visorBar.position.set(0, 0.29, 0.26);
  head.add(visorBar);

  // Plume crest (only main Gatekeeper has tall golden-crimson plume)
  const crestBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.34), goldTrim);
  crestBase.position.set(0, 0.52, -0.02);
  head.add(crestBase);

  const plume = new THREE.Mesh(
    new THREE.ConeGeometry(isOfficer ? 0.08 : 0.11, isOfficer ? 0.28 : 0.42, 8),
    royalCloth,
  );
  plume.position.set(0, 0.58, -0.14);
  plume.rotation.x = -Math.PI * 0.42;
  plume.castShadow = true;
  head.add(plume);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.39, 0.64, 0);
  body.add(leftArm);
  const armGeo = new THREE.CylinderGeometry(0.095, 0.08, 0.6, 8);
  const lArmMesh = new THREE.Mesh(armGeo, armorSteel);
  lArmMesh.position.y = -0.28;
  lArmMesh.castShadow = true;
  leftArm.add(lArmMesh);
  const lGauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), darkIron);
  lGauntlet.position.y = -0.58;
  leftArm.add(lGauntlet);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.39, 0.64, 0);
  body.add(rightArm);
  const rArmMesh = new THREE.Mesh(armGeo, armorSteel);
  rArmMesh.position.y = -0.28;
  rArmMesh.castShadow = true;
  rightArm.add(rArmMesh);
  const rGauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), darkIron);
  rGauntlet.position.y = -0.58;
  rightArm.add(rGauntlet);

  // Decorative Royal Halberd in right hand
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.54, 0.08);
  weapon.rotation.x = Math.PI * 0.08;
  rightArm.add(weapon);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 2.35, 8), leatherMat);
  shaft.position.y = 0.7;
  shaft.castShadow = true;
  weapon.add(shaft);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.14, 8), goldTrim);
  collar.position.y = 1.62;
  weapon.add(collar);

  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.42, 4), armorSteel);
  spearTip.position.y = 1.98;
  spearTip.castShadow = true;
  weapon.add(spearTip);

  const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.03), armorSteel);
  axeBlade.position.set(0.14, 1.68, 0);
  axeBlade.castShadow = true;
  weapon.add(axeBlade);

  // Shield on left arm for main Gatekeeper
  if (!isOfficer) {
    const shield = new THREE.Group();
    shield.position.set(-0.1, -0.34, 0.14);
    shield.rotation.y = -0.3;
    leftArm.add(shield);

    const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.06), royalCloth);
    sBody.castShadow = true;
    shield.add(sBody);
    const sBorder = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.04), goldTrim);
    sBorder.position.z = -0.02;
    shield.add(sBorder);
    const sBoss = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), goldTrim);
    sBoss.position.z = 0.03;
    sBoss.scale.set(1, 1, 0.5);
    shield.add(sBoss);
  }

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.92, 0);
  root.add(leftLeg);
  const legGeo = new THREE.CylinderGeometry(0.105, 0.09, 0.78, 8);
  const lLegMesh = new THREE.Mesh(legGeo, darkIron);
  lLegMesh.position.y = -0.4;
  lLegMesh.castShadow = true;
  leftLeg.add(lLegMesh);
  const bootGeo = new THREE.BoxGeometry(0.18, 0.16, 0.28);
  const lBoot = new THREE.Mesh(bootGeo, armorSteel);
  lBoot.position.set(0, -0.84, 0.05);
  leftLeg.add(lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.92, 0);
  root.add(rightLeg);
  const rLegMesh = new THREE.Mesh(legGeo, darkIron);
  rLegMesh.position.y = -0.4;
  rLegMesh.castShadow = true;
  rightLeg.add(rLegMesh);
  const rBoot = new THREE.Mesh(bootGeo, armorSteel);
  rBoot.position.set(0, -0.84, 0.05);
  rightLeg.add(rBoot);

  const shadowPlane = createContactShadow(shadowTexture, 0.85);
  root.add(shadowPlane);

  root.scale.setScalar(isOfficer ? 0.98 : 1.06);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    weapon,
    shadowPlane,
    headWorldHeight: isOfficer ? 2.15 : 2.35,
  };
}

/**
 * Multi-part stylized medieval stranger NPC with NO class/profession giveaway.
 * Looks mysterious and varied using cloak, tunic, pack, and neutral traveler headgear.
 */
export function createStrangerNpcRig(
  appearance: NPCAppearance,
  shadowTexture: THREE.Texture,
): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.84;
  root.add(body);

  const cloakMat = new THREE.MeshStandardMaterial({
    color: appearance.cloakColor,
    roughness: 0.9,
    metalness: 0.04,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: appearance.tunicColor,
    roughness: 0.85,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: appearance.skinColor,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: appearance.hairColor,
    roughness: 0.82,
    metalness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: appearance.accentColor,
    roughness: 0.55,
    metalness: 0.25,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x35251a,
    roughness: 0.82,
    metalness: 0.05,
  });

  // Torso tunic
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.72, 10), tunicMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Traveler cloak shoulders
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.39, 0.28, 10), cloakMat);
  mantle.position.y = 0.56;
  mantle.castShadow = true;
  body.add(mantle);

  // Cape flap
  const capeGeo = new THREE.BoxGeometry(0.54, 0.9, 0.05);
  capeGeo.translate(0, -0.45, 0);
  const cape = new THREE.Mesh(capeGeo, cloakMat);
  cape.position.set(0, 0.62, -0.22);
  cape.rotation.x = 0.1;
  cape.castShadow = true;
  body.add(cape);

  // Waist belt & small mysterious pouch
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.08, 10), bootMat);
  belt.position.y = 0.06;
  body.add(belt);
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.1), accentMat);
  pouch.position.set(0.24, 0.02, 0.12);
  body.add(pouch);

  // Small traveler satchel/pack on back
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.18), bootMat);
  pack.position.set(0, 0.36, -0.26);
  pack.castShadow = true;
  body.add(pack);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  skull.position.y = 0.24;
  skull.castShadow = true;
  head.add(skull);

  // Expressive eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1512 });
  const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
  lEye.position.set(-0.07, 0.25, 0.185);
  head.add(lEye);
  const rEye = lEye.clone();
  rEye.position.x = 0.07;
  head.add(rEye);

  // Hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.215, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.position.set(0, 0.26, -0.02);
  head.add(hair);

  // Neutral headgear variations (no class signaling!)
  if (appearance.hatStyle === 'hood') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.255, 12, 10), cloakMat);
    hood.position.set(0, 0.28, -0.04);
    hood.scale.set(1.02, 1.08, 1.12);
    head.add(hood);
  } else if (appearance.hatStyle === 'brim') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 14), cloakMat);
    brim.position.y = 0.4;
    brim.castShadow = true;
    head.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 12), cloakMat);
    crown.position.y = 0.49;
    head.add(crown);
  } else if (appearance.hatStyle === 'cap') {
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.28, 10), accentMat);
    cap.position.set(0, 0.48, -0.03);
    cap.rotation.x = -0.15;
    head.add(cap);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.33, 0.56, 0);
  body.add(leftArm);
  const armGeo = new THREE.CylinderGeometry(0.075, 0.068, 0.54, 8);
  const lArm = new THREE.Mesh(armGeo, tunicMat);
  lArm.position.y = -0.26;
  lArm.castShadow = true;
  leftArm.add(lArm);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), skinMat);
  lHand.position.y = -0.54;
  leftArm.add(lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.33, 0.56, 0);
  body.add(rightArm);
  const rArm = new THREE.Mesh(armGeo, tunicMat);
  rArm.position.y = -0.26;
  rArm.castShadow = true;
  rightArm.add(rArm);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), skinMat);
  rHand.position.y = -0.54;
  rightArm.add(rHand);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.12, 0.84, 0);
  root.add(leftLeg);
  const legGeo = new THREE.CylinderGeometry(0.088, 0.075, 0.72, 8);
  const lLeg = new THREE.Mesh(legGeo, cloakMat);
  lLeg.position.y = -0.36;
  lLeg.castShadow = true;
  leftLeg.add(lLeg);
  const bootGeo = new THREE.BoxGeometry(0.15, 0.14, 0.24);
  const lBoot = new THREE.Mesh(bootGeo, bootMat);
  lBoot.position.set(0, -0.77, 0.04);
  leftLeg.add(lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.12, 0.84, 0);
  root.add(rightLeg);
  const rLeg = new THREE.Mesh(legGeo, cloakMat);
  rLeg.position.y = -0.36;
  rLeg.castShadow = true;
  rightLeg.add(rLeg);
  const rBoot = new THREE.Mesh(bootGeo, bootMat);
  rBoot.position.set(0, -0.77, 0.04);
  rightLeg.add(rBoot);

  const shadowPlane = createContactShadow(shadowTexture, 0.68);
  root.add(shadowPlane);

  root.scale.setScalar(appearance.heightScale);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    shadowPlane,
    headWorldHeight: 2.08 * appearance.heightScale,
  };
}

export function animateGuardRig(
  rig: CharacterRig,
  state: GuardAnimState,
  time: number,
  dt: number,
) {
  const k = Math.min(1, dt * 10);
  let targetBodyY = 0.92 + Math.sin(time * 2.2) * 0.025;
  let targetBodyRotX = 0;
  let targetHeadX = 0;
  let targetHeadY = Math.sin(time * 0.9) * 0.08;
  let targetLArmX = 0.08;
  let targetLArmZ = 0.14;
  let targetRArmX = -0.22;
  let targetRArmZ = -0.14;

  switch (state) {
    case 'talking':
      targetLArmX = -0.35 + Math.sin(time * 6) * 0.18;
      targetLArmZ = 0.25;
      targetHeadX = Math.sin(time * 5) * 0.08;
      break;
    case 'questioning':
      targetHeadY = Math.sin(time * 2.2) * 0.16;
      targetLArmX = -0.75 + Math.sin(time * 3) * 0.08;
      targetLArmZ = 0.2;
      break;
    case 'pointing':
      targetLArmX = -1.35 + Math.sin(time * 4) * 0.06;
      targetLArmZ = 0.12;
      targetBodyRotX = 0.06;
      break;
    case 'approving':
      targetLArmX = -1.2;
      targetLArmZ = 0.55 + Math.sin(time * 5) * 0.1;
      targetRArmX = -0.6;
      targetHeadX = 0.12 + Math.sin(time * 4) * 0.06;
      break;
    case 'rejecting':
      // Thrust halberd forward comically to launch the rejected visitor!
      targetRArmX = -1.35 + Math.sin(time * 12) * 0.18;
      targetLArmX = -1.1;
      targetBodyRotX = 0.16;
      break;
    case 'arresting':
      targetRArmX = -1.55;
      targetRArmZ = -0.3;
      targetLArmX = -1.0;
      targetBodyRotX = 0.1;
      break;
    case 'angry':
      targetBodyY = 0.92 + Math.abs(Math.sin(time * 8)) * 0.05;
      targetHeadX = -0.06;
      targetLArmX = -0.8;
      targetRArmX = -0.5 + Math.sin(time * 10) * 0.12;
      break;
    default:
      break;
  }

  rig.body.position.y = THREE.MathUtils.lerp(rig.body.position.y, targetBodyY, k);
  rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, targetBodyRotX, k);
  rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, targetHeadX, k);
  rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, targetHeadY, k);
  rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, targetLArmX, k);
  rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, targetLArmZ, k);
  rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, targetRArmX, k);
  rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, targetRArmZ, k);

  if (rig.cape) {
    rig.cape.rotation.x = 0.15 + Math.sin(time * 3.1) * 0.07;
  }
}

export function animateNpcRig(
  rig: CharacterRig,
  state: NPCAnimState,
  time: number,
  dt: number,
) {
  const k = Math.min(1, dt * 10);
  let targetBodyY = 0.84 + Math.sin(time * 2.5) * 0.02;
  let targetBodyZ = 0;
  let targetHeadX = 0;
  let targetHeadY = Math.sin(time * 1.1) * 0.07;
  let targetLArmX = 0.05;
  let targetRArmX = 0.05;
  let targetLLegX = 0;
  let targetRLegX = 0;

  if (state === 'walking' || state === 'entering_city' || state === 'arrested') {
    const stride = state === 'arrested' ? 6.5 : 8.5;
    targetBodyY = 0.84 + Math.abs(Math.sin(time * stride)) * 0.08;
    targetLLegX = Math.sin(time * stride) * 0.58;
    targetRLegX = -Math.sin(time * stride) * 0.58;
    targetLArmX = state === 'arrested' ? -0.55 : -Math.sin(time * stride) * 0.45;
    targetRArmX = state === 'arrested' ? -0.55 : Math.sin(time * stride) * 0.45;
  } else if (state === 'talking') {
    targetLArmX = -0.35 + Math.sin(time * 7) * 0.2;
    targetRArmX = -0.3 + Math.cos(time * 6) * 0.16;
    targetHeadX = Math.sin(time * 5.5) * 0.08;
  } else if (state === 'nervous') {
    targetBodyZ = Math.sin(time * 18) * 0.03;
    targetHeadY = Math.sin(time * 6) * 0.18;
    targetLArmX = -0.5;
    targetRArmX = -0.5;
  } else if (state === 'angry') {
    targetBodyY = 0.84 + Math.abs(Math.sin(time * 9)) * 0.05;
    targetLArmX = -1.2 + Math.sin(time * 11) * 0.2;
    targetRArmX = -1.2 - Math.sin(time * 11) * 0.2;
  } else if (state === 'happy') {
    targetBodyY = 0.84 + Math.abs(Math.sin(time * 7.5)) * 0.14;
    targetLArmX = -2.4 + Math.sin(time * 7.5) * 0.2;
    targetRArmX = -2.4 - Math.sin(time * 7.5) * 0.2;
  } else if (state === 'imprisoned') {
    targetHeadX = 0.22 + Math.sin(time * 1.4) * 0.06;
    targetLArmX = -0.8;
    targetRArmX = -0.8;
    targetBodyY = 0.82 + Math.sin(time * 1.8) * 0.015;
  } else if (state === 'rejected') {
    targetLArmX = -2.6;
    targetRArmX = -2.6;
    targetLLegX = 0.7;
    targetRLegX = -0.7;
  }

  rig.body.position.y = THREE.MathUtils.lerp(rig.body.position.y, targetBodyY, k);
  rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, targetBodyZ, k);
  rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, targetHeadX, k);
  rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, targetHeadY, k);
  rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, targetLArmX, k);
  rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, targetRArmX, k);
  rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, targetLLegX, k);
  rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, targetRLegX, k);

  if (rig.cape) {
    rig.cape.rotation.x =
      state === 'walking' || state === 'entering_city'
        ? 0.28 + Math.sin(time * 8) * 0.1
        : 0.12 + Math.sin(time * 2.8) * 0.05;
  }
}

export function disposeCharacterRig(rig: CharacterRig) {
  rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}
