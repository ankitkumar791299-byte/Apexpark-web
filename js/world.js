(function () {
  "use strict";

  const { makeStaticOBB, VEHICLE_SPEC } = window.ApexPhysics;
  const T = window.ApexTextures;

  const PARKING_MISSIONS = [
    {
      id: "straight",
      index: 1,
      title: "Straight Pull-In",
      spawn: { x: -2.4, z: -2.0, yaw: 0, gear: "D" },
      bay: { x: -2.4, z: 26.5, width: 3.1, length: 5.5, yaw: 0 },
      allowReverseYaw: false,
      angleTolDeg: 10,
      posTolX: 0.65,
      posTolZ: 0.88,
      reward: 35,
      hint: "Drive straight through the cones & stop inside P",
      npcCars: [
        { x: -6.1, z: 26.5, yaw: 0, color: 0x2563eb, style: "sedan" },
        { x: 1.3, z: 26.5, yaw: 0, color: 0xfacc15, style: "taxi" },
        { x: -13.5, z: 10.0, yaw: 0, color: 0xf8fafc, style: "suv" }
      ],
      cones: [
        { x: -4.4, z: 10.5 }, { x: -0.4, z: 10.5 },
        { x: -4.3, z: 18.0 }, { x: -0.5, z: 18.0 },
        { x: -4.2, z: 23.0 }, { x: -0.6, z: 23.0 }
      ]
    },
    {
      id: "perp_reverse",
      index: 2,
      title: "Perpendicular Reverse",
      spawn: { x: -1.6, z: 10.5, yaw: 0, gear: "D" },
      bay: { x: -10.8, z: 24.0, width: 3.2, length: 5.6, yaw: Math.PI / 2 },
      allowReverseYaw: false,
      angleTolDeg: 11,
      posTolX: 0.80,
      posTolZ: 0.70,
      reward: 55,
      hint: "Pull past the slot, shift R & back into P",
      npcCars: [
        { x: -10.8, z: 21.1, yaw: Math.PI / 2, color: 0xdc2626, style: "coupe" },
        { x: -10.8, z: 26.9, yaw: Math.PI / 2, color: 0x0284c7, style: "sedan" },
        { x: -10.8, z: 30.6, yaw: Math.PI / 2, color: 0xf8fafc, style: "suv" }
      ],
      cones: [
        { x: -7.6, z: 21.8 }, { x: -7.6, z: 26.2 },
        { x: -13.9, z: 22.7 }, { x: -13.9, z: 25.3 }
      ]
    },
    {
      id: "parallel",
      index: 3,
      title: "Tight Parallel Bay",
      spawn: { x: -1.9, z: -5.5, yaw: 0, gear: "D" },
      bay: { x: -6.5, z: 6.5, width: 2.75, length: 6.4, yaw: 0 },
      allowReverseYaw: true,
      angleTolDeg: 10,
      posTolX: 0.58,
      posTolZ: 0.95,
      reward: 75,
      hint: "Pull beside front car, shift R & tuck into P",
      npcCars: [
        { x: -6.5, z: 12.6, yaw: 0, color: 0xea580c, style: "sedan" },
        { x: -6.5, z: 0.4, yaw: 0, color: 0x334155, style: "suv" },
        { x: -6.5, z: -6.0, yaw: 0, color: 0x94a3b8, style: "sedan" }
      ],
      cones: [
        { x: -8.3, z: 3.3 }, { x: -8.3, z: 9.7 },
        { x: -4.7, z: 3.2 }, { x: -4.7, z: 9.8 }
      ]
    }
  ];

  // Shared car profile builder using beveled ExtrudeGeometry for sleek modern silhouettes
  function buildCarBodyGeometry(style) {
    const shape = new THREE.Shape();
    // Side profile in (z, y) plane: rear bumper = -2.10, front bumper = +2.10
    if (style === "van") {
      shape.moveTo(-2.08, 0.34);
      shape.lineTo(2.05, 0.34);
      shape.quadraticCurveTo(2.16, 0.38, 2.14, 0.85);
      shape.lineTo(1.88, 1.56);
      shape.quadraticCurveTo(1.75, 1.72, 1.48, 1.74);
      shape.lineTo(-1.92, 1.74);
      shape.quadraticCurveTo(-2.12, 1.70, -2.12, 1.42);
      shape.lineTo(-2.12, 0.40);
      shape.closePath();
    } else if (style === "suv") {
      shape.moveTo(-2.08, 0.36);
      shape.lineTo(2.04, 0.36);
      shape.quadraticCurveTo(2.18, 0.44, 2.12, 0.84);
      shape.lineTo(1.94, 0.98);
      shape.lineTo(1.06, 1.06);
      shape.lineTo(0.50, 1.58);
      shape.quadraticCurveTo(0.40, 1.64, 0.25, 1.64);
      shape.lineTo(-1.66, 1.62);
      shape.quadraticCurveTo(-1.86, 1.58, -1.96, 1.32);
      shape.lineTo(-2.12, 0.86);
      shape.closePath();
    } else if (style === "coupe") {
      shape.moveTo(-2.08, 0.30);
      shape.lineTo(2.08, 0.30);
      shape.quadraticCurveTo(2.22, 0.38, 2.12, 0.70);
      shape.quadraticCurveTo(1.90, 0.82, 0.98, 0.88);
      shape.lineTo(0.28, 1.30);
      shape.quadraticCurveTo(-0.18, 1.38, -0.78, 1.30);
      shape.lineTo(-1.62, 0.92);
      shape.lineTo(-2.04, 0.86);
      shape.quadraticCurveTo(-2.16, 0.78, -2.12, 0.36);
      shape.closePath();
    } else {
      // Sleek modern sport sedan / taxi
      shape.moveTo(-2.08, 0.32);
      shape.lineTo(2.06, 0.32);
      shape.quadraticCurveTo(2.20, 0.40, 2.12, 0.76);
      shape.quadraticCurveTo(1.92, 0.88, 1.02, 0.94);
      shape.lineTo(0.42, 1.38);
      shape.quadraticCurveTo(0.22, 1.44, -0.10, 1.44);
      shape.lineTo(-0.76, 1.42);
      shape.quadraticCurveTo(-0.98, 1.38, -1.32, 0.96);
      shape.lineTo(-1.98, 0.90);
      shape.quadraticCurveTo(-2.14, 0.82, -2.12, 0.38);
      shape.closePath();
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.56,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.10,
      bevelSegments: 3
    });
    // Rotate so profile X becomes +Z (forward) and extrude depth centers on X
    geo.rotateY(-Math.PI / 2);
    geo.translate(0.78, 0, 0);
    geo.computeVertexNormals();
    return geo;
  }

  const bodyGeoCache = {};
  function getBodyGeo(style) {
    const key = style || "sedan";
    if (!bodyGeoCache[key]) bodyGeoCache[key] = buildCarBodyGeometry(key);
    return bodyGeoCache[key];
  }

  function createCarMesh(colorHex, style, isPlayer) {
    const root = new THREE.Group();
    const chassis = new THREE.Group();
    root.add(chassis);

    const isSuv = style === "suv";
    const isVan = style === "van";
    const isTaxi = style === "taxi";
    const isCoupe = style === "coupe";

    // Metallic clearcoat-style paint & dark reflective glass catching golden-hour PMREM sky
    const paintMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.24,
      metalness: 0.65
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.62, metalness: 0.25 });
    const wellMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.96, metalness: 0.0 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.15, metalness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1526,
      roughness: 0.08,
      metalness: 0.9
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xfffbeb, emissiveIntensity: isPlayer ? 1.9 : 0.85
    });
    const drlMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: isPlayer ? 1.8 : 0.8
    });
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b, emissive: 0xff2d20, emissiveIntensity: isPlayer ? 0.45 : 0.28
    });
    const reverseMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1, emissive: 0xffffff, emissiveIntensity: 0
    });
    const blinkerLMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0
    });
    const blinkerRMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.88, metalness: 0.05 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.88 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: isCoupe ? 0xef4444 : 0x38bdf8, roughness: 0.35, metalness: 0.6 });

    // Grounded soft radial-gradient contact shadow quad 0.03 m above road
    if (!createCarMesh._shadowTex) {
      createCarMesh._shadowTex = T.createContactShadowTexture();
    }
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 5.05),
      new THREE.MeshBasicMaterial({
        map: createCarMesh._shadowTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    root.add(sh);

    // Sculpted beveled body shell with sloped hood and trunk
    const body = new THREE.Mesh(getBodyGeo(style), paintMat);
    body.castShadow = true;
    body.receiveShadow = true;
    chassis.add(body);

    // Subtle sculpted hood character crease & trunk lip spoiler
    if (!isVan) {
      const hoodRidge = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.035, 1.05), paintMat);
      hoodRidge.position.set(0, isSuv ? 1.03 : isCoupe ? 0.89 : 0.94, 1.38);
      hoodRidge.rotation.x = isSuv ? 0.06 : 0.09;
      chassis.add(hoodRidge);
    }

    // Lower dark rocker side skirts, front splitter & rear diffuser
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 3.6), trimMat);
    skirt.position.set(0, 0.34, 0);
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.06, 0.28), trimMat);
    splitter.position.set(0, 0.28, 2.08);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.25), trimMat);
    diffuser.position.set(0, 0.34, -2.08);
    chassis.add(skirt, splitter, diffuser);

    // Twin chrome exhaust tips
    const exGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.18, 10);
    exGeo.rotateX(Math.PI / 2);
    const exL = new THREE.Mesh(exGeo, chromeMat); exL.position.set(0.56, 0.34, -2.18);
    const exR = exL.clone(); exR.position.x = -0.56;
    chassis.add(exL, exR);

    // Tapered dark reflective cabin greenhouse
    if (!isVan) {
      const ghH = isSuv ? 0.44 : isCoupe ? 0.34 : 0.38;
      const ghL = isSuv ? 2.22 : isCoupe ? 1.54 : 1.76;
      const ghY = isSuv ? 1.30 : isCoupe ? 1.08 : 1.16;
      const ghZ = isSuv ? -0.52 : -0.22;

      const ghGeo = new THREE.BoxGeometry(1.72, ghH, ghL);
      const posAttr = ghGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        if (posAttr.getY(i) > 0) {
          posAttr.setX(i, posAttr.getX(i) * 0.84);
          posAttr.setZ(i, posAttr.getZ(i) * 0.78);
        }
      }
      ghGeo.computeVertexNormals();
      const greenhouse = new THREE.Mesh(ghGeo, glassMat);
      greenhouse.position.set(0, ghY, ghZ);
      chassis.add(greenhouse);

      // Sloped windshield glass sheet for crisp golden-hour sky reflection
      const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.72), glassMat);
      ws.position.set(0, isSuv ? 1.29 : 1.14, isSuv ? 0.78 : 0.72);
      ws.rotation.x = -0.95;
      chassis.add(ws);

      // Sloped rear window glass
      const rw = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.62), glassMat);
      rw.position.set(0, isSuv ? 1.32 : 1.14, isSuv ? -1.86 : -1.08);
      rw.rotation.x = 0.88;
      rw.rotation.y = Math.PI;
      chassis.add(rw);

      // Crisp black B-pillar dividers & shark-fin roof antenna
      const bPil = new THREE.Mesh(new THREE.BoxGeometry(1.74, ghH * 0.96, 0.09), trimMat);
      bPil.position.set(0, ghY, ghZ - 0.02);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), paintMat);
      fin.position.set(0, isSuv ? 1.67 : isCoupe ? 1.36 : 1.46, isSuv ? -1.35 : -0.78);
      fin.rotation.x = -0.35;
      fin.scale.set(0.55, 1.0, 1.8);
      chassis.add(bPil, fin);
    } else {
      const ws = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 0.12), glassMat);
      ws.position.set(0, 1.26, 2.02);
      ws.rotation.x = -0.28;
      chassis.add(ws);
    }

    // Chrome door handles & crisp front/rear license plates
    const handleGeo = new THREE.BoxGeometry(0.04, 0.045, 0.22);
    const hFL = new THREE.Mesh(handleGeo, chromeMat); hFL.position.set(0.95, 0.85, 0.18);
    const hFR = hFL.clone(); hFR.position.x = -0.95;
    const hRL = hFL.clone(); hRL.position.z = -0.68;
    const hRR = hRL.clone(); hRR.position.x = -0.95;
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.15 });
    const plateF = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.04), plateMat); plateF.position.set(0, 0.42, 2.20);
    const plateR = plateF.clone(); plateR.position.set(0, 0.56, -2.18);
    chassis.add(hFL, hFR, plateF, plateR);
    if (!isCoupe) chassis.add(hRL, hRR);

    // Subtle lower corner bumper intakes & fog lights
    const intakeGeo = new THREE.BoxGeometry(0.38, 0.14, 0.09);
    const inL = new THREE.Mesh(intakeGeo, trimMat); inL.position.set(0.66, 0.40, 2.15);
    const inR = inL.clone(); inR.position.x = -0.66;
    const fogGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10);
    fogGeo.rotateX(Math.PI / 2);
    const fogL = new THREE.Mesh(fogGeo, headlightMat); fogL.position.set(0.72, 0.41, 2.19);
    const fogR = fogL.clone(); fogR.position.x = -0.72;
    chassis.add(inL, inR, fogL, fogR);

    // Soft glowing warm headlight asphalt projection cones in front of player car!
    if (isPlayer) {
      if (!createCarMesh._beamTex) {
        const bc = document.createElement("canvas");
        bc.width = 128; bc.height = 128;
        const bctx = bc.getContext("2d");
        const bg = bctx.createLinearGradient(64, 128, 64, 0);
        bg.addColorStop(0.0, "rgba(255, 240, 198, 0.36)");
        bg.addColorStop(0.55, "rgba(255, 232, 178, 0.14)");
        bg.addColorStop(1.0, "rgba(255, 224, 150, 0.0)");
        bctx.fillStyle = bg;
        bctx.beginPath();
        bctx.moveTo(46, 128);
        bctx.lineTo(82, 128);
        bctx.lineTo(126, 0);
        bctx.lineTo(2, 0);
        bctx.closePath();
        bctx.fill();
        createCarMesh._beamTex = new THREE.CanvasTexture(bc);
      }
      const beamMat = new THREE.MeshBasicMaterial({
        map: createCarMesh._beamTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const bGeo = new THREE.PlaneGeometry(1.7, 6.2);
      const beamL = new THREE.Mesh(bGeo, beamMat);
      beamL.rotation.set(-Math.PI / 2, 0, Math.PI);
      beamL.position.set(0.62, 0.04, 5.15);
      const beamR = beamL.clone();
      beamR.position.x = -0.62;
      root.add(beamL, beamR);
    }

    // Center metallic grille + modern badge bar
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.24, 0.1), trimMat);
    grille.position.set(0, 0.52, 2.15);
    const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.12), chromeMat);
    chromeBar.position.set(0, 0.56, 2.16);
    chassis.add(grille, chromeBar);

    // Modern twin LED headlights + crisp DRL eyebrow strips (+Z front)
    const hlGeo = new THREE.BoxGeometry(0.36, 0.11, 0.12);
    const hlL = new THREE.Mesh(hlGeo, headlightMat); hlL.position.set(0.66, 0.68, 2.14);
    const hlR = new THREE.Mesh(hlGeo, headlightMat); hlR.position.set(-0.66, 0.68, 2.14);
    const drlGeo = new THREE.BoxGeometry(0.42, 0.035, 0.13);
    const drlL = new THREE.Mesh(drlGeo, drlMat); drlL.position.set(0.64, 0.74, 2.15);
    const drlR = new THREE.Mesh(drlGeo, drlMat); drlR.position.set(-0.64, 0.74, 2.15);
    chassis.add(hlL, hlR, drlL, drlR);

    // Full-width modern glowing LED taillight bar (-Z rear)
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.065, 0.10), brakeMat);
    tailBar.position.set(0, 0.72, -2.14);
    const blL = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.12, 0.11), brakeMat);
    blL.position.set(0.62, 0.72, -2.14);
    const blR = blL.clone(); blR.position.x = -0.62;
    const rlGeo = new THREE.BoxGeometry(0.22, 0.06, 0.11);
    const rlL = new THREE.Mesh(rlGeo, reverseMat); rlL.position.set(0.28, 0.60, -2.14);
    const rlR = new THREE.Mesh(rlGeo, reverseMat); rlR.position.set(-0.28, 0.60, -2.14);
    chassis.add(tailBar, blL, blR, rlL, rlR);

    // Turn signals
    const bkGeo = new THREE.BoxGeometry(0.14, 0.11, 0.12);
    const bkRL = new THREE.Mesh(bkGeo, blinkerLMat); bkRL.position.set(0.84, 0.72, -2.14);
    const bkFL = new THREE.Mesh(bkGeo, blinkerLMat); bkFL.position.set(0.85, 0.68, 2.13);
    const bkRR = new THREE.Mesh(bkGeo, blinkerRMat); bkRR.position.set(-0.84, 0.72, -2.14);
    const bkFR = new THREE.Mesh(bkGeo, blinkerRMat); bkFR.position.set(-0.85, 0.68, 2.13);
    chassis.add(bkRL, bkFL, bkRR, bkFR);

    // Sport coupe wing / Taxi roof sign / SUV roof rails / racing hood stripe
    if (isTaxi) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.18, 0.26),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9 })
      );
      sign.position.set(0, 1.60, -0.18);
      const checker = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 2.4), trimMat);
      checker.position.set(0, 0.64, -0.05);
      chassis.add(sign, checker);
    }
    if (isCoupe) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.06, 0.28), trimMat);
      wing.position.set(0, 1.08, -2.0);
      const stL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.20, 0.12), trimMat); stL.position.set(0.56, 0.96, -2.0);
      const stR = stL.clone(); stR.position.x = -0.56;
      chassis.add(wing, stL, stR);
    }
    if (isSuv) {
      const rL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.85), chromeMat); rL.position.set(0.58, 1.76, -0.55);
      const rR = rL.clone(); rR.position.x = -0.58;
      chassis.add(rL, rR);
    }
    if (isPlayer) {
      const stMat = new THREE.MeshStandardMaterial({ color: isTaxi ? 0x0f172a : 0xf8fafc, roughness: 0.25 });
      const hs = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 1.02), stMat);
      hs.position.set(0, isSuv ? 1.05 : 0.96, 1.46);
      hs.rotation.x = 0.08;
      chassis.add(hs);
    }

    // Side mirrors with matte dark arm stems
    const mirGeo = new THREE.BoxGeometry(0.24, 0.10, 0.15);
    const armGeo = new THREE.BoxGeometry(0.10, 0.04, 0.07);
    const mL = new THREE.Mesh(mirGeo, paintMat); mL.position.set(0.98, 0.96, 0.62);
    const mR = new THREE.Mesh(mirGeo, paintMat); mR.position.set(-0.98, 0.96, 0.62);
    const maL = new THREE.Mesh(armGeo, trimMat); maL.position.set(0.86, 0.95, 0.62);
    const maR = new THREE.Mesh(armGeo, trimMat); maR.position.set(-0.86, 0.95, 0.62);
    chassis.add(mL, mR, maL, maR);

    // Wheel well black cavity arches & 5-spoke alloy wheels with brake calipers
    const halfTrack = VEHICLE_SPEC.trackWidth * 0.5 + 0.06;
    const r = VEHICLE_SPEC.wheelRadius;
    const wWidth = 0.25;

    const wellGeo = new THREE.CylinderGeometry(r + 0.065, r + 0.065, wWidth + 0.16, 16, 1, false, 0, Math.PI);
    wellGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [halfTrack - 0.12, VEHICLE_SPEC.lf],
      [-(halfTrack - 0.12), VEHICLE_SPEC.lf],
      [halfTrack - 0.12, -VEHICLE_SPEC.lr],
      [-(halfTrack - 0.12), -VEHICLE_SPEC.lr]
    ]) {
      const well = new THREE.Mesh(wellGeo, wellMat);
      well.position.set(wx, r + 0.02, wz);
      chassis.add(well);
    }

    function buildWheel() {
      const steerPivot = new THREE.Group();
      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, wWidth, 24), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      spinGroup.add(tire);

      // Polished multi-spoke alloy rim + machined outer lip ring + metallic brake rotor
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r * 0.68, wWidth + 0.015, 18), trimMat);
      barrel.rotation.z = Math.PI / 2;
      spinGroup.add(barrel);

      const lipRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.67, 0.018, 6, 20), chromeMat);
      lipRing.rotation.y = Math.PI / 2;
      lipRing.position.x = wWidth * 0.5 + 0.012;
      spinGroup.add(lipRing);
      const lipRingIn = lipRing.clone();
      lipRingIn.position.x = -(wWidth * 0.5 + 0.012);
      spinGroup.add(lipRingIn);

      const rotorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.88 });
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.48, r * 0.48, 0.04, 16), rotorMat);
      rotor.rotation.z = Math.PI / 2;
      spinGroup.add(rotor);

      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(wWidth + 0.03, r * 0.66, 0.055), rimMat);
        spoke.position.set(0, Math.cos(ang) * r * 0.28, Math.sin(ang) * r * 0.28);
        spoke.rotation.x = -ang;
        spinGroup.add(spoke);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, wWidth + 0.04, 12), chromeMat);
      cap.rotation.z = Math.PI / 2;
      spinGroup.add(cap);

      // Brake caliper tucked inside pivot (stays non-spinning!)
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.09), caliperMat);
      cal.position.set(0, 0.08, -0.14);
      steerPivot.add(cal);

      return { steerPivot, spinGroup };
    }

    const wheels = {
      fl: buildWheel(), fr: buildWheel(), rl: buildWheel(), rr: buildWheel()
    };
    wheels.fl.steerPivot.position.set(halfTrack, r, VEHICLE_SPEC.lf);
    wheels.fr.steerPivot.position.set(-halfTrack, r, VEHICLE_SPEC.lf);
    wheels.rl.steerPivot.position.set(halfTrack, r, -VEHICLE_SPEC.lr);
    wheels.rr.steerPivot.position.set(-halfTrack, r, -VEHICLE_SPEC.lr);
    root.add(wheels.fl.steerPivot, wheels.fr.steerPivot, wheels.rl.steerPivot, wheels.rr.steerPivot);

    return { root, chassis, wheels, brakeMat, reverseMat, blinkerLMat, blinkerRMat };
  }

  function createSkyDome() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2c4a7a) },
        horizonColor: { value: new THREE.Color(0xf7b277) },
        sunDir: { value: new THREE.Vector3(68, 34, 42).normalize() }
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.58));
          float sunDot = max(dot(normalize(vDir), sunDir), 0.0);
          col += vec3(1.0, 0.82, 0.62) * pow(sunDot, 16.0) * 0.52;
          col += vec3(1.0, 0.94, 0.82) * smoothstep(0.996, 0.9992, sunDot) * 1.1;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    // Radius 280 fits strictly inside camera.far = 310 while following the player
    const dome = new THREE.Mesh(new THREE.SphereGeometry(280, 28, 16), mat);
    dome.position.set(0, 0, 0);
    return dome;
  }

  function createCloudCluster(x, y, z, scale) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe6cc, transparent: true, opacity: 0.78 });
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 8), mat);
    p1.scale.set(1.6, 0.65, 1.0);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(3.4, 10, 8), mat);
    p2.position.set(4.5, -0.5, 0.4); p2.scale.set(1.4, 0.55, 0.9);
    const p3 = new THREE.Mesh(new THREE.SphereGeometry(3.1, 10, 8), mat);
    p3.position.set(-4.2, -0.6, -0.2); p3.scale.set(1.3, 0.5, 0.9);
    g.add(p1, p2, p3);
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    return g;
  }

  function createConeMesh() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.44), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    base.position.y = 0.025;
    base.castShadow = true;
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 14), new THREE.MeshStandardMaterial({ color: 0xff5722, roughness: 0.35 }));
    body.position.y = 0.30;
    body.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.12, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.15 }));
    stripe.position.y = 0.33;
    g.add(base, body, stripe);
    return g;
  }

  function createCoinMesh() {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.14, 20),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.55, metalness: 0.85, roughness: 0.15
      })
    );
    rim.rotation.x = Math.PI / 2;
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.17, 16),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.4, metalness: 0.9, roughness: 0.12 })
    );
    inner.rotation.x = Math.PI / 2;
    g.add(rim, inner);
    return g;
  }

  function createStreetLamp(x, z, armDir) {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.3 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 6.2, 8), poleMat);
    pole.position.y = 3.1;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.11, 0.12), poleMat);
    arm.position.set(armDir * 0.8, 6.1, 0);
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.09, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 0.9 })
    );
    bulb.position.set(armDir * 1.45, 6.02, 0);
    g.add(pole, arm, bulb);
    g.position.set(x, 0, z);
    return g;
  }

  function createTrafficLight(x, z, yaw) {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.7, 10), poleMat);
    pole.position.y = 2.85;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.15, 0.15), poleMat);
    arm.position.set(2.2, 5.5, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.45, 0.38), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 }));
    box.position.set(3.9, 5.1, 0);

    const redMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0 });
    const yelMat = new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0 });
    const grnMat = new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 2.0 });
    const rL = new THREE.Mesh(new THREE.CircleGeometry(0.16, 14), redMat); rL.position.set(3.9, 5.50, -0.20); rL.rotation.y = Math.PI;
    const yL = new THREE.Mesh(new THREE.CircleGeometry(0.16, 14), yelMat); yL.position.set(3.9, 5.10, -0.20); yL.rotation.y = Math.PI;
    const gL = new THREE.Mesh(new THREE.CircleGeometry(0.16, 14), grnMat); gL.position.set(3.9, 4.70, -0.20); gL.rotation.y = Math.PI;

    g.add(pole, arm, box, rL, yL, gL);
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    return { group: g, redMat, yelMat, grnMat, z };
  }

  function createGasStation(x, z) {
    const g = new THREE.Group();
    const canopyMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.25, clearcoat: 0.6 });
    const greenGlow = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x22c55e, emissiveIntensity: 0.65 });
    const colMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.45, roughness: 0.35 });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.9, 14.0), canopyMat);
    roof.position.y = 5.4; roof.castShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.42, 14.2), greenGlow);
    trim.position.y = 5.05;
    g.add(roof, trim);

    // Illuminated price totem sign on road corner
    const totem = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.4, 0.45), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    totem.position.set(4.8, 2.7, -6.2);
    const tSign = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.5), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.55 }));
    tSign.position.set(4.8, 4.5, -6.2);
    g.add(totem, tSign);

    for (const [cx, cz] of [[-4.2, -5.2], [-4.2, 5.2], [4.2, -5.2], [4.2, 5.2]]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.0, 12), colMat);
      col.position.set(cx, 2.5, cz); col.castShadow = true;
      g.add(col);
    }

    const island = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 6.2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    island.position.set(-2.5, 0.12, 0);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.85, 0.72), greenGlow); p1.position.set(-2.5, 1.04, -1.7);
    const p2 = p1.clone(); p2.position.z = 1.7;
    g.add(island, p1, p2);

    g.position.set(x, 0, z);
    return g;
  }

  function createHighwaySign(z, title, sub, color) {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 10), poleMat); pL.position.set(8.6, 3.8, 0);
    const pR = pL.clone(); pR.position.x = -8.6;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.24, 0.24), poleMat); beam.position.set(0, 6.6, 0);
    const tex = T.createSignTexture(title, sub, color);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(10.8, 2.5, 0.28),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 })
    );
    board.position.set(0, 6.6, 0.08);
    g.add(pL, pR, beam, board);
    g.position.set(0, 0, z);
    return g;
  }

  function createTree(x, z, scale) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.20 * scale, 0.32 * scale, 2.3 * scale, 8),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 })
    );
    trunk.position.y = 1.15 * scale; trunk.castShadow = true;
    const c1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.55 * scale, 1),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 })
    );
    c1.position.y = 3.1 * scale; c1.castShadow = true;
    const c2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.05 * scale, 1),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.68 })
    );
    c2.position.set(0.65 * scale, 3.7 * scale, 0.4 * scale); c2.castShadow = true;
    g.add(trunk, c1, c2);
    g.position.set(x, 0, z);
    return g;
  }

  class GameWorld {
    constructor(scene) {
      this.scene = scene;
      this.staticColliders = [];
      this.missionColliders = [];
      this.missionGroup = new THREE.Group();
      this.trafficGroup = new THREE.Group();
      this.coinGroup = new THREE.Group();
      this.clouds = [];
      this.scene.add(this.missionGroup, this.trafficGroup, this.coinGroup);

      this.dynamicCones = [];
      this.trafficCars = [];
      this.coins = [];
      this.trafficLights = [];
      this.gasStations = [];
      this.lightPhase = "green";
      this.lightTimer = 0;

      this.bayIndicator = null;
      this.bayBorderMat = null;
      this.bayFillMat = null;
      this.beacon = null;
      this.playerCar = null;
      this.vehicleCache = {};
      this.loadingVehicleIds = {};
      this.activeVehicleId = "HATCHBACK";
      this.sunLight = null;
      this.skyDome = null;
      this.parkingDecalTex = T.createParkingDecalTexture();
      this.arrowDecalTex = T.createRoadArrowTexture();

      this._setupAtmosphere();
      this._buildOpenWorld();
      this.setPlayerCarPreset({ style: "taxi", color: 0xfacc15 });
    }

    _setupAtmosphere() {
      this.skyDome = createSkyDome();
      this.scene.add(this.skyDome);
      this.scene.fog = new THREE.FogExp2(0xf7b277, 0.0044);

      const hemi = new THREE.HemisphereLight(0x8fb8ff, 0x3d352e, 0.95);
      hemi.position.set(0, 80, 0);
      this.scene.add(hemi);

      const sun = new THREE.DirectionalLight(0xffd29d, 2.2);
      sun.position.set(68, 34, 42);
      sun.castShadow = true;
      sun.shadow.mapSize.width = 1024;
      sun.shadow.mapSize.height = 1024;
      const d = 56;
      sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
      sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
      sun.shadow.camera.near = 10; sun.shadow.camera.far = 210;
      sun.shadow.bias = -0.0006;
      this.scene.add(sun);
      this.scene.add(sun.target);
      this.sunLight = sun;

      // Drifting clouds distributed over the 1.2 km open world
      const cloudCoords = [
        [-240, 62, -160, 2.0], [180, 68, -220, 2.2], [-140, 58, 120, 1.9],
        [240, 64, 240, 2.3], [-320, 66, 260, 2.1], [60, 72, 340, 2.4]
      ];
      for (const [cx, cy, cz, sc] of cloudCoords) {
        const cl = createCloudCluster(cx, cy, cz, sc);
        this.scene.add(cl);
        this.clouds.push(cl);
      }
    }

    _buildOpenWorld() {
      const built = window.ApexCityMap.buildOpenWorldMap(this.scene);
      this.staticColliders = built.staticColliders;
      this.gasStations = built.gasStations;

      // Key Downtown traffic light intersections
      for (const [tx, tz] of [[-11, 110], [-11, -10], [-11, 250], [109, 110]]) {
        const tl = createTrafficLight(tx, tz, 0);
        this.scene.add(tl.group);
        this.trafficLights.push(tl);
      }
    }

    _mountPlayerRig(rig) {
      const x = this.playerCar ? this.playerCar.root.position.x : -2.4;
      const z = this.playerCar ? this.playerCar.root.position.z : 0;
      const yaw = this.playerCar ? this.playerCar.root.rotation.y : 0;
      if (this.playerCar && this.playerCar.root.parent === this.scene) {
        this.scene.remove(this.playerCar.root);
      }
      this.playerCar = rig;
      this.playerCar.root.position.set(x, 0, z);
      this.playerCar.root.rotation.y = yaw;
      this.scene.add(this.playerCar.root);
    }

    setPlayerCarPreset(preset) {
      const rig = createCarMesh(preset.color, preset.style, true);
      this._mountPlayerRig(rig);
    }

    switchVehicleModel(vehicleId, onStatus, options) {
      const glbMod = window.ApexGlbCar;
      if (!glbMod) return;
      const cfg = glbMod.GLB_VEHICLES[vehicleId] || glbMod.GLB_VEHICLES.HATCHBACK;
      const keepCurrent = Boolean(options && options.keepCurrentUntilLoaded);
      this.activeVehicleId = cfg.id;

      // Instant swap if already cached (loaded GLB or verified procedural fallback)
      const cached = this.vehicleCache[cfg.id];
      if (cached) {
        if (!(keepCurrent && !cached.isGltf)) {
          this._mountPlayerRig(cached);
        }
        if (onStatus) onStatus(cfg, Boolean(cached.isGltf));
        return;
      }

      // Immediately show procedural car when user toggles so swap feels instant with zero stall
      const fallbackRig = createCarMesh(cfg.fallbackColor, cfg.fallbackStyle, true);
      if (!keepCurrent) {
        this._mountPlayerRig(fallbackRig);
      }

      if (this.loadingVehicleIds[cfg.id]) return;
      this.loadingVehicleIds[cfg.id] = true;

      glbMod.loadGltfVehicle(
        cfg.id,
        (rig) => {
          this.loadingVehicleIds[cfg.id] = false;
          this.vehicleCache[cfg.id] = rig;
          if (this.activeVehicleId === cfg.id) {
            this._mountPlayerRig(rig);
          }
          if (onStatus) onStatus(cfg, true);
        },
        () => {
          this.loadingVehicleIds[cfg.id] = false;
          this.vehicleCache[cfg.id] = keepCurrent && this.playerCar ? this.playerCar : fallbackRig;
          if (onStatus) onStatus(cfg, false);
        }
      );
    }

    clearDynamicMission() {
      while (this.missionGroup.children.length > 0) this.missionGroup.remove(this.missionGroup.children[0]);
      while (this.trafficGroup.children.length > 0) this.trafficGroup.remove(this.trafficGroup.children[0]);
      while (this.coinGroup.children.length > 0) this.coinGroup.remove(this.coinGroup.children[0]);
      this.missionColliders = [];
      this.dynamicCones = [];
      this.trafficCars = [];
      this.coins = [];
      this.bayIndicator = null;
      this.beacon = null;
    }

    _spawnBayMarker(x, z, width, length, yaw, colorHex) {
      const bayGroup = new THREE.Group();
      bayGroup.position.set(x, 0.026, z);
      bayGroup.rotation.y = yaw;

      this.bayFillMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.24, depthWrite: false });
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(width, length), this.bayFillMat);
      fill.rotation.x = -Math.PI / 2;
      bayGroup.add(fill);

      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(width, length),
        new THREE.MeshBasicMaterial({ map: this.parkingDecalTex, transparent: true, depthWrite: false })
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.y = 0.008;
      bayGroup.add(decal);

      this.bayBorderMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
      const t = 0.2;
      const lBar = new THREE.Mesh(new THREE.PlaneGeometry(t, length), this.bayBorderMat);
      lBar.rotation.x = -Math.PI / 2; lBar.position.set(width * 0.5 - t * 0.5, 0.006, 0);
      const rBar = lBar.clone(); rBar.position.x = -width * 0.5 + t * 0.5;
      const fBar = new THREE.Mesh(new THREE.PlaneGeometry(width, t), this.bayBorderMat);
      fBar.rotation.x = -Math.PI / 2; fBar.position.set(0, 0.006, length * 0.5 - t * 0.5);
      const bBar = fBar.clone(); bBar.position.z = -length * 0.5 + t * 0.5;
      bayGroup.add(lBar, rBar, fBar, bBar);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.5 })
      );
      beacon.position.y = 2.95;
      bayGroup.add(beacon);

      this.beacon = beacon;
      this.bayIndicator = bayGroup;
      this.missionGroup.add(bayGroup);
    }

    _spawnCoins(coords) {
      for (const [cx, cz] of coords) {
        const mesh = createCoinMesh();
        mesh.position.set(cx, 0.95, cz);
        this.coinGroup.add(mesh);
        this.coins.push({ x: cx, z: cz, collected: false, mesh });
      }
    }

    _spawnTrafficFleet(mode) {
      const colors = [0x2563eb, 0xf59e0b, 0xdc2626, 0xf8fafc, 0x059669, 0x4f46e5, 0xdb2777, 0x475569];
      const styles = ["sedan", "taxi", "suv", "van", "coupe"];

      // Both North-South and East-West traffic routes across the open world
      const routes = mode === "free"
        ? [
            { axis: "z", fixed: -2.4, dir: 1, min: -395, max: 395, spd: 11.5 },
            { axis: "z", fixed: 2.4, dir: -1, min: -395, max: 395, spd: 11.0 },
            { axis: "z", fixed: -404, dir: 1, min: -395, max: 395, spd: 17.0 },
            { axis: "z", fixed: 404, dir: -1, min: -395, max: 395, spd: 17.5 },
            { axis: "z", fixed: -264, dir: 1, min: -395, max: 395, spd: 12.0 },
            { axis: "x", fixed: 404, dir: 1, min: -395, max: 395, spd: 17.0 },
            { axis: "x", fixed: -404, dir: -1, min: -395, max: 395, spd: 16.5 },
            { axis: "x", fixed: 124, dir: 1, min: -395, max: 395, spd: 11.5 }
          ]
        : [
            { axis: "z", fixed: -2.4, dir: 1, min: 28, max: 400, spd: 10.8 },
            { axis: "z", fixed: -7.2, dir: 1, min: 28, max: 400, spd: 8.8 },
            { axis: "z", fixed: 2.4, dir: -1, min: 28, max: 400, spd: 11.5 },
            { axis: "z", fixed: 7.2, dir: -1, min: 28, max: 400, spd: 9.2 }
          ];

      const total = mode === "free" ? 30 : 18;
      for (let i = 0; i < total; i++) {
        const rt = routes[i % routes.length];
        const pos = rt.min + ((i * 53) % Math.max(60, rt.max - rt.min));
        const x = rt.axis === "z" ? rt.fixed : pos;
        const z = rt.axis === "z" ? pos : rt.fixed;
        const yaw = rt.axis === "z"
          ? (rt.dir === 1 ? 0 : Math.PI)
          : (rt.dir === 1 ? Math.PI / 2 : -Math.PI / 2);

        const mesh = createCarMesh(colors[i % colors.length], styles[(i * 3) % styles.length], false);
        mesh.root.position.set(x, 0, z);
        mesh.root.rotation.y = yaw;
        this.trafficGroup.add(mesh.root);
        this.trafficCars.push({
          axis: rt.axis,
          fixed: rt.fixed,
          pos,
          x,
          z,
          dir: rt.dir,
          yaw,
          speed: rt.spd,
          baseSpeed: rt.spd + (i % 3) * 1.4,
          min: rt.min,
          max: rt.max,
          mesh
        });
      }
    }

    loadParkingMission(mission) {
      this.clearDynamicMission();
      this._spawnBayMarker(mission.bay.x, mission.bay.z, mission.bay.width, mission.bay.length, mission.bay.yaw, 0x14b8a6);
      for (const npc of mission.npcCars) {
        const mesh = createCarMesh(npc.color, npc.style || "sedan", false);
        mesh.root.position.set(npc.x, 0, npc.z);
        mesh.root.rotation.y = npc.yaw;
        this.missionGroup.add(mesh.root);
        this.missionColliders.push(makeStaticOBB(npc.x, npc.z, VEHICLE_SPEC.width, VEHICLE_SPEC.length, npc.yaw, "npc"));
      }
      for (const c of mission.cones) {
        const mesh = createConeMesh();
        mesh.position.set(c.x, 0, c.z);
        this.missionGroup.add(mesh);
        this.dynamicCones.push({
          x: c.x, z: c.z, vx: 0, vz: 0, tilt: 0, tiltDirX: 0, tiltDirZ: 1, knocked: false, mesh, halfSize: 0.24
        });
      }
      this._spawnCoins([
        [mission.spawn.x, mission.spawn.z + 8],
        [mission.spawn.x, mission.spawn.z + 15],
        [mission.bay.x, mission.bay.z]
      ]);
    }

    loadRoadMode(mode) {
      this.clearDynamicMission();
      this._spawnTrafficFleet(mode);

      if (mode === "highway") {
        const pts = [];
        for (let z = 30; z < 395; z += 26) pts.push([-2.4 - (z % 52 === 0 ? 4.8 : 0), z]);
        this._spawnCoins(pts);
        this._spawnBayMarker(-2.4, 396, 10.0, 9.0, 0, 0x38bdf8);
      } else if (mode === "fuel") {
        const pts = [];
        for (let z = 36; z < 235; z += 32) pts.push([-2.4, z]);
        this._spawnCoins(pts);
        this._spawnBayMarker(-10.2, 250, 4.4, 7.4, 0, 0xfacc15);
      } else if (mode === "speed") {
        const pts = [];
        for (let z = 40; z < 395; z += 30) pts.push([-2.4, z]);
        this._spawnCoins(pts);
        this._spawnBayMarker(-2.4, 398, 10.0, 9.0, 0, 0xfb7185);
      } else if (mode === "free") {
        // Rich coin trails across ALL 4 districts (Downtown, Ring Highway, Coast, Drift Plaza!)
        const pts = [];
        for (let z = -340; z <= 360; z += 60) {
          pts.push([-2.4, z], [-400, z], [400, z]);
        }
        for (let x = -340; x <= 340; x += 70) {
          pts.push([x, 400], [x, -400]);
        }
        // Donut coin ring in the Drift Plaza!
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          pts.push([260 + Math.cos(a) * 28, 260 + Math.sin(a) * 28]);
        }
        this._spawnCoins(pts);
      }
    }

    updateTrafficLights(dt) {
      this.lightTimer += dt;
      if (this.lightPhase === "green" && this.lightTimer > 6.5) { this.lightPhase = "yellow"; this.lightTimer = 0; }
      else if (this.lightPhase === "yellow" && this.lightTimer > 1.8) { this.lightPhase = "red"; this.lightTimer = 0; }
      else if (this.lightPhase === "red" && this.lightTimer > 4.2) { this.lightPhase = "green"; this.lightTimer = 0; }
      for (const tl of this.trafficLights) {
        tl.redMat.emissiveIntensity = this.lightPhase === "red" ? 2.4 : 0;
        tl.yelMat.emissiveIntensity = this.lightPhase === "yellow" ? 2.4 : 0;
        tl.grnMat.emissiveIntensity = this.lightPhase === "green" ? 2.4 : 0;
      }
    }

    updateTraffic(dt, playerX, playerZ, onRedLightViolation) {
      for (const car of this.trafficCars) {
        let targetSpeed = car.baseSpeed;
        if (car.axis === "z" && Math.abs(car.x) < 12 && (this.lightPhase === "red" || this.lightPhase === "yellow")) {
          for (const tl of this.trafficLights) {
            const stopDist = (tl.z - 8.5 - car.z) * car.dir;
            if (stopDist > 1.0 && stopDist < 14.0) targetSpeed = 0;
          }
        }
        for (const other of this.trafficCars) {
          if (other === car || other.axis !== car.axis || Math.abs(other.fixed - car.fixed) > 1.5 || other.dir !== car.dir) continue;
          const gap = (other.pos - car.pos) * car.dir;
          if (gap > 0 && gap < 13.0) targetSpeed = Math.min(targetSpeed, Math.max(0, other.speed * 0.7));
        }
        car.speed += (targetSpeed - car.speed) * Math.min(1, dt * 4.5);
        car.pos += car.dir * car.speed * dt;
        if (car.dir === 1 && car.pos > car.max) car.pos = car.min;
        if (car.dir === -1 && car.pos < car.min) car.pos = car.max;

        if (car.axis === "z") { car.x = car.fixed; car.z = car.pos; }
        else { car.x = car.pos; car.z = car.fixed; }

        // Simple distance culling keeps frame rate locked at 60 FPS across 1.2 km world!
        const distSq = (car.x - playerX) ** 2 + (car.z - playerZ) ** 2;
        const vis = distSq < 250 * 250;
        car.mesh.root.visible = vis;
        if (vis) {
          car.mesh.root.position.set(car.x, 0, car.z);
          car.mesh.brakeMat.emissiveIntensity = car.speed < car.baseSpeed * 0.4 ? 2.8 : 0.28;
          const spin = (car.speed / VEHICLE_SPEC.wheelRadius) * dt;
          car.mesh.wheels.fl.spinGroup.rotation.x += spin;
          car.mesh.wheels.fr.spinGroup.rotation.x += spin;
          car.mesh.wheels.rl.spinGroup.rotation.x += spin;
          car.mesh.wheels.rr.spinGroup.rotation.x += spin;
        }
      }
      if (this.lightPhase === "red" && onRedLightViolation && Math.abs(playerX) < 13) {
        for (const tl of this.trafficLights) {
          if (Math.abs(playerZ - (tl.z - 6.0)) < 1.2) onRedLightViolation(tl.z);
        }
      }
    }

    getNearbyTrafficColliders(px, pz) {
      const list = [];
      for (const car of this.trafficCars) {
        if ((car.x - px) ** 2 + (car.z - pz) ** 2 < 24 * 24) {
          list.push(makeStaticOBB(car.x, car.z, VEHICLE_SPEC.width, VEHICLE_SPEC.length, car.yaw, "traffic"));
        }
      }
      return list;
    }

    getNearbySolidColliders(px, pz) {
      const list = [];
      for (let i = 0; i < this.staticColliders.length; i++) {
        const c = this.staticColliders[i];
        const maxR = Math.max(c.halfW, c.halfL) + 10;
        if (Math.abs(c.x - px) < maxR && Math.abs(c.z - pz) < maxR) list.push(c);
      }
      for (let i = 0; i < this.missionColliders.length; i++) {
        list.push(this.missionColliders[i]);
      }
      return list;
    }

    updateCones(dt, carOBB, playerVx, playerVz) {
      let bump = 0;
      for (const cone of this.dynamicCones) {
        const dx = cone.x - carOBB.x;
        const dz = cone.z - carOBB.z;
        const lx = dx * carOBB.ux + dz * carOBB.uz;
        const lz = dx * carOBB.vx + dz * carOBB.vz;
        const cx = Math.max(-carOBB.halfW, Math.min(carOBB.halfW, lx));
        const cz = Math.max(-carOBB.halfL, Math.min(carOBB.halfL, lz));
        if (!cone.knocked && (lx - cx) ** 2 + (lz - cz) ** 2 < cone.halfSize * cone.halfSize) {
          cone.knocked = true;
          const speed = Math.hypot(playerVx, playerVz);
          const dirX = speed > 0.2 ? playerVx / speed : dx;
          const dirZ = speed > 0.2 ? playerVz / speed : dz;
          cone.vx = dirX * Math.max(2.6, speed * 1.15);
          cone.vz = dirZ * Math.max(2.6, speed * 1.15);
          cone.tiltDirX = dirX; cone.tiltDirZ = dirZ;
          bump = Math.max(bump, Math.min(0.6, speed / 12 + 0.18));
        }
        if (cone.knocked) {
          cone.x += cone.vx * dt; cone.z += cone.vz * dt;
          cone.vx *= Math.pow(0.08, dt); cone.vz *= Math.pow(0.08, dt);
          cone.tilt = Math.min(Math.PI * 0.46, cone.tilt + dt * 5.2);
          cone.mesh.position.set(cone.x, 0.14 * Math.sin(cone.tilt), cone.z);
          cone.mesh.rotation.set(cone.tiltDirZ * cone.tilt, 0, -cone.tiltDirX * cone.tilt);
        }
      }
      return bump;
    }

    updateCoins(timeSec, playerX, playerZ, onCollect) {
      for (const c of this.coins) {
        if (c.collected) continue;
        c.mesh.rotation.y = timeSec * 3.0;
        c.mesh.position.y = 0.94 + Math.sin(timeSec * 3.6 + c.z) * 0.14;
        if (Math.hypot(playerX - c.x, playerZ - c.z) < 2.2) {
          c.collected = true;
          c.mesh.visible = false;
          if (onCollect) onCollect(c.x, c.z);
        }
      }
    }

    updateBayVisual(timeSec, inBay, progress01) {
      for (const cl of this.clouds) {
        cl.position.x += 0.012;
        if (cl.position.x > 110) cl.position.x = -110;
      }
      if (this.beacon) {
        this.beacon.rotation.y = timeSec * 2.1;
        this.beacon.position.y = 2.95 + Math.sin(timeSec * 3.2) * 0.25;
      }
      if (this.bayBorderMat && this.bayFillMat) {
        if (inBay) {
          this.bayBorderMat.color.setHex(0x4ade80);
          this.bayFillMat.color.setHex(0x22c55e);
          this.bayFillMat.opacity = 0.36 + progress01 * 0.24;
        } else {
          this.bayFillMat.opacity = 0.18 + Math.sin(timeSec * 3.5) * 0.07;
        }
      }
    }

    syncPlayerMesh(phys, blinkerMode, timeSec, dt) {
      const car = this.playerCar;
      if (!car) return;
      car.root.position.set(phys.x, 0, phys.z);
      car.root.rotation.y = phys.yaw;
      car.chassis.rotation.x = phys.bodyPitchRad;
      car.chassis.rotation.z = phys.bodyRollRad;

      const visualSteer = -phys.effectiveSteerRad;
      if (car.wheels && car.wheels.fl) car.wheels.fl.steerPivot.rotation.y = visualSteer;
      if (car.wheels && car.wheels.fr) car.wheels.fr.steerPivot.rotation.y = visualSteer;

      if (car.isGltf && car.spinAngles && typeof dt === "number") {
        const rearLocked = phys.handbrake && Math.abs(phys.signedSpeed) > 0.2;
        for (const slot of ["fl", "fr", "rl", "rr"]) {
          const w = car.wheels[slot];
          if (!w || !w.active) continue;
          const isRear = slot === "rl" || slot === "rr";
          if (!(isRear && rearLocked)) {
            car.spinAngles[slot] += (phys.signedSpeed / w.radius) * dt;
          }
          w.spinGroup.rotation.x = car.spinAngles[slot];
        }
      } else {
        car.wheels.fl.spinGroup.rotation.x = phys.wheelSpinRad;
        car.wheels.fr.spinGroup.rotation.x = phys.wheelSpinRad;
        car.wheels.rl.spinGroup.rotation.x = phys.rearSpinRad;
        car.wheels.rr.spinGroup.rotation.x = phys.rearSpinRad;
      }

      if (car.taillightMats && car.taillightMats.length) {
        const intensity = phys.brakeLightsOn ? 3.5 : 0.45;
        for (let i = 0; i < car.taillightMats.length; i++) {
          car.taillightMats[i].emissiveIntensity = intensity;
        }
      } else if (car.brakeMat) {
        car.brakeMat.emissiveIntensity = phys.brakeLightsOn ? 3.5 : 0.45;
        car.brakeMat.color.setHex(phys.brakeLightsOn ? 0xff3b30 : 0x991b1b);
      }
      if (car.reverseMat) {
        car.reverseMat.emissiveIntensity = phys.reverseLightsOn ? 2.6 : 0.0;
        car.reverseMat.color.setHex(phys.reverseLightsOn ? 0xffffff : 0x94a3b8);
      }

      const flash = Math.floor(timeSec * 3.0) % 2 === 0;
      if (car.blinkerLMat) car.blinkerLMat.emissiveIntensity = blinkerMode === "L" && flash ? 3.0 : 0;
      if (car.blinkerRMat) car.blinkerRMat.emissiveIntensity = blinkerMode === "R" && flash ? 3.0 : 0;

      // Follow-player low-angle golden-hour shadow frustum & sky dome across the 1.2 km map
      if (this.sunLight) {
        this.sunLight.position.set(phys.x + 68, 34, phys.z + 42);
        this.sunLight.target.position.set(phys.x, 0, phys.z);
        this.sunLight.target.updateMatrixWorld();
      }
      if (this.skyDome) {
        this.skyDome.position.set(phys.x, 0, phys.z);
      }
    }
  }

  window.ApexWorld = { PARKING_MISSIONS, GameWorld };
})();
