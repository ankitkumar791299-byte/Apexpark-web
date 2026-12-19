(function () {
  "use strict";

  const { makeStaticOBB } = window.ApexPhysics;
  const T = window.ApexTextures;

  // Road grid constants (1.2 km x 1.2 km coastal open world, ~25% CarX Street scale!)
  const NS_ROADS = [-400, -260, -120, 0, 120, 260, 400];
  const EW_ROADS = [-400, -260, -120, 0, 120, 260, 400];

  function roadWidthAt(coord) {
    if (Math.abs(coord) === 400) return 24;
    if (coord === 0) return 26;
    return 18;
  }

  // 3 Functional Gas Stations across the open world
  const GAS_STATIONS = [
    { name: "Central Fuel", x: -13.8, z: 250, bayX: -10.2, bayZ: 250 },
    { name: "Sunset Fuel", x: -308, z: -220, bayX: -300, bayZ: -220 },
    { name: "East Fuel", x: 242, z: 120, bayX: 242, bayZ: 128 }
  ];

  function getDistrictName(x, z) {
    if (Math.hypot(x - 260, z - 260) < 65) return "Drift Plaza";
    if (Math.abs(x) > 375 || Math.abs(z) > 375) return "Ring Highway";
    if (x < -210) return "Sunset Coast";
    if (x > 160 && z > 100) return "Pine Ridge";
    if (x > 160) return "East Industrial";
    if (x >= -20 && x <= 14 && z >= -10 && z <= 42) return "Parking Plaza";
    return "Downtown";
  }

  function createGasStationMesh(x, z) {
    const g = new THREE.Group();
    const canopyMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.25, clearcoat: 0.6 });
    const greenGlow = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x22c55e, emissiveIntensity: 0.7 });
    const colMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.45, roughness: 0.35 });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.9, 14.0), canopyMat);
    roof.position.y = 5.4;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.42, 14.2), greenGlow);
    trim.position.y = 5.05;
    g.add(roof, trim);

    const totem = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.6, 0.45), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    totem.position.set(4.8, 2.8, -6.2);
    const tSign = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.5), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.6 }));
    tSign.position.set(4.8, 4.6, -6.2);
    g.add(totem, tSign);

    for (const [cx, cz] of [[-4.2, -5.2], [-4.2, 5.2], [4.2, -5.2], [4.2, 5.2]]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.0, 10), colMat);
      col.position.set(cx, 2.5, cz);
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

  function createHighwaySign(x, z, yaw, title, sub, color) {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 8), poleMat); pL.position.set(8.6, 3.8, 0);
    const pR = pL.clone(); pR.position.x = -8.6;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(17.8, 0.24, 0.24), poleMat); beam.position.set(0, 6.6, 0);
    const tex = T.createSignTexture(title, sub, color);
    const board = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.5, 0.28), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }));
    board.position.set(0, 6.6, 0.08);
    g.add(pL, pR, beam, board);
    g.position.set(x, 0, z);
    g.rotation.y = yaw || 0;
    return g;
  }

  function buildOpenWorldMap(scene) {
    const staticColliders = [];
    const asphaltMaps = T.createAsphaltMaps();
    asphaltMaps.map.repeat.set(1, 48);
    asphaltMaps.roughnessMap.repeat.set(1, 48);

    const grassTex = T.createGrassTexture();
    grassTex.repeat.set(42, 42);
    const sidewalkTex = T.createSidewalkTexture();
    sidewalkTex.repeat.set(3, 3);
    const wornWhiteTex = T.createWornPaintTexture("#f8fafc");
    wornWhiteTex.repeat.set(1, 2);
    const wornYellowTex = T.createWornPaintTexture("#facc15");
    wornYellowTex.repeat.set(1, 96);
    const curbStripeTex = T.createCurbStripeTexture();
    curbStripeTex.repeat.set(3, 1);

    // 1. Massive Sunlit Valley Terrain Base (1,400m x 1,400m)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(40, -0.05, 0);
    ground.receiveShadow = true;
    scene.add(ground);

    // 2. Golden-hour Coastal Ocean & Warm Beach (West edge!)
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 1600),
      new THREE.MeshStandardMaterial({
        color: 0x0b5f8f,
        roughness: 0.14,
        metalness: 0.48
      })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(-700, -0.18, 0);
    scene.add(ocean);

    const beach = new THREE.Mesh(
      new THREE.PlaneGeometry(55, 1300),
      new THREE.MeshStandardMaterial({ color: 0xefc98b, roughness: 0.92 })
    );
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(-440, -0.02, 0);
    beach.receiveShadow = true;
    scene.add(beach);

    // 3. Scenic Distant Coastal Mountains framing North, East & South horizon
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x4d7c59, roughness: 0.92 });
    const mtnGeo = new THREE.ConeGeometry(110, 95, 7);
    const mtnDummy = new THREE.Object3D();
    const mtnPts = [];
    for (let z = -560; z <= 560; z += 140) mtnPts.push([580 + ((z * 13) % 40), z, 1.1]);
    for (let x = -320; x <= 520; x += 140) {
      mtnPts.push([x, 585 + ((x * 7) % 30), 1.0]);
      mtnPts.push([x, -585 - ((x * 11) % 30), 1.05]);
    }
    const mtns = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnPts.length);
    mtnPts.forEach(([mx, mz, sc], i) => {
      mtnDummy.position.set(mx, 44 * sc, mz);
      mtnDummy.rotation.y = i * 1.1;
      mtnDummy.scale.set(sc * 1.25, sc * (0.85 + (i % 3) * 0.25), sc * 1.15);
      mtnDummy.updateMatrix();
      mtns.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(mtns);

    // 4. High-contrast Paved Multi-District Road Network (~12.6 km total paved roads!)
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltMaps.map,
      roughnessMap: asphaltMaps.roughnessMap,
      roughness: 0.86,
      metalness: 0.08
    });
    const lineWhite = new THREE.MeshBasicMaterial({ map: wornWhiteTex, color: 0xf8fafc });
    const lineYellow = new THREE.MeshBasicMaterial({ map: wornYellowTex, color: 0xfacc15 });
    const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    const curbStripeMat = new THREE.MeshStandardMaterial({ map: curbStripeTex, roughness: 0.78 });
    const concreteBevelMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc3, roughness: 0.86 });

    // North-South Roads
    for (const rx of NS_ROADS) {
      const rw = roadWidthAt(rx);
      const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(rw, 832), asphaltMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(rx, 0.002, 0);
      rMesh.receiveShadow = true;
      scene.add(rMesh);

      for (const off of [-0.18, 0.18]) {
        const yS = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 816), lineYellow);
        yS.rotation.x = -Math.PI / 2;
        yS.position.set(rx + off, 0.013, 0);
        scene.add(yS);
      }
      // Edge shoulder crisp white lines
      for (const off of [-(rw * 0.5 - 0.55), rw * 0.5 - 0.55]) {
        const eS = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 816), lineWhite);
        eS.rotation.x = -Math.PI / 2;
        eS.position.set(rx + off, 0.012, 0);
        scene.add(eS);
      }
      // Dashed lane dividers on wide roads
      if (rw >= 22) {
        const dashGeo = new THREE.PlaneGeometry(0.16, 4.2);
        const dashes = [];
        for (let z = -392; z <= 392; z += 14) {
          dashes.push([rx - 4.8, z], [rx + 4.8, z]);
        }
        const dm = new THREE.InstancedMesh(dashGeo, lineWhite, dashes.length);
        dashes.forEach(([dx, dz], i) => {
          mtnDummy.position.set(dx, 0.014, dz);
          mtnDummy.rotation.set(-Math.PI / 2, 0, 0);
          mtnDummy.scale.set(1, 1, 1);
          mtnDummy.updateMatrix();
          dm.setMatrixAt(i, mtnDummy.matrix);
        });
        scene.add(dm);
      }
    }

    // East-West Roads (rotated geometry so rubber tire tracks align along each lane!)
    for (const rz of EW_ROADS) {
      const rw = roadWidthAt(rz);
      const ewGeo = new THREE.PlaneGeometry(rw, 832);
      ewGeo.rotateX(-Math.PI / 2);
      ewGeo.rotateY(Math.PI / 2);
      const rMesh = new THREE.Mesh(ewGeo, asphaltMat);
      rMesh.position.set(0, 0.004, rz);
      rMesh.receiveShadow = true;
      scene.add(rMesh);

      for (const off of [-0.18, 0.18]) {
        const yS = new THREE.Mesh(new THREE.PlaneGeometry(816, 0.16), lineYellow);
        yS.rotation.x = -Math.PI / 2;
        yS.position.set(0, 0.014, rz + off);
        scene.add(yS);
      }
    }

    // Zebra crosswalks at Downtown & Central Avenue intersections (1 draw call!)
    const zCrossCenters = [
      [0, 0], [0, 120], [0, -120], [0, 260],
      [-120, 0], [120, 0], [-120, 120], [120, 120]
    ];
    const zebraBars = [];
    for (const [ix, iz] of zCrossCenters) {
      const rwX = roadWidthAt(ix);
      const rwZ = roadWidthAt(iz);
      // North & South crosswalks across NS road
      for (const side of [-1, 1]) {
        const cz = iz + side * (rwZ * 0.5 + 2.2);
        for (let sx = -rwX * 0.5 + 1.6; sx <= rwX * 0.5 - 1.6; sx += 1.8) {
          zebraBars.push([ix + sx, cz, 0.85, 3.2]);
        }
      }
      // West & East crosswalks across EW road
      for (const side of [-1, 1]) {
        const cx = ix + side * (rwX * 0.5 + 2.2);
        for (let sz = -rwZ * 0.5 + 1.6; sz <= rwZ * 0.5 - 1.6; sz += 1.8) {
          zebraBars.push([cx, iz + sz, 3.2, 0.85]);
        }
      }
    }
    const zGeo = new THREE.PlaneGeometry(1, 1);
    const zInst = new THREE.InstancedMesh(zGeo, zebraMat, zebraBars.length);
    zebraBars.forEach(([zx, zz, zw, zl], i) => {
      mtnDummy.position.set(zx, 0.016, zz);
      mtnDummy.rotation.set(-Math.PI / 2, 0, 0);
      mtnDummy.scale.set(zw, zl, 1);
      mtnDummy.updateMatrix();
      zInst.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(zInst);

    // Red-white painted corner curb stripes around Downtown intersections (1 draw call!)
    const cornerCurbs = [];
    for (const [ix, iz] of zCrossCenters) {
      const hx = roadWidthAt(ix) * 0.5 + 0.4;
      const hz = roadWidthAt(iz) * 0.5 + 0.4;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          cornerCurbs.push([ix + sx * (hx + 3.2), iz + sz * hz, 6.2, 0.36]);
          cornerCurbs.push([ix + sx * hx, iz + sz * (hz + 3.2), 0.36, 6.2]);
        }
      }
    }
    const ccGeo = new THREE.BoxGeometry(1, 0.28, 1);
    const ccInst = new THREE.InstancedMesh(ccGeo, curbStripeMat, cornerCurbs.length);
    cornerCurbs.forEach(([cx, cz, cw, cl], i) => {
      mtnDummy.position.set(cx, 0.14, cz);
      mtnDummy.rotation.set(0, 0, 0);
      mtnDummy.scale.set(cw, 1, cl);
      mtnDummy.updateMatrix();
      ccInst.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(ccInst);

    // Drift Arena / Skidpad Plaza at (260, 260) — CarX Street style playground!
    const driftPad = new THREE.Mesh(
      new THREE.CylinderGeometry(58, 58, 0.04, 48),
      asphaltMat
    );
    driftPad.position.set(260, 0.01, 260);
    driftPad.receiveShadow = true;
    scene.add(driftPad);

    const dRing1 = new THREE.Mesh(new THREE.RingGeometry(20, 21.6, 48), lineYellow);
    dRing1.rotation.x = -Math.PI / 2;
    dRing1.position.set(260, 0.04, 260);
    const dRing2 = new THREE.Mesh(new THREE.RingGeometry(42, 43.4, 48), lineWhite);
    dRing2.rotation.x = -Math.PI / 2;
    dRing2.position.set(260, 0.04, 260);
    const dRingCenter = new THREE.Mesh(
      new THREE.RingGeometry(8.5, 9.6, 36),
      new THREE.MeshBasicMaterial({ color: 0x14b8a6 })
    );
    dRingCenter.rotation.x = -Math.PI / 2;
    dRingCenter.position.set(260, 0.042, 260);
    scene.add(dRing1, dRing2, dRingCenter);

    // Center drift monument sculpture & curbing island
    const dIsland = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.6, 0.36, 28),
      concreteBevelMat
    );
    dIsland.position.set(260, 0.18, 260);
    const dCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.6, 0),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.8 })
    );
    dCore.position.set(260, 4.2, 260);
    const dPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.8, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 })
    );
    dPlinth.position.set(260, 1.2, 260);
    scene.add(dIsland, dPlinth, dCore);
    staticColliders.push(makeStaticOBB(260, 260, 14, 14, 0, "island"));

    // Tire barrier stacks encircling Drift Plaza (leaving 4 road entry gaps!)
    const tireWallRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.85 });
    const tireWallWht = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
    const redBarriers = [];
    const whtBarriers = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      // Leave clean entry openings aligned with N/S/E/W roads
      const deg = ((a * 180) / Math.PI + 360) % 360;
      const nearEntry = [0, 90, 180, 270].some((g) => Math.min(Math.abs(deg - g), 360 - Math.abs(deg - g)) < 16);
      if (nearEntry) continue;
      const bx = 260 + Math.cos(a) * 56.5;
      const bz = 260 + Math.sin(a) * 56.5;
      if (i % 2 === 0) redBarriers.push([bx, bz, a]);
      else whtBarriers.push([bx, bz, a]);
    }
    const tbGeo = new THREE.BoxGeometry(3.2, 1.05, 1.1);
    const tbRedInst = new THREE.InstancedMesh(tbGeo, tireWallRed, redBarriers.length);
    const tbWhtInst = new THREE.InstancedMesh(tbGeo, tireWallWht, whtBarriers.length);
    redBarriers.forEach(([bx, bz, a], i) => {
      mtnDummy.position.set(bx, 0.52, bz);
      mtnDummy.rotation.set(0, -a + Math.PI / 2, 0);
      mtnDummy.scale.set(1, 1, 1);
      mtnDummy.updateMatrix();
      tbRedInst.setMatrixAt(i, mtnDummy.matrix);
    });
    whtBarriers.forEach(([bx, bz, a], i) => {
      mtnDummy.position.set(bx, 0.52, bz);
      mtnDummy.rotation.set(0, -a + Math.PI / 2, 0);
      mtnDummy.scale.set(1, 1, 1);
      mtnDummy.updateMatrix();
      tbWhtInst.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(tbRedInst, tbWhtInst);

    // 4 Tall Stadium Floodlight Towers framing Drift Plaza
    const towerPoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.35 });
    const floodMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde68a, emissiveIntensity: 2.2 });
    for (const [tx, tz] of [[214, 214], [306, 214], [214, 306], [306, 306]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 22, 8), towerPoleMat);
      pole.position.set(tx, 11, tz);
      const head = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 0.9), floodMat);
      head.position.set(tx, 22.2, tz);
      head.lookAt(260, 2, 260);
      scene.add(pole, head);
    }

    // Sunset Boardwalk Pier & Ferris Wheel jutting into the Pacific ocean at z = -120!
    const pierDeck = new THREE.Mesh(
      new THREE.BoxGeometry(78, 0.7, 16),
      new THREE.MeshStandardMaterial({ color: 0x8b6239, roughness: 0.88 })
    );
    pierDeck.position.set(-468, 1.2, -120);
    pierDeck.receiveShadow = true;
    scene.add(pierDeck);
    // Pier wooden support pilings
    const pilingGeo = new THREE.CylinderGeometry(0.32, 0.38, 4.2, 8);
    const pilingMat = new THREE.MeshStandardMaterial({ color: 0x4a321c, roughness: 0.95 });
    const pilings = new THREE.InstancedMesh(pilingGeo, pilingMat, 16);
    let pIdx = 0;
    for (let px = -436; px >= -502; px -= 9.4) {
      for (const pz of [-126.5, -113.5]) {
        if (pIdx >= 16) break;
        mtnDummy.position.set(px, -0.7, pz);
        mtnDummy.rotation.set(0, 0, 0);
        mtnDummy.scale.set(1, 1, 1);
        mtnDummy.updateMatrix();
        pilings.setMatrixAt(pIdx++, mtnDummy.matrix);
      }
    }
    scene.add(pilings);
    // Pier warm glowing railing lanterns
    const pierBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff7ed, emissive: 0xfb923c, emissiveIntensity: 1.9 });
    const pierPosts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 6), towerPoleMat, 12);
    const pierBulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6), pierBulbMat, 12);
    let pb = 0;
    for (let px = -440; px >= -498; px -= 11.5) {
      for (const pz of [-127.4, -112.6]) {
        if (pb >= 12) break;
        mtnDummy.position.set(px, 3.1, pz);
        mtnDummy.rotation.set(0, 0, 0);
        mtnDummy.scale.set(1, 1, 1);
        mtnDummy.updateMatrix();
        pierPosts.setMatrixAt(pb, mtnDummy.matrix);
        mtnDummy.position.set(px, 4.85, pz);
        mtnDummy.updateMatrix();
        pierBulbs.setMatrixAt(pb, mtnDummy.matrix);
        pb++;
      }
    }
    scene.add(pierPosts, pierBulbs);
    // Iconic Sunset Pier Ferris Wheel silhouette
    const ferrisRing = new THREE.Mesh(
      new THREE.TorusGeometry(18, 0.65, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.75, roughness: 0.35, metalness: 0.5 })
    );
    ferrisRing.position.set(-496, 22, -120);
    ferrisRing.rotation.y = Math.PI / 2;
    const ferrisHub = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 3.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.85 })
    );
    ferrisHub.rotation.x = Math.PI / 2;
    ferrisHub.position.set(-496, 22, -120);
    const legGeo = new THREE.BoxGeometry(0.9, 23, 0.9);
    const legL = new THREE.Mesh(legGeo, towerPoleMat); legL.position.set(-496, 11, -126); legL.rotation.x = 0.25;
    const legR = new THREE.Mesh(legGeo, towerPoleMat); legR.position.set(-496, 11, -114); legR.rotation.x = -0.25;
    scene.add(ferrisRing, ferrisHub, legL, legR);

    // Tall Coastal California Palm Trees lining Sunset Coast Highway (x = -416) & Beach!
    const palmPositions = [];
    for (let z = -370; z <= 370; z += 26) {
      if (Math.abs(z - -120) < 18) continue; // Keep pier entrance wide open
      palmPositions.push([-415.5, z, 0.95 + (Math.abs(z) % 5) * 0.08]);
      if (z % 52 === 0) palmPositions.push([-428, z + 12, 1.05]);
    }
    const palmTrunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.34, 11.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.94 }),
      palmPositions.length
    );
    const palmCrownInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(3.4, 2.2, 7),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 }),
      palmPositions.length
    );
    palmPositions.forEach(([px, pz, sc], i) => {
      const lean = (i % 2 === 0 ? 1 : -1) * 0.07;
      mtnDummy.position.set(px, 5.6 * sc, pz);
      mtnDummy.rotation.set(lean * 0.5, i * 0.9, lean);
      mtnDummy.scale.set(sc, sc, sc);
      mtnDummy.updateMatrix();
      palmTrunkInst.setMatrixAt(i, mtnDummy.matrix);

      mtnDummy.position.set(px - lean * 5.2, 11.2 * sc, pz + lean * 2.2);
      mtnDummy.rotation.set(Math.PI, i * 1.1, 0);
      mtnDummy.scale.set(sc * 1.15, sc * 0.85, sc * 1.15);
      mtnDummy.updateMatrix();
      palmCrownInst.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(palmTrunkInst, palmCrownInst);

    // Ring Expressway Concrete Jersey Guardrail Barriers along outer edge
    const barrierPts = [];
    for (let z = -392; z <= 392; z += 18) {
      barrierPts.push([413.5, z, 0], [-413.5, z, 0]);
    }
    for (let x = -392; x <= 392; x += 18) {
      barrierPts.push([x, 413.5, Math.PI / 2], [x, -413.5, Math.PI / 2]);
    }
    const jerseyInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.55, 0.92, 12.5),
      concreteBevelMat,
      barrierPts.length
    );
    barrierPts.forEach(([bx, bz, ry], i) => {
      mtnDummy.position.set(bx, 0.46, bz);
      mtnDummy.rotation.set(0, ry, 0);
      mtnDummy.scale.set(1, 1, 1);
      mtnDummy.updateMatrix();
      jerseyInst.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(jerseyInst);

    // Parking Plaza markings right off Central Boulevard (x = -10.8, z = 19..32)
    for (const z of [19.4, 22.4, 25.6, 28.6, 32.0]) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.14), lineWhite);
      tick.rotation.x = -Math.PI / 2;
      tick.position.set(-10.8, 0.018, z);
      scene.add(tick);
    }

    // 3 Functional Gas Station Canopies across the map
    for (const gs of GAS_STATIONS) {
      scene.add(createGasStationMesh(gs.x, gs.z));
    }

    // Overhead Highway Gantries introducing districts
    scene.add(createHighwaySign(0, 85, 0, "DOWNTOWN", "↑ RING HIGHWAY  SPEED 110", "#0284c7"));
    scene.add(createHighwaySign(0, 175, 0, "GAS STATION", "← FUEL BAY 75m", "#15803d"));
    scene.add(createHighwaySign(0, 345, 0, "RING EXPRESSWAY", "← COAST   DRIFT PLAZA →", "#0369a1"));
    scene.add(createHighwaySign(-260, -190, 0, "SUNSET COAST", "← BEACH   FUEL →", "#0284c7"));
    scene.add(createHighwaySign(260, 185, 0, "DRIFT PLAZA", "↑ OPEN SKIDPAD", "#b45309"));
    scene.add(createHighwaySign(-120, 400, Math.PI / 2, "NORTH RING", "EXPRESSWAY LOOP", "#0f766e"));

    // 5. Instanced City Blocks with 3 distinct 512x512 facades & rooftop details
    const facadeMats = [
      new THREE.MeshStandardMaterial({ map: T.createBuildingFacade512("glass_office"), roughness: 0.25, metalness: 0.72 }),
      new THREE.MeshStandardMaterial({ map: T.createBuildingFacade512("warm_apartment"), roughness: 0.72, metalness: 0.08 }),
      new THREE.MeshStandardMaterial({ map: T.createBuildingFacade512("retail"), roughness: 0.74, metalness: 0.08 })
    ];
    const bldgBins = [[], [], []];
    const treePts = [];
    const lampPts = [];
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.9 });
    const curbSidewalks = [];

    for (let ix = 0; ix < NS_ROADS.length - 1; ix++) {
      const x0 = NS_ROADS[ix] + roadWidthAt(NS_ROADS[ix]) * 0.5;
      const x1 = NS_ROADS[ix + 1] - roadWidthAt(NS_ROADS[ix + 1]) * 0.5;
      const bw = x1 - x0;
      const cx = (x0 + x1) * 0.5;

      for (let iz = 0; iz < EW_ROADS.length - 1; iz++) {
        const z0 = EW_ROADS[iz] + roadWidthAt(EW_ROADS[iz]) * 0.5;
        const z1 = EW_ROADS[iz + 1] - roadWidthAt(EW_ROADS[iz + 1]) * 0.5;
        const bl = z1 - z0;
        const cz = (z0 + z1) * 0.5;

        // Keep Drift Plaza open!
        if (Math.hypot(cx - 260, cz - 260) < 110) continue;
        // Keep Parking Plaza approach & Gas Station aprons clear!
        if (cx > -90 && cx < 90 && cz > 10 && cz < 90) {
          // Only put compact background block on East side of Parking Plaza
          if (cx < 0) {
            // West block behind parking bays left mostly open with safe curb backdrop
            curbSidewalks.push([x0 + 36, cz, bw - 22, bl - 14]);
            treePts.push([x0 + 18, z0 + 16, 1.0], [x0 + 18, z1 - 16, 1.05]);
            continue;
          }
        }
        // Keep Gas Station clear
        const nearGas = GAS_STATIONS.some((g) => Math.abs(g.x - x1) < 28 && g.z > z0 && g.z < z1);
        if (nearGas) {
          treePts.push([cx - 22, cz - 26, 0.95], [cx - 22, cz + 26, 1.0]);
          continue;
        }

        // Raised block sidewalk slab
        curbSidewalks.push([cx, cz, bw - 4, bl - 4]);

        // Place 2–3 architectural buildings inside each block
        const isCoast = cx < -240;
        const isDowntown = Math.abs(cx) < 160 && Math.abs(cz) < 160;
        const bCount = isCoast ? 2 : 3;
        for (let k = 0; k < bCount; k++) {
          const hash = Math.abs((ix * 31 + iz * 17 + k * 13));
          const binIdx = hash % facadeMats.length;
          const ox = ((k === 0 ? -1 : k === 1 ? 1 : 0) * (bw * 0.24));
          const oz = (k === 2 ? bw * 0.22 : -bw * 0.16) * (hash % 2 === 0 ? 1 : -1);
          const w = 22 + (hash % 14);
          const l = 22 + ((hash * 3) % 16);
          const h = isDowntown ? 22 + (hash % 36) : isCoast ? 9 + (hash % 14) : 12 + (hash % 20);
          bldgBins[binIdx].push([cx + ox, cz + oz, w, h, l]);
          staticColliders.push(makeStaticOBB(cx + ox, cz + oz, w, l, 0, "building"));
        }

        // Lush trees lining block corners
        treePts.push(
          [x0 + 6, z0 + 6, 1.0],
          [x1 - 6, z0 + 6, 1.05],
          [x0 + 6, z1 - 6, 0.95],
          [x1 - 6, z1 - 6, 1.1]
        );
        // Street lamps facing the avenues
        lampPts.push([x0 + 1.8, cz - 24], [x1 - 1.8, cz + 24]);
      }
    }

    // Build instanced raised sidewalks with beveled concrete curb lip
    const swGeo = new THREE.BoxGeometry(1, 0.22, 1);
    const swInst = new THREE.InstancedMesh(swGeo, sidewalkMat, curbSidewalks.length);
    swInst.receiveShadow = true;
    const swLipInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 1), concreteBevelMat, curbSidewalks.length);
    swLipInst.receiveShadow = true;
    curbSidewalks.forEach(([sx, sz, sw, sl], i) => {
      mtnDummy.position.set(sx, 0.11, sz);
      mtnDummy.rotation.set(0, 0, 0);
      mtnDummy.scale.set(sw, 1, sl);
      mtnDummy.updateMatrix();
      swInst.setMatrixAt(i, mtnDummy.matrix);

      mtnDummy.position.set(sx, 0.24, sz);
      mtnDummy.scale.set(Math.max(1, sw - 0.35), 1, Math.max(1, sl - 0.35));
      mtnDummy.updateMatrix();
      swLipInst.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(swInst, swLipInst);

    // Build instanced buildings (3 draw calls for the skyline + 2 draw calls for parapet lips & rooftop AC boxes!)
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const allBldgs = [];
    bldgBins.forEach((list, idx) => {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(boxGeo, facadeMats[idx], list.length);
      inst.castShadow = false; // keeps 1024x1024 shadow pass crisp & fast on mobile GPUs
      inst.receiveShadow = true;
      list.forEach(([bx, bz, bw, bh, bl], i) => {
        mtnDummy.position.set(bx, bh * 0.5 + 0.2, bz);
        mtnDummy.rotation.set(0, 0, 0);
        mtnDummy.scale.set(bw, bh, bl);
        mtnDummy.updateMatrix();
        inst.setMatrixAt(i, mtnDummy.matrix);
        allBldgs.push([bx, bz, bw, bh, bl]);
      });
      scene.add(inst);
    });

    if (allBldgs.length) {
      const parapetMat = new THREE.MeshStandardMaterial({ color: 0x4b4642, roughness: 0.85, metalness: 0.12 });
      const acMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.55, metalness: 0.45 });
      const parapetInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.85, 1), parapetMat, allBldgs.length);
      const acInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), acMat, allBldgs.length);
      const neonBands = [];
      allBldgs.forEach(([bx, bz, bw, bh, bl], i) => {
        // Rooftop parapet lip covering top face cleanly
        mtnDummy.position.set(bx, bh + 0.55, bz);
        mtnDummy.rotation.set(0, 0, 0);
        mtnDummy.scale.set(bw + 0.65, 1, bl + 0.65);
        mtnDummy.updateMatrix();
        parapetInst.setMatrixAt(i, mtnDummy.matrix);

        // Rooftop mechanical AC penthouse box
        const acW = 3.2 + (i % 3) * 1.1;
        const acL = 2.8 + ((i * 3) % 3) * 0.9;
        const acH = 1.6 + (i % 2) * 0.9;
        mtnDummy.position.set(bx + (i % 2 === 0 ? 1 : -1) * (bw * 0.18), bh + 0.95 + acH * 0.5, bz - bl * 0.12);
        mtnDummy.scale.set(acW, acH, acL);
        mtnDummy.updateMatrix();
        acInst.setMatrixAt(i, mtnDummy.matrix);

        if (bh >= 26) neonBands.push([bx, bz, bw, bh, bl]);
      });
      scene.add(parapetInst, acInst);

      // Subtle golden-hour / dusk CarX Street glowing skyline crown strips on tall towers!
      if (neonBands.length) {
        const cyanBand = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5 });
        const goldBand = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.5 });
        const cList = neonBands.filter((_, i) => i % 2 === 0);
        const gList = neonBands.filter((_, i) => i % 2 === 1);
        if (cList.length) {
          const cInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.42, 1), cyanBand, cList.length);
          cList.forEach(([bx, bz, bw, bh, bl], i) => {
            mtnDummy.position.set(bx, bh + 0.08, bz);
            mtnDummy.rotation.set(0, 0, 0);
            mtnDummy.scale.set(bw + 0.85, 1, bl + 0.85);
            mtnDummy.updateMatrix();
            cInst.setMatrixAt(i, mtnDummy.matrix);
          });
          scene.add(cInst);
        }
        if (gList.length) {
          const gInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.42, 1), goldBand, gList.length);
          gList.forEach(([bx, bz, bw, bh, bl], i) => {
            mtnDummy.position.set(bx, bh + 0.08, bz);
            mtnDummy.rotation.set(0, 0, 0);
            mtnDummy.scale.set(bw + 0.85, 1, bl + 0.85);
            mtnDummy.updateMatrix();
            gInst.setMatrixAt(i, mtnDummy.matrix);
          });
          scene.add(gInst);
        }
      }
    }

    // Build instanced trees (2 draw calls for 200+ trees!)
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.34, 2.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 }),
      treePts.length
    );
    const crownInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.85, 0),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78 }),
      treePts.length
    );
    treePts.forEach(([tx, tz, sc], i) => {
      mtnDummy.position.set(tx, 1.25 * sc, tz);
      mtnDummy.rotation.set(0, i * 0.7, 0);
      mtnDummy.scale.setScalar(sc);
      mtnDummy.updateMatrix();
      trunkInst.setMatrixAt(i, mtnDummy.matrix);

      mtnDummy.position.set(tx, 3.6 * sc, tz);
      mtnDummy.updateMatrix();
      crownInst.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(trunkInst, crownInst);

    // Build instanced street lamps (2 draw calls!)
    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.09, 0.14, 6.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 }),
      lampPts.length
    );
    const bulbInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.8, 0.14, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 0.9 }),
      lampPts.length
    );
    lampPts.forEach(([lx, lz], i) => {
      mtnDummy.position.set(lx, 3.1, lz);
      mtnDummy.rotation.set(0, 0, 0);
      mtnDummy.scale.set(1, 1, 1);
      mtnDummy.updateMatrix();
      poleInst.setMatrixAt(i, mtnDummy.matrix);

      mtnDummy.position.set(lx, 6.2, lz);
      mtnDummy.updateMatrix();
      bulbInst.setMatrixAt(i, mtnDummy.matrix);
    });
    scene.add(poleInst, bulbInst);

    // Subtle guardrails / outer map boundaries
    const b = 422;
    staticColliders.push(
      makeStaticOBB(0, b, 860, 2, 0, "wall"),
      makeStaticOBB(0, -b, 860, 2, 0, "wall"),
      makeStaticOBB(b, 0, 2, 860, 0, "wall"),
      makeStaticOBB(-b, 0, 2, 860, 0, "wall")
    );

    // West backdrop curb right behind Mission 2 parking bay with red-white stripe trim
    const westBayCurb = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.24, 24),
      sidewalkMat
    );
    westBayCurb.position.set(-16.2, 0.12, 24.5);
    const westBayStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.26, 24),
      curbStripeMat
    );
    westBayStripe.position.set(-14.28, 0.13, 24.5);
    scene.add(westBayCurb, westBayStripe);
    staticColliders.push(makeStaticOBB(-16.2, 24.5, 3.8, 24, 0, "curb"));

    return {
      staticColliders,
      gasStations: GAS_STATIONS,
      nsRoads: NS_ROADS,
      ewRoads: EW_ROADS
    };
  }

  window.ApexCityMap = {
    NS_ROADS,
    EW_ROADS,
    GAS_STATIONS,
    getDistrictName,
    buildOpenWorldMap
  };
})();
