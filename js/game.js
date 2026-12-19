(function () {
  "use strict";

  const {
    FIXED_DT,
    MAX_FRAME_DT,
    CAR_PRESETS,
    VehiclePhysics,
    wrapAnglePi,
    testOBB,
    clamp
  } = window.ApexPhysics;
  const { PARKING_MISSIONS, GameWorld } = window.ApexWorld;
  const { DrivingControls } = window.ApexControls;
  const { ProceduralAudio } = window.ApexAudio;

  let wheelRimTimer = null;
  function pulseWheelRim(isLock) {
    const el = document.getElementById("wheel-visual");
    if (!el) return;
    el.classList.remove("rim-pulse", "rim-lock-pulse");
    // Force tiny style restart for consecutive ticks
    void el.offsetWidth;
    el.classList.add(isLock ? "rim-lock-pulse" : "rim-pulse");
    if (wheelRimTimer) clearTimeout(wheelRimTimer);
    wheelRimTimer = setTimeout(() => {
      el.classList.remove("rim-pulse", "rim-lock-pulse");
    }, isLock ? 180 : 95);
  }

  function invokeAndroidHaptic(name) {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.haptic === "function") {
        window.AndroidBridge.haptic(name);
        return true;
      }
      if (window.AndroidHaptics && typeof window.AndroidHaptics[name] === "function") {
        window.AndroidHaptics[name]();
        return true;
      }
    } catch (_) {}
    return false;
  }

  const haptics = {
    tick() {
      if (!invokeAndroidHaptic("tick")) {
        pulseWheelRim(false);
        if (typeof audio !== "undefined" && audio) audio.playTick();
      }
    },
    lockStop() {
      if (!invokeAndroidHaptic("lockStop")) {
        pulseWheelRim(true);
      }
    },
    gearShift() { invokeAndroidHaptic("gearShift"); },
    bump() { invokeAndroidHaptic("bump"); },
    success() { invokeAndroidHaptic("success"); }
  };

  // DOM refs
  const canvas = document.getElementById("game-canvas");
  const impactFlash = document.getElementById("impact-flash");
  const cockpitFrame = document.getElementById("cockpit-frame");
  const toastEl = document.getElementById("toast");
  const hudEl = document.getElementById("hud");
  const homeOverlay = document.getElementById("home-overlay");

  const walletTotalEl = document.getElementById("wallet-total");
  const hudCoinsEl = document.getElementById("hud-coins");
  const btnPlay = document.getElementById("btn-play");
  const btnOpenGarage = document.getElementById("btn-open-garage");
  const activeCarSwatch = document.getElementById("active-car-swatch");
  const activeCarName = document.getElementById("active-car-name");
  const modeTiles = Array.from(document.querySelectorAll(".mode-tile"));

  const speedValueEl = document.getElementById("speed-value");
  const gearBadgeEl = document.getElementById("gear-badge");
  const missionChipEl = document.getElementById("mission-chip");
  const missionTitleEl = document.getElementById("mission-title");
  const missionTimerEl = document.getElementById("mission-timer");
  const damageFillEl = document.getElementById("damage-fill");
  const damagePctEl = document.getElementById("damage-pct");
  const fuelFillEl = document.getElementById("fuel-fill");
  const fuelPctEl = document.getElementById("fuel-pct");
  const objectivePillEl = document.getElementById("objective-pill");
  const parkStatusEl = document.getElementById("park-status");
  const parkStatusTextEl = document.getElementById("park-status-text");
  const parkProgressFillEl = document.getElementById("park-progress-fill");

  const btnCarSwitch = document.getElementById("btn-car-switch");
  const carSwitchLabel = document.getElementById("car-switch-label");
  const btnHome = document.getElementById("btn-home");
  const btnCam = document.getElementById("btn-cam");
  const btnReset = document.getElementById("btn-reset");
  const btnMute = document.getElementById("btn-mute");
  const muteIconOn = document.getElementById("mute-icon-on");
  const muteIconOff = document.getElementById("mute-icon-off");

  const resultModal = document.getElementById("result-modal");
  const resultTitle = document.getElementById("result-title");
  const resultSub = document.getElementById("result-sub");
  const resTime = document.getElementById("res-time");
  const resCoins = document.getElementById("res-coins");
  const resHull = document.getElementById("res-hull");
  const resBest = document.getElementById("res-best");
  const btnResMenu = document.getElementById("btn-res-menu");
  const btnResRetry = document.getElementById("btn-res-retry");
  const btnResNext = document.getElementById("btn-res-next");

  const garageModal = document.getElementById("garage-modal");
  const garageGrid = document.getElementById("garage-grid");
  const btnCloseGarage = document.getElementById("btn-close-garage");

  // Renderer with modern ACESFilmic tone mapping & procedural sky PMREM reflections
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.environment = window.ApexTextures.createEnvMap(renderer);
  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.2, 310);

  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  window.addEventListener("resize", handleResize);
  handleResize();

  const physics = new VehiclePhysics();
  const world = new GameWorld(scene);
  const effects = new window.ApexEffects.DrivingEffects(scene);
  const audio = new ProceduralAudio();
  const miniMap = new window.ApexMiniMap.MiniMap("minimap-canvas");
  const districtBadgeEl = document.getElementById("district-badge");

  function syncMuteIcon() {
    muteIconOn.style.display = audio.muted ? "none" : "block";
    muteIconOff.style.display = audio.muted ? "block" : "none";
  }
  syncMuteIcon();

  // Persistent wallet, unlocked cars, selected car & best scores
  function loadState() {
    const allCarIds = CAR_PRESETS.map((c) => c.id);
    try {
      const s = JSON.parse(localStorage.getItem("dr_apex_save") || "{}");
      return {
        coins: typeof s.coins === "number" ? s.coins : 60,
        unlocked: allCarIds,
        carId: s.carId || "taxi",
        best: s.best || {}
      };
    } catch (_) {
      return { coins: 60, unlocked: allCarIds, carId: "taxi", best: {} };
    }
  }
  let save = loadState();
  function persistSave() {
    try { localStorage.setItem("dr_apex_save", JSON.stringify(save)); } catch (_) {}
    walletTotalEl.textContent = String(save.coins);
    hudCoinsEl.textContent = String(save.coins + runCoins);
  }

  function applySelectedCar() {
    const preset = CAR_PRESETS.find((c) => c.id === save.carId) || CAR_PRESETS[0];
    physics.setCarPreset(preset);
    world.setPlayerCarPreset(preset);
    activeCarSwatch.style.background = preset.hex;
    activeCarName.textContent = preset.name;
  }

  // Toast helper
  let toastTimer = null;
  function showToast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms || 2000);
  }

  // Game state
  let screenMode = "menu"; // "menu" | "playing" | "result"
  let selectedMode = "parking"; // "parking" | "highway" | "fuel" | "speed" | "free"
  let parkingIdx = 0;
  let cameraMode = 0; // 0 = Chase, 1 = Cockpit/Hood, 2 = Top-Down Parking
  let runStarted = false;
  let runElapsed = 0;
  let timeLimit = 0; // 0 = count up
  let runCoins = 0;
  let parkHoldTimer = 0;
  let speedHoldTimer = 0;
  let redLightCooldown = 0;
  let blinkerTickAcc = 0;
  let blinkerTickHigh = true;
  let appPaused = false;
  const PARK_HOLD_REQ = 1.05;

  // Camera rig
  let camPos = new THREE.Vector3(-8, 4.5, -10);
  let camLook = new THREE.Vector3(-2.4, 1.0, 4);
  let camGearSwing = 1.0;
  let camShake = 0;

  const controls = new DrivingControls({
    physics,
    haptics,
    audio,
    onGearChange: (g) => showToast(g === "R" ? "Reverse camera" : "Drive gear", 1000),
    onHandbrakeChange: (on) => showToast(on ? "Handbrake ON" : "Handbrake OFF", 1000),
    onCameraCycle: () => cycleCamera(),
    onBlinkerChange: (side) => {
      if (side) showToast(side === "L" ? "Left signal" : "Right signal", 900);
    },
    onFirstInteraction: () => {
      if (screenMode === "playing" && !runStarted) runStarted = true;
    }
  });

  function cycleCamera() {
    cameraMode = (cameraMode + 1) % 3;
    cockpitFrame.classList.toggle("visible", cameraMode === 1 && screenMode === "playing");
    const names = ["Chase Camera", "Cockpit View", "Top-Down View"];
    showToast(names[cameraMode], 1200);
    haptics.gearShift();
  }

  function showMenu() {
    screenMode = "menu";
    runStarted = false;
    controls.releaseAll();
    controls.blinkerMode = null;
    controls.syncBlinkerUI();
    resultModal.classList.remove("open");
    garageModal.classList.remove("open");
    cockpitFrame.classList.remove("visible");
    hudEl.classList.add("menu-mode");
    homeOverlay.classList.remove("hidden");

    world.loadRoadMode("free");
    physics.reset(-2.4, 18, 0);
    physics.fuelBurnEnabled = false;
    world.syncPlayerMesh(physics, null, 0);
    effects.clearSkids();
    persistSave();
  }

  function startMode(mode, bayIdx) {
    selectedMode = mode;
    if (typeof bayIdx === "number") parkingIdx = (bayIdx + PARKING_MISSIONS.length) % PARKING_MISSIONS.length;
    effects.clearSkids();

    screenMode = "playing";
    runStarted = false;
    runElapsed = 0;
    runCoins = 0;
    parkHoldTimer = 0;
    speedHoldTimer = 0;
    redLightCooldown = 0;
    controls.releaseAll();
    controls.blinkerMode = null;
    controls.syncBlinkerUI();
    resultModal.classList.remove("open");
    garageModal.classList.remove("open");
    homeOverlay.classList.add("hidden");
    hudEl.classList.remove("menu-mode");
    cockpitFrame.classList.toggle("visible", cameraMode === 1);
    parkStatusEl.classList.remove("visible");

    if (mode === "parking") {
      const m = PARKING_MISSIONS[parkingIdx];
      world.loadParkingMission(m);
      physics.reset(m.spawn.x, m.spawn.z, m.spawn.yaw);
      physics.gear = m.spawn.gear || "D";
      physics.fuelBurnEnabled = false;
      timeLimit = 0;
      missionChipEl.textContent = `PARK ${m.index}/3`;
      missionTitleEl.textContent = m.title;
      objectivePillEl.textContent = "ALIGN IN P BAY";
      showToast(m.hint, 2600);
    } else if (mode === "highway") {
      world.loadRoadMode("highway");
      physics.reset(-2.4, 0, 0);
      physics.fuelBurnEnabled = false;
      timeLimit = 50;
      missionChipEl.textContent = "HIGHWAY";
      missionTitleEl.textContent = "Reach 420m Clean";
      objectivePillEl.textContent = "420 m left";
      showToast("Weave through traffic to the blue gate!", 2400);
    } else if (mode === "fuel") {
      world.loadRoadMode("fuel");
      physics.reset(-2.4, 0, 0);
      physics.fuel = 100;
      physics.fuelBurnEnabled = false;
      timeLimit = 60;
      missionChipEl.textContent = "FUEL";
      missionTitleEl.textContent = "Reach Gas Station";
      objectivePillEl.textContent = "250 m to Fuel";
      showToast("Full speed to the Gas Station!", 2400);
    } else if (mode === "speed") {
      world.loadRoadMode("speed");
      physics.reset(-2.4, 0, 0);
      physics.fuelBurnEnabled = false;
      timeLimit = 45;
      missionChipEl.textContent = "SPEED";
      missionTitleEl.textContent = "Finish + Hit 110 km/h";
      objectivePillEl.textContent = "Reach 110 km/h!";
      showToast("Blast past traffic & finish before time runs out!", 2400);
    } else {
      world.loadRoadMode("free");
      physics.reset(-2.4, 0, 0);
      physics.fuelBurnEnabled = false;
      timeLimit = 0;
      missionChipEl.textContent = "FREE";
      missionTitleEl.textContent = "City Cruise";
      objectivePillEl.textContent = "Explore & collect coins";
      showToast("Cruise the city, obey signals & collect coins!", 2200);
    }

    physics.handbrake = false;
    controls.syncGearUI();
    controls.syncHandbrakeUI();
    camGearSwing = physics.gear === "R" ? -1.0 : 1.0;

    // Snap chase camera cleanly behind car
    camPos.set(physics.x, 3.8, physics.z - 7.8);
    camLook.set(physics.x, 1.0, physics.z + 4.5);
    camShake = 0;
    persistSave();
    updateHUD();
  }

  function triggerBumpFeedback(intensity) {
    camShake = Math.min(0.45, camShake + intensity * 0.35);
    impactFlash.style.opacity = String(Math.min(0.95, 0.35 + intensity * 0.6));
    setTimeout(() => { impactFlash.style.opacity = "0"; }, 105);
    haptics.bump();
    audio.playBump(intensity);
  }

  function finishRun(success, title, subtitle, bonusCoins) {
    screenMode = "result";
    controls.releaseAll();
    const earned = success ? runCoins + (bonusCoins || 0) : runCoins;
    save.coins += earned;

    const bestKey = selectedMode === "parking" ? `park_${parkingIdx}` : selectedMode;
    let bestStr = "—";
    if (success) {
      const prev = save.best[bestKey];
      if (!prev || runElapsed < prev) save.best[bestKey] = Number(runElapsed.toFixed(2));
      bestStr = formatTime(save.best[bestKey]);
      haptics.success();
      audio.playSuccess();
    } else {
      bestStr = save.best[bestKey] ? formatTime(save.best[bestKey]) : "—";
    }
    persistSave();

    resultTitle.textContent = title;
    resultSub.textContent = subtitle;
    resTime.textContent = formatTime(runElapsed);
    resCoins.textContent = `+${earned}`;
    resHull.textContent = `${Math.round((physics.health / physics.healthMax) * 100)}%`;
    resBest.textContent = bestStr;

    const canNext = success && selectedMode === "parking";
    btnResNext.style.display = canNext ? "inline-flex" : "none";
    btnResNext.style.alignItems = "center";
    btnResNext.textContent = parkingIdx < PARKING_MISSIONS.length - 1 ? "Next Bay" : "Replay Bay 1";
    resultModal.classList.add("open");
  }

  function formatTime(sec) {
    const clamped = Math.max(0, sec);
    const m = Math.floor(clamped / 60);
    const s = Math.floor(clamped % 60);
    const d = Math.floor((clamped % 1) * 10);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${d}`;
  }

  function evaluateMission(dt) {
    if (screenMode !== "playing") return { inBay: false, prog: 0 };

    if (physics.health <= 0) {
      finishRun(false, "Car Wrecked!", "Too many impacts. Try braking earlier in traffic.", 0);
      return { inBay: false, prog: 0 };
    }
    if (selectedMode === "fuel" && physics.fuel <= 0 && Math.abs(physics.signedSpeed) < 0.4) {
      finishRun(false, "Out of Fuel!", "Use gentle throttle to stretch your tank.", 0);
      return { inBay: false, prog: 0 };
    }
    if (timeLimit > 0 && runElapsed >= timeLimit) {
      finishRun(false, "Time's Up!", "Keep your pace up and dodge traffic smoothly.", 0);
      return { inBay: false, prog: 0 };
    }

    if (selectedMode === "parking") {
      const m = PARKING_MISSIONS[parkingIdx];
      const bay = m.bay;
      const dx = physics.x - bay.x;
      const dz = physics.z - bay.z;
      const sinB = Math.sin(bay.yaw);
      const cosB = Math.cos(bay.yaw);
      const localX = -dx * cosB + dz * sinB;
      const localZ = dx * sinB + dz * cosB;
      const withinPos = Math.abs(localX) <= m.posTolX && Math.abs(localZ) <= m.posTolZ;
      let diffDeg = Math.abs(wrapAnglePi(physics.yaw - bay.yaw)) * (180 / Math.PI);
      if (m.allowReverseYaw) diffDeg = Math.min(diffDeg, Math.abs(180 - diffDeg));
      const aligned = diffDeg <= m.angleTolDeg;
      const inBay = withinPos && aligned;
      const dist = Math.hypot(dx, dz);
      objectivePillEl.textContent = dist < 4 ? "FINE TUNE ANGLE" : `${Math.round(dist)} m to P`;

      if (inBay) {
        parkStatusEl.classList.add("visible");
        if (Math.abs(physics.signedSpeed) <= 0.4) {
          parkHoldTimer += dt;
          parkStatusTextEl.textContent = "HOLD STEADY — PARKING…";
        } else {
          parkHoldTimer = Math.max(0, parkHoldTimer - dt * 1.4);
          parkStatusTextEl.textContent = "IN BAY — STOP FULLY";
        }
        const prog = clamp(parkHoldTimer / PARK_HOLD_REQ, 0, 1);
        parkProgressFillEl.style.width = `${(prog * 100).toFixed(0)}%`;
        if (parkHoldTimer >= PARK_HOLD_REQ) {
          const cleanBonus = physics.collisionCount === 0 ? 15 : 0;
          finishRun(
            true,
            `Parked! ${m.title}`,
            physics.collisionCount === 0 ? "Flawless Dr. Driving run! +15 clean bonus." : "Bay complete!",
            m.reward + cleanBonus
          );
        }
        return { inBay: true, prog };
      } else if (dist < 7.0) {
        parkStatusEl.classList.add("visible");
        parkStatusTextEl.textContent = aligned ? "PULL INTO BAY" : `ALIGN (${Math.round(diffDeg)}°)`;
        parkHoldTimer = Math.max(0, parkHoldTimer - dt * 2.0);
        parkProgressFillEl.style.width = `${(clamp(parkHoldTimer / PARK_HOLD_REQ, 0, 1) * 100).toFixed(0)}%`;
      } else {
        parkStatusEl.classList.remove("visible");
        parkHoldTimer = 0;
      }
      return { inBay: false, prog: 0 };
    }

    if (selectedMode === "highway") {
      const rem = Math.max(0, 394 - physics.z);
      objectivePillEl.textContent = `${Math.round(rem)} m left`;
      if (physics.z >= 392) {
        finishRun(true, "Highway Clear!", "Smooth lane weaving through city traffic!", 50);
      }
      return { inBay: false, prog: 0 };
    }

    if (selectedMode === "fuel") {
      const dist = Math.hypot(physics.x - -10.2, physics.z - 250);
      objectivePillEl.textContent = `${Math.round(dist)} m to Fuel`;
      if (dist < 5.4) {
        finishRun(true, "Refueled!", `Made it to the pumps with ${Math.round(physics.fuel)}% left!`, 60);
      }
      return { inBay: false, prog: 0 };
    }

    if (selectedMode === "speed") {
      const kmh = Math.abs(physics.signedSpeed) * 3.6;
      if (kmh >= 110) speedHoldTimer = Math.min(1, speedHoldTimer + dt * 2);
      const rem = Math.max(0, 396 - physics.z);
      objectivePillEl.textContent = speedHoldTimer >= 1 ? `${Math.round(rem)} m to Finish` : "Hit 110 km/h!";
      if (physics.z >= 394) {
        const hitTarget = speedHoldTimer >= 1;
        finishRun(
          hitTarget,
          hitTarget ? "Speed Demon!" : "Too Slow!",
          hitTarget ? "Hit 110+ km/h and cleared the course!" : "Reach 110 km/h before crossing the finish gate.",
          hitTarget ? 65 : 0
        );
      }
      return { inBay: false, prog: 0 };
    }

    // Free Drive: auto-refuel at any of the 3 Gas Stations across the open world
    for (const gs of world.gasStations) {
      if (Math.hypot(physics.x - gs.bayX, physics.z - gs.bayZ) < 6.0 && physics.fuel < 99) {
        physics.fuel = 100;
        physics.health = physics.healthMax;
        audio.playSuccess();
        showToast(`Refueled & Repaired at ${gs.name}!`, 1800);
      }
    }
    objectivePillEl.textContent = `${Math.round(physics.distanceTraveled)} m driven`;
    return { inBay: false, prog: 0 };
  }

  function renderGarage() {
    garageGrid.innerHTML = "";
    CAR_PRESETS.forEach((car) => {
      const unlocked = true;
      const active = save.carId === car.id;
      const card = document.createElement("button");
      card.type = "button";
      card.className = `car-card${active ? " active" : ""}`;
      card.innerHTML = `
        <div class="car-card-top">
          <span style="display:flex;align-items:center;gap:6px;">
            <span class="car-swatch" style="background:${car.hex};border-color:#fff;"></span>
            <span class="car-card-name">${car.name}</span>
          </span>
          <span class="car-card-price">${active ? "ACTIVE" : unlocked ? "OWNED" : `${car.cost} 🪙`}</span>
        </div>
        <div class="car-card-stats">${car.summary}</div>
      `;
      card.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (unlocked) {
          save.carId = car.id;
          persistSave();
          applySelectedCar();
          renderGarage();
          haptics.gearShift();
        } else if (save.coins >= car.cost) {
          save.coins -= car.cost;
          save.unlocked.push(car.id);
          save.carId = car.id;
          persistSave();
          applySelectedCar();
          renderGarage();
          haptics.success();
          audio.playSuccess();
          showToast(`Unlocked ${car.name}!`, 1800);
        } else {
          haptics.bump();
          showToast(`Need ${car.cost - save.coins} more coins!`, 1500);
        }
      });
      garageGrid.appendChild(card);
    });
  }

  // Wire menu & action buttons
  modeTiles.forEach((tile) => {
    tile.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      audio.unlock();
      modeTiles.forEach((t) => t.classList.remove("active"));
      tile.classList.add("active");
      selectedMode = tile.dataset.mode;
      haptics.gearShift();
    });
  });

  btnPlay.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    haptics.gearShift();
    startMode(selectedMode, selectedMode === "parking" ? parkingIdx : undefined);
  });

  btnOpenGarage.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    renderGarage();
    garageModal.classList.add("open");
    haptics.gearShift();
  });
  activeCarName.parentElement.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    renderGarage();
    garageModal.classList.add("open");
    haptics.gearShift();
  });
  btnCloseGarage.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    garageModal.classList.remove("open");
    haptics.gearShift();
  });

  let activeGlbId = "HATCHBACK";
  function syncCarSwitchUI() {
    if (!carSwitchLabel || !window.ApexGlbCar) return;
    const cfg = window.ApexGlbCar.GLB_VEHICLES[activeGlbId] || window.ApexGlbCar.GLB_VEHICLES.HATCHBACK;
    carSwitchLabel.textContent = cfg.shortLabel;
  }

  function toggleCarModel() {
    const order = (window.ApexGlbCar && window.ApexGlbCar.GLB_VEHICLE_ORDER) || ["HATCHBACK", "COUPE"];
    const nextIdx = (order.indexOf(activeGlbId) + 1) % order.length;
    activeGlbId = order[nextIdx];
    syncCarSwitchUI();
    world.switchVehicleModel(activeGlbId, (cfg, loadedGlb) => {
      if (loadedGlb) {
        showToast(`${cfg.displayName} (3D GLB)`, 1300);
      }
    });
    // Preserve position, heading, speed, gear & handbrake identically
    world.syncPlayerMesh(physics, controls.blinkerMode, visualTime, 0);
    const cfg = window.ApexGlbCar && window.ApexGlbCar.GLB_VEHICLES[activeGlbId];
    showToast(cfg ? `Car: ${cfg.displayName}` : activeGlbId, 1100);
    haptics.gearShift();
  }

  if (btnCarSwitch) {
    btnCarSwitch.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      toggleCarModel();
    });
  }

  btnHome.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    haptics.gearShift();
    showMenu();
  });
  btnCam.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    cycleCamera();
  });
  btnReset.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    haptics.gearShift();
    startMode(selectedMode, parkingIdx);
  });
  btnMute.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    audio.setMuted(!audio.muted);
    syncMuteIcon();
    haptics.gearShift();
  });

  btnResMenu.addEventListener("pointerdown", (e) => { e.preventDefault(); haptics.gearShift(); showMenu(); });
  btnResRetry.addEventListener("pointerdown", (e) => { e.preventDefault(); haptics.gearShift(); startMode(selectedMode, parkingIdx); });
  btnResNext.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    haptics.gearShift();
    startMode("parking", (parkingIdx + 1) % PARKING_MISSIONS.length);
  });

  function updateCamera(dt, visualTime) {
    if (screenMode === "menu") {
      // Smooth sunlit showroom orbit over the player car & rolling city traffic
      const ang = visualTime * 0.28 + 0.6;
      camera.position.set(
        physics.x + Math.sin(ang) * 9.5,
        4.4,
        physics.z + Math.cos(ang) * 9.5
      );
      camera.lookAt(physics.x, 1.1, physics.z + 2.5);
      return;
    }

    const sinY = Math.sin(physics.yaw);
    const cosY = Math.cos(physics.yaw);

    if (cameraMode === 1) {
      // Iconic Dr. Driving Cockpit / Hood driver-seat camera
      const fwdX = physics.x + sinY * 0.65;
      const fwdZ = physics.z + cosY * 0.65;
      camera.position.set(fwdX, 1.48 - physics.bodyPitchRad * 0.8, fwdZ);
      const lookDir = physics.gear === "R" ? -1 : 1;
      camera.lookAt(
        physics.x + sinY * 14.0 * lookDir,
        1.15,
        physics.z + cosY * 14.0 * lookDir
      );
      camera.rotateZ(-physics.bodyRollRad * 0.65);
      return;
    }

    if (cameraMode === 2) {
      // Top-down Parking overhead camera
      const idealX = physics.x;
      const idealZ = physics.z - 2.0;
      camPos.x += (idealX - camPos.x) * clamp(8 * dt, 0, 1);
      camPos.y += (16.5 - camPos.y) * clamp(8 * dt, 0, 1);
      camPos.z += (idealZ - camPos.z) * clamp(8 * dt, 0, 1);
      camera.position.set(camPos.x, camPos.y, camPos.z);
      camera.lookAt(physics.x, 0, physics.z + 1.0);
      return;
    }

    // Default Dr. Driving close Chase camera (smoothly swings on R gear!)
    const targetSwing = physics.gear === "R" ? -1.0 : 1.0;
    camGearSwing += (targetSwing - camGearSwing) * clamp(4.8 * dt, 0, 1);
    const speedAbs = Math.abs(physics.signedSpeed);
    const isRev = camGearSwing < 0;
    const dist = (isRev ? 8.0 : 6.9) + clamp(speedAbs * 0.055, 0, 1.8);
    const height = (isRev ? 4.7 : 3.25) + clamp(speedAbs * 0.02, 0, 0.7);

    const idealX = physics.x - sinY * dist * camGearSwing;
    const idealZ = physics.z - cosY * dist * camGearSwing;
    const idealY = height - physics.bodyPitchRad * 1.2;
    const alpha = clamp(8.0 * dt, 0, 1);
    camPos.x += (idealX - camPos.x) * alpha;
    camPos.y += (idealY - camPos.y) * alpha;
    camPos.z += (idealZ - camPos.z) * alpha;

    const lead = (isRev ? -3.2 : 4.6) + physics.signedSpeed * 0.14;
    const lx = physics.x + sinY * lead;
    const lz = physics.z + cosY * lead;
    camLook.x += (lx - camLook.x) * clamp(10.0 * dt, 0, 1);
    camLook.y += (1.05 - camLook.y) * clamp(10.0 * dt, 0, 1);
    camLook.z += (lz - camLook.z) * clamp(10.0 * dt, 0, 1);

    let sx = 0, sy = 0;
    if (camShake > 0.002) {
      sx = (Math.random() * 2 - 1) * camShake;
      sy = (Math.random() * 2 - 1) * camShake * 0.7;
      camShake *= Math.pow(0.015, dt);
    } else {
      camShake = 0;
    }

    const speedFovTarget = screenMode === "playing" && cameraMode !== 2
      ? 58 + clamp((Math.abs(physics.signedSpeed) - 10) * 0.36, 0, 9.5)
      : 56;
    if (Math.abs(camera.fov - speedFovTarget) > 0.05) {
      camera.fov += (speedFovTarget - camera.fov) * clamp(4.5 * dt, 0, 1);
      camera.updateProjectionMatrix();
    }

    camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
    camera.lookAt(camLook);
    camera.rotateZ(-physics.bodyRollRad * 0.42);
  }

  function updateHUD() {
    speedValueEl.textContent = String(Math.round(Math.abs(physics.signedSpeed) * 3.6));
    if (physics.handbrake) {
      gearBadgeEl.textContent = "P";
      gearBadgeEl.className = "gear-badge park";
    } else if (physics.gear === "R") {
      gearBadgeEl.textContent = "R";
      gearBadgeEl.className = "gear-badge reverse";
    } else {
      gearBadgeEl.textContent = "D";
      gearBadgeEl.className = "gear-badge";
    }

    const displayTime = timeLimit > 0 ? Math.max(0, timeLimit - runElapsed) : runElapsed;
    missionTimerEl.textContent = formatTime(displayTime);

    const hpPct = Math.round((physics.health / physics.healthMax) * 100);
    damageFillEl.style.width = `${hpPct}%`;
    damagePctEl.textContent = `${hpPct}%`;
    damageFillEl.style.background =
      hpPct > 60 ? "linear-gradient(90deg, #10b981, #34d399)" :
      hpPct > 30 ? "linear-gradient(90deg, #f59e0b, #fbbf24)" :
      "linear-gradient(90deg, #ef4444, #f87171)";

    const fPct = Math.round(physics.fuel);
    fuelFillEl.style.width = `${fPct}%`;
    fuelPctEl.textContent = `${fPct}%`;
    fuelFillEl.style.background = fPct < 22 ? "linear-gradient(90deg, #ef4444, #f87171)" : "linear-gradient(90deg, #f59e0b, #facc15)";
    hudCoinsEl.textContent = String(save.coins + runCoins);
  }

  let accumulator = 0;
  let lastMs = performance.now();
  let visualTime = 0;
  let hudTick = 0;
  let minimapTick = 0;

  function stepFixed(dt) {
    world.updateTrafficLights(dt);

    if (redLightCooldown > 0) redLightCooldown -= dt;

    if (screenMode === "menu") {
      world.updateTraffic(dt, physics.x, physics.z, null);
      return;
    }
    if (screenMode !== "playing") return;

    controls.applyKeyboardStep(dt);
    physics.step(dt, {
      onTick: () => haptics.tick(),
      onLockStop: () => { haptics.lockStop(); audio.playLockThud(); }
    });

    if (runStarted) runElapsed += dt;

    world.updateTraffic(dt, physics.x, physics.z, () => {
      if (redLightCooldown <= 0 && selectedMode !== "parking" && Math.abs(physics.signedSpeed) > 3.5) {
        redLightCooldown = 3.5;
        audio.playHorn();
        showToast("Red light! Slow down", 1400);
      }
    });

    // Fast spatial-filtered OBB collisions across the 1.2 km open world
    const solids = world.getNearbySolidColliders(physics.x, physics.z)
      .concat(world.getNearbyTrafficColliders(physics.x, physics.z));
    for (let i = 0; i < solids.length; i++) {
      const hit = testOBB(physics.getOBB(), solids[i]);
      if (hit) {
        const intensity = physics.applyBumpResponse(hit.nx, hit.nz, hit.depth, false);
        if (intensity > 0) {
          triggerBumpFeedback(intensity);
          if (solids[i].tag === "traffic") audio.playHorn();
        }
      }
    }

    const coneBump = world.updateCones(dt, physics.getOBB(), physics.vx, physics.vz);
    if (coneBump > 0) {
      const dmg = physics.applyBumpResponse(0, 0, 0, true);
      triggerBumpFeedback(Math.max(coneBump * 0.65, dmg * 0.5));
    }

    // Turn signal tick-tock click
    if (controls.blinkerMode) {
      blinkerTickAcc += dt;
      if (blinkerTickAcc >= 0.42) {
        blinkerTickAcc = 0;
        blinkerTickHigh = !blinkerTickHigh;
        audio.playBlinker(blinkerTickHigh);
      }
    } else {
      blinkerTickAcc = 0;
    }
  }

  function frame(nowMs) {
    requestAnimationFrame(frame);
    if (appPaused) { lastMs = nowMs; return; }

    const rawDt = Math.max(0, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    const clampedDt = Math.min(rawDt, MAX_FRAME_DT);

    accumulator += clampedDt;
    while (accumulator >= FIXED_DT) {
      stepFixed(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    visualTime += clampedDt;
    if (screenMode === "playing") {
      world.updateCoins(visualTime, physics.x, physics.z, (cx, cz) => {
        runCoins += 5;
        effects.spawnCoinBurst(cx, cz);
        haptics.tick();
        audio.playCoin();
      });
    }
    const pState = evaluateMission(clampedDt);
    world.updateBayVisual(visualTime, pState.inBay, pState.prog);
    world.syncPlayerMesh(physics, controls.blinkerMode, visualTime, clampedDt);
    updateCamera(clampedDt, visualTime);
    effects.update(clampedDt, physics, camera);
    controls.renderWheelUI();
    audio.update(physics, screenMode === "playing");

    hudTick += clampedDt;
    if (hudTick >= 0.05) {
      hudTick = 0;
      updateHUD();
    }

    minimapTick += clampedDt;
    if (minimapTick >= 1 / 15) {
      minimapTick = 0;
      if (screenMode === "playing") {
        let targetPos = null;
        if (selectedMode === "parking") targetPos = PARKING_MISSIONS[parkingIdx].bay;
        else if (selectedMode === "fuel") targetPos = { x: -10.2, z: 250 };
        else if (selectedMode === "highway") targetPos = { x: -2.4, z: 396 };
        else if (selectedMode === "speed") targetPos = { x: -2.4, z: 398 };
        miniMap.render(world, physics, targetPos, selectedMode);
        if (districtBadgeEl) {
          districtBadgeEl.textContent = window.ApexCityMap.getDistrictName(physics.x, physics.z).toUpperCase();
        }
      }
    }

    renderer.render(scene, camera);
  }

  // Android lifecycle hooks
  window.apexSetAppPaused = function (paused) {
    appPaused = Boolean(paused);
    if (appPaused) {
      controls.releaseAll();
      if (audio.ctx && audio.ctx.state === "running") audio.ctx.suspend().catch(() => {});
    } else {
      lastMs = performance.now();
      if (audio.ctx && audio.ctx.state === "suspended" && !audio.muted) audio.ctx.resume().catch(() => {});
    }
  };

  window.apexHandleBack = function () {
    if (garageModal.classList.contains("open")) { garageModal.classList.remove("open"); return true; }
    if (resultModal.classList.contains("open")) { showMenu(); return true; }
    if (screenMode === "playing") { showMenu(); return true; }
    return false;
  };

  applySelectedCar();
  syncCarSwitchUI();
  // Silently try loading default offline hatchback.glb; keeps current Garage car if absent
  world.switchVehicleModel("HATCHBACK", null, { keepCurrentUntilLoaded: true });
  persistSave();
  showMenu();
  requestAnimationFrame(frame);
})();
