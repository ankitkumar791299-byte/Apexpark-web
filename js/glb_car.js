(function () {
  "use strict";

  const { VEHICLE_SPEC } = window.ApexPhysics;
  const T = window.ApexTextures;

  // Registered offline GLB player vehicles (flip yawOffsetRad to Math.PI if a model faces backward)
  const GLB_VEHICLES = {
    HATCHBACK: {
      id: "HATCHBACK",
      shortLabel: "HATCH",
      displayName: "Hatchback",
      url: "./models/hatchback.glb",
      targetLength: 4.05,
      yawOffsetRad: 0,
      fallbackStyle: "sedan",
      fallbackColor: 0x14b8a6
    },
    COUPE: {
      id: "COUPE",
      shortLabel: "COUPE",
      displayName: "Coupe",
      url: "./models/coupe.glb",
      targetLength: 4.45,
      yawOffsetRad: 0,
      fallbackStyle: "coupe",
      fallbackColor: 0xef4444
    }
  };

  const GLB_VEHICLE_ORDER = ["HATCHBACK", "COUPE"];

  const WHEEL_PATTERNS = {
    fl: /(?:^|[^a-z0-9])(wheel[._-]?fl|fl[._-]?wheel|front[._-]?left(?:[._-]?wheel)?|wheel[._-]?front[._-]?left|lf)(?:[^a-z0-9]|$)/i,
    fr: /(?:^|[^a-z0-9])(wheel[._-]?fr|fr[._-]?wheel|front[._-]?right(?:[._-]?wheel)?|wheel[._-]?front[._-]?right|rf)(?:[^a-z0-9]|$)/i,
    rl: /(?:^|[^a-z0-9])(wheel[._-]?rl|rl[._-]?wheel|rear[._-]?left(?:[._-]?wheel)?|wheel[._-]?rear[._-]?left|lr)(?:[^a-z0-9]|$)/i,
    rr: /(?:^|[^a-z0-9])(wheel[._-]?rr|rr[._-]?wheel|rear[._-]?right(?:[._-]?wheel)?|wheel[._-]?rear[._-]?right|rr)(?:[^a-z0-9]|$)/i
  };

  const GLASS_RE = /glass|window|windshield|windscreen|visor|glazing/i;
  const TIRE_RE = /tire|tyre|rubber|wheel/i;
  const BRAKE_LIGHT_RE = /tail|brake|stop[_-]?light|taillight/i;

  let sharedShadowTex = null;
  function getContactShadowTex() {
    if (!sharedShadowTex) sharedShadowTex = T.createContactShadowTexture();
    return sharedShadowTex;
  }

  function createContactShadowQuad() {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 5.05),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTex(),
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    return sh;
  }

  function makeDummyWheelPivot() {
    return { steerPivot: new THREE.Group(), spinGroup: new THREE.Group(), radius: VEHICLE_SPEC.wheelRadius, active: false };
  }

  function upgradeMaterialForGoldenHour(rawMat, meshName, taillightMats) {
    if (!rawMat) return rawMat;
    const matName = rawMat.name || "";
    const combinedName = `${matName} ${meshName || ""}`;
    const isGlass = GLASS_RE.test(combinedName) || (rawMat.transparent && (rawMat.opacity || 1) < 0.88);
    const isTire = TIRE_RE.test(combinedName);
    const isBrake = BRAKE_LIGHT_RE.test(combinedName);

    let mat = rawMat;
    // Upgrade flat/legacy materials to MeshStandardMaterial for golden-hour PBR reflections
    if (!mat.isMeshStandardMaterial && !mat.isMeshPhysicalMaterial) {
      mat = new THREE.MeshStandardMaterial({
        name: matName,
        color: rawMat.color ? rawMat.color.clone() : new THREE.Color(0xcbd5e1),
        map: rawMat.map || null,
        transparent: Boolean(rawMat.transparent),
        opacity: typeof rawMat.opacity === "number" ? rawMat.opacity : 1.0,
        roughness: isGlass ? 0.08 : isTire ? 0.86 : 0.28,
        metalness: isGlass ? 0.9 : isTire ? 0.06 : 0.55
      });
    } else {
      // Clone only when modifying shared material properties
      mat = mat.clone();
    }

    if (mat.map) {
      mat.map.anisotropy = 4;
    }

    if (isGlass) {
      mat.roughness = Math.min(typeof mat.roughness === "number" ? mat.roughness : 0.08, 0.12);
      mat.metalness = Math.max(typeof mat.metalness === "number" ? mat.metalness : 0.9, 0.82);
    } else if (!isTire) {
      // Keep car paint crisp and realistic (roughness >= 0.18)
      mat.roughness = Math.max(typeof mat.roughness === "number" ? mat.roughness : 0.24, 0.18);
    }

    if (isBrake) {
      mat.emissive = new THREE.Color(0xff2d20);
      mat.emissiveIntensity = 0.45;
      taillightMats.push(mat);
    }

    return mat;
  }

  function hasMatchingAncestor(node, matchedSet) {
    let cur = node.parent;
    while (cur) {
      if (matchedSet.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  }

  function findWheelsByName(root) {
    const found = { fl: null, fr: null, rl: null, rr: null };
    const matchedSet = new Set();

    root.traverse((obj) => {
      if (!obj.name || obj === root) return;
      for (const slot of ["fl", "fr", "rl", "rr"]) {
        if (found[slot]) continue;
        if (WHEEL_PATTERNS[slot].test(obj.name)) {
          if (!hasMatchingAncestor(obj, matchedSet)) {
            found[slot] = obj;
            matchedSet.add(obj);
          }
          break;
        }
      }
    });

    return found;
  }

  function findWheelsByGeometryFallback(root, existingFound) {
    const found = Object.assign({ fl: null, fr: null, rl: null, rr: null }, existingFound);
    const usedNodes = new Set(Object.values(found).filter(Boolean));
    const candidates = [];
    const tmpBox = new THREE.Box3();
    const tmpSize = new THREE.Vector3();
    const tmpCenter = new THREE.Vector3();

    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      if (!obj.isMesh || usedNodes.has(obj) || hasMatchingAncestor(obj, usedNodes)) return;
      tmpBox.setFromObject(obj);
      if (tmpBox.isEmpty()) return;
      tmpBox.getSize(tmpSize);
      tmpBox.getCenter(tmpCenter);

      const maxDim = Math.max(tmpSize.y, tmpSize.z);
      const minDim = Math.min(tmpSize.x, tmpSize.y, tmpSize.z);
      const circularity = Math.abs(tmpSize.y - tmpSize.z) / Math.max(0.001, maxDim);

      const nearGround = tmpBox.min.y <= 0.24 && tmpBox.min.y >= -0.15;
      const wheelSized = maxDim >= 0.34 && maxDim <= 1.15 && minDim >= 0.08 && minDim <= 0.58;
      const nearCorner = Math.abs(tmpCenter.x) >= 0.35 && Math.abs(tmpCenter.z) >= 0.45;

      if (nearGround && wheelSized && circularity < 0.38 && nearCorner) {
        candidates.push({
          obj,
          minY: tmpBox.min.y,
          cx: tmpCenter.x,
          cz: tmpCenter.z,
          score: Math.abs(tmpBox.min.y) * 2.0 + circularity
        });
      }
    });

    // Pick lowest, most circular corner candidate for each missing quadrant
    // Local car frame: +Z forward, +X left, -X right
    candidates.sort((a, b) => a.score - b.score);
    for (const c of candidates) {
      let slot = null;
      if (c.cx > 0 && c.cz > 0) slot = "fl";
      else if (c.cx < 0 && c.cz > 0) slot = "fr";
      else if (c.cx > 0 && c.cz < 0) slot = "rl";
      else if (c.cx < 0 && c.cz < 0) slot = "rr";
      if (slot && !found[slot]) {
        found[slot] = c.obj;
        usedNodes.add(c.obj);
      }
    }

    return found;
  }

  function rigGltfVehicle(gltfScene, cfg) {
    const root = new THREE.Group();
    root.name = `glb_root_${cfg.id}`;

    // Contact shadow quad sits at y = 0.03 beneath the model
    root.add(createContactShadowQuad());

    const chassis = new THREE.Group();
    chassis.name = `glb_chassis_${cfg.id}`;
    root.add(chassis);

    const modelWrapper = new THREE.Group();
    modelWrapper.name = `glb_wrapper_${cfg.id}`;
    modelWrapper.add(gltfScene);

    // Apply optional per-car heading offset (flip to Math.PI if nose faces backward)
    gltfScene.rotation.y = cfg.yawOffsetRad || 0;
    modelWrapper.updateMatrixWorld(true);

    // Auto-orient if longest horizontal axis is X instead of Z
    const rawBox = new THREE.Box3().setFromObject(modelWrapper);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    if (rawSize.x <= 0.001 && rawSize.z <= 0.001) {
      throw new Error(`GLB model ${cfg.url} has empty bounding box`);
    }
    if (rawSize.x > rawSize.z * 1.05) {
      gltfScene.rotation.y += Math.PI / 2;
      modelWrapper.updateMatrixWorld(true);
      rawBox.setFromObject(modelWrapper);
      rawBox.getSize(rawSize);
    }

    // Scale uniformly so longest horizontal axis matches target length
    const longestHoriz = Math.max(rawSize.x, rawSize.z);
    const scaleFactor = cfg.targetLength / longestHoriz;
    modelWrapper.scale.setScalar(scaleFactor);
    modelWrapper.updateMatrixWorld(true);

    // Center X and Z at 0, and seat box.min.y cleanly at y = 0.0 m
    const alignedBox = new THREE.Box3().setFromObject(modelWrapper);
    const alignedCenter = new THREE.Vector3();
    alignedBox.getCenter(alignedCenter);
    modelWrapper.position.x -= alignedCenter.x;
    modelWrapper.position.z -= alignedCenter.z;
    modelWrapper.position.y -= alignedBox.min.y;
    modelWrapper.updateMatrixWorld(true);

    // Configure shadows and upgrade materials for golden-hour PBR rendering
    const taillightMats = [];
    modelWrapper.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = false;
      if (Array.isArray(node.material)) {
        node.material = node.material.map((m) => upgradeMaterialForGoldenHour(m, node.name, taillightMats));
      } else {
        node.material = upgradeMaterialForGoldenHour(node.material, node.name, taillightMats);
      }
    });

    chassis.add(modelWrapper);
    root.updateMatrixWorld(true);

    // Automatic wheel detection (name patterns first, then lowest-Y corner fallback)
    let matched = findWheelsByName(modelWrapper);
    let matchedCount = Object.values(matched).filter(Boolean).length;
    if (matchedCount < 4) {
      matched = findWheelsByGeometryFallback(modelWrapper, matched);
      matchedCount = Object.values(matched).filter(Boolean).length;
    }

    // Re-parent each detected wheel into root -> steerPivot -> spinGroup centered on its own bbox
    const wheels = {
      fl: makeDummyWheelPivot(),
      fr: makeDummyWheelPivot(),
      rl: makeDummyWheelPivot(),
      rr: makeDummyWheelPivot()
    };

    const wBox = new THREE.Box3();
    const wCenter = new THREE.Vector3();
    const wSize = new THREE.Vector3();

    for (const slot of ["fl", "fr", "rl", "rr"]) {
      const wheelObj = matched[slot];
      if (!wheelObj) continue;

      wBox.setFromObject(wheelObj);
      if (wBox.isEmpty()) continue;
      wBox.getCenter(wCenter);
      wBox.getSize(wSize);

      const radius = Math.max(0.18, Math.min(0.65, wSize.y * 0.5));
      const steerPivot = new THREE.Group();
      steerPivot.name = `steer_pivot_${slot}`;
      steerPivot.position.copy(wCenter);
      root.add(steerPivot);

      const spinGroup = new THREE.Group();
      spinGroup.name = `spin_pivot_${slot}`;
      steerPivot.add(spinGroup);

      // Preserve exact world position/orientation/scale while centering on steerPivot/spinGroup
      spinGroup.updateMatrixWorld(true);
      spinGroup.attach(wheelObj);

      wheels[slot] = { steerPivot, spinGroup, radius, active: true };
    }

    if (matchedCount === 0) {
      console.warn(
        `[ApexPark] ${cfg.id} (${cfg.url}): No separate wheel meshes detected (wheels may be fused into the body mesh). Keeping chassis animated smoothly.`
      );
    } else if (matchedCount < 4) {
      console.warn(
        `[ApexPark] ${cfg.id} (${cfg.url}): Only ${matchedCount}/4 wheel meshes detected. Missing slots will stay static while chassis drives smoothly.`
      );
    } else {
      console.info(`[ApexPark] ${cfg.id} rigged successfully with 4 rotating wheel pivots.`);
    }

    return {
      id: cfg.id,
      isGltf: true,
      root,
      chassis,
      wheels,
      spinAngles: { fl: 0, fr: 0, rl: 0, rr: 0 },
      brakeMat: taillightMats.length ? taillightMats[0] : null,
      taillightMats,
      reverseMat: null,
      blinkerLMat: null,
      blinkerRMat: null
    };
  }

  function loadGltfVehicle(vehicleId, onReady, onFallback) {
    const cfg = GLB_VEHICLES[vehicleId] || GLB_VEHICLES.HATCHBACK;
    if (!window.THREE || typeof THREE.GLTFLoader !== "function") {
      console.warn("[ApexPark] Local GLTFLoader unavailable — using procedural fallback.");
      if (onFallback) onFallback(cfg);
      return;
    }

    try {
      const loader = new THREE.GLTFLoader();
      loader.load(
        cfg.url,
        (gltf) => {
          try {
            const rig = rigGltfVehicle(gltf.scene, cfg);
            if (onReady) onReady(rig, cfg);
          } catch (err) {
            console.warn(`[ApexPark] Failed to rig ${cfg.url}, falling back to procedural car.`, err);
            if (onFallback) onFallback(cfg);
          }
        },
        undefined,
        () => {
          console.info(`[ApexPark] ${cfg.url} not found yet — using procedural ${cfg.displayName} fallback.`);
          if (onFallback) onFallback(cfg);
        }
      );
    } catch (err) {
      console.warn(`[ApexPark] GLTFLoader threw while loading ${cfg.url}, using procedural fallback.`, err);
      if (onFallback) onFallback(cfg);
    }
  }

  window.ApexGlbCar = {
    GLB_VEHICLES,
    GLB_VEHICLE_ORDER,
    loadGltfVehicle,
    rigGltfVehicle
  };
})();
