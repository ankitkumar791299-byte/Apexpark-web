(function () {
  "use strict";

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  // Golden-hour equirectangular reflection map matching #2c4a7a -> #f7b277 sky dome
  function createEnvMap(renderer) {
    const c = makeCanvas(512, 256);
    const ctx = c.getContext("2d");

    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0.0, "#2c4a7a");
    sky.addColorStop(0.28, "#58729f");
    sky.addColorStop(0.46, "#e89c79");
    sky.addColorStop(0.50, "#f7b277");
    sky.addColorStop(0.54, "#5c4a3e");
    sky.addColorStop(0.68, "#3d352e");
    sky.addColorStop(1.0, "#1c1816");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 256);

    // Warm low-angle golden sun disc highlight for glossy hood & glass reflections
    const sunGrad = ctx.createRadialGradient(356, 108, 4, 356, 108, 76);
    sunGrad.addColorStop(0, "rgba(255,244,214,1)");
    sunGrad.addColorStop(0.28, "rgba(255,210,157,0.88)");
    sunGrad.addColorStop(1, "rgba(247,178,119,0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, 512, 180);

    // Subtle twilight cloud wisps catching golden underside light
    ctx.fillStyle = "rgba(255,218,185,0.45)";
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 76 + 24, 96 + (i % 2) * 12, 46, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(tex);
    tex.dispose();
    pmrem.dispose();
    return envRT.texture;
  }

  // Soft dark radial-gradient grounded contact shadow texture beneath every car
  function createContactShadowTexture() {
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.scale(0.86, 1.0);
    const g = ctx.createRadialGradient(0, 0, 12, 0, 0, 118);
    g.addColorStop(0.0, "rgba(10, 8, 8, 0.82)");
    g.addColorStop(0.45, "rgba(12, 10, 10, 0.58)");
    g.addColorStop(0.75, "rgba(16, 12, 12, 0.22)");
    g.addColorStop(1.0, "rgba(16, 12, 12, 0.0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    return tex;
  }

  // High-contrast 512x512 asphalt texture with rubber tire tracks, wear & anisotropy = 4
  function createAsphaltMaps() {
    const size = 512;
    const colC = makeCanvas(size, size);
    const ctx = colC.getContext("2d");

    ctx.fillStyle = "#363c46";
    ctx.fillRect(0, 0, size, size);

    // Rich dark rubber tire tracks along each lane center
    for (const tx of [92, 152, 360, 420]) {
      const g = ctx.createLinearGradient(tx - 26, 0, tx + 26, 0);
      g.addColorStop(0, "rgba(18,20,25,0)");
      g.addColorStop(0.5, "rgba(14,16,20,0.46)");
      g.addColorStop(1, "rgba(18,20,25,0)");
      ctx.fillStyle = g;
      ctx.fillRect(tx - 26, 0, 52, size);
    }

    // Fine mineral aggregate noise for crisp tactile asphalt grain
    for (let i = 0; i < 22000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = 38 + Math.floor(Math.random() * 44);
      ctx.fillStyle = `rgba(${v},${v + 3},${v + 7},0.78)`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle sealed tar crack / expansion joint lines
    ctx.strokeStyle = "rgba(15,17,22,0.34)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 128); ctx.lineTo(size, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 384); ctx.lineTo(size, 384); ctx.stroke();

    const map = new THREE.CanvasTexture(colC);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 48);
    map.anisotropy = 4;
    map.encoding = THREE.sRGBEncoding;

    // Matching roughness map so polished rubber tracks catch low golden sun sheen
    const rC = makeCanvas(256, 256);
    const rCtx = rC.getContext("2d");
    rCtx.fillStyle = "#dcdcdc";
    rCtx.fillRect(0, 0, 256, 256);
    for (const tx of [46, 76, 180, 210]) {
      const rg = rCtx.createLinearGradient(tx - 14, 0, tx + 14, 0);
      rg.addColorStop(0, "rgba(110,110,110,0)");
      rg.addColorStop(0.5, "rgba(96,96,96,0.72)");
      rg.addColorStop(1, "rgba(110,110,110,0)");
      rCtx.fillStyle = rg;
      rCtx.fillRect(tx - 14, 0, 28, 256);
    }
    const roughnessMap = new THREE.CanvasTexture(rC);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(2, 48);
    roughnessMap.anisotropy = 4;

    return { map, roughnessMap };
  }

  // Crisp 512x512 sidewalk paver canvas texture with anisotropy = 4
  function createSidewalkTexture() {
    const size = 512;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#cec8bd";
    ctx.fillRect(0, 0, size, size);

    const step = 64;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        ctx.fillStyle = alt ? "#d7d1c6" : "#c8c1b5";
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
        // Subtle bevel highlight top-left & shadow bottom-right
        ctx.fillStyle = "rgba(255,250,240,0.28)";
        ctx.fillRect(x + 2, y + 2, step - 4, 2);
        ctx.fillRect(x + 2, y + 2, 2, step - 4);
        ctx.strokeStyle = "rgba(74,66,58,0.42)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
    for (let i = 0; i < 6000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(65,58,50,0.12)" : "rgba(255,250,240,0.08)";
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Worn white/yellow lane stripe textures for authentic road contrast
  function createWornPaintTexture(baseColor) {
    const c = makeCanvas(64, 256);
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 64, 256);
    // Subtle rubber scuff & wear flecks
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = "rgba(50,55,64,0.24)";
      ctx.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 4, 3 + Math.random() * 8);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Red-white painted corner curb stripe texture
  function createCurbStripeTexture() {
    const c = makeCanvas(256, 32);
    const ctx = c.getContext("2d");
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#dc2626" : "#f1f5f9";
      ctx.fillRect(i * 32, 0, 32, 32);
    }
    ctx.fillStyle = "rgba(30,24,20,0.25)";
    ctx.fillRect(0, 24, 256, 8); // bottom road contact darkening
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createGrassTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext("2d");
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#4f9a53" : "#448c48";
      ctx.fillRect(0, i * 32, 256, 32);
    }
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,235,190,0.08)" : "rgba(20,55,25,0.16)";
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(42, 42);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // 3 DISTINCT 512x512 architectural building facades with mullions, awnings & street-level AO
  function createBuildingFacade512(kind) {
    const size = 512;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");

    if (kind === "glass_office") {
      // 1. Sleek reflective glass office tower
      ctx.fillStyle = "#263449";
      ctx.fillRect(0, 0, size, size);

      const cols = 6;
      const rows = 8;
      const cw = size / cols;
      const ch = size / rows;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const wx = col * cw + 4;
          const wy = r * ch + 4;
          const ww = cw - 8;
          const wh = ch - 8;

          const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          const lit = ((r * 7 + col * 11) % 5) === 0;
          if (lit) {
            wg.addColorStop(0, "#ffe4b5");
            wg.addColorStop(0.55, "#f59e0b");
            wg.addColorStop(1, "#78350f");
          } else {
            wg.addColorStop(0, "#2c4a7a");
            wg.addColorStop(0.5, "#6084b5");
            wg.addColorStop(1, "#e8a87c");
          }
          ctx.fillStyle = wg;
          ctx.fillRect(wx, wy, ww, wh);

          // Diagonal sunset reflection glint
          ctx.fillStyle = "rgba(255,244,218,0.22)";
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + ww * 0.55, wy);
          ctx.lineTo(wx, wy + wh * 0.65);
          ctx.closePath();
          ctx.fill();

          // Fine aluminum cross mullions
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 2;
          ctx.strokeRect(wx, wy, ww, wh);
          ctx.fillStyle = "rgba(15,23,42,0.55)";
          ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        }
        // Horizontal spandrel band
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(0, r * ch + ch - 6, size, 6);
      }
    } else if (kind === "warm_apartment") {
      // 2. Warm concrete modern apartment with recessed windows & balconies
      ctx.fillStyle = "#d9c2a8";
      ctx.fillRect(0, 0, size, size);

      // Subtle concrete panel grain
      for (let i = 0; i < 6000; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,246,232,0.08)" : "rgba(80,62,48,0.08)";
        ctx.fillRect(Math.random() * size, Math.random() * size, 3, 2);
      }

      const cols = 4;
      const rows = 6;
      const cw = size / cols;
      const ch = size / rows;
      for (let r = 0; r < rows; r++) {
        // Floor slab edge shadow
        ctx.fillStyle = "rgba(74,56,42,0.34)";
        ctx.fillRect(0, r * ch + ch - 8, size, 8);
        ctx.fillStyle = "#efe0cf";
        ctx.fillRect(0, r * ch + ch - 11, size, 3);

        for (let col = 0; col < cols; col++) {
          const wx = col * cw + 18;
          const wy = r * ch + 14;
          const ww = cw - 36;
          const wh = ch - 28;

          const lit = ((r * 5 + col * 3) % 4) === 0;
          ctx.fillStyle = "#3a2e25";
          ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6); // recessed frame shadow

          const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          if (lit) {
            wg.addColorStop(0, "#fef3c7");
            wg.addColorStop(1, "#d97706");
          } else {
            wg.addColorStop(0, "#243b5e");
            wg.addColorStop(1, "#4c5f78");
          }
          ctx.fillStyle = wg;
          ctx.fillRect(wx, wy, ww, wh);

          // Window mullions
          ctx.fillStyle = "#e7ddd0";
          ctx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
          ctx.fillRect(wx, wy + wh * 0.5 - 1, ww, 3);

          // Balcony railing on upper floors
          if (r < rows - 1) {
            ctx.fillStyle = "#6d5849";
            ctx.fillRect(wx - 8, wy + wh - 10, ww + 16, 4);
            for (let bx = wx - 6; bx <= wx + ww + 6; bx += 10) {
              ctx.fillRect(bx, wy + wh - 10, 2, 16);
            }
          }
        }
      }
    } else {
      // 3. Retail ground floor with colorful awnings + warm brick upper stories
      ctx.fillStyle = "#c8b29d";
      ctx.fillRect(0, 0, size, size);

      const cols = 4;
      const cw = size / cols;
      // Upper 4 stories (y = 0..384)
      const upperRows = 4;
      const ch = 384 / upperRows;
      for (let r = 0; r < upperRows; r++) {
        ctx.fillStyle = "rgba(62,48,38,0.32)";
        ctx.fillRect(0, r * ch + ch - 6, size, 6);
        for (let col = 0; col < cols; col++) {
          const wx = col * cw + 20;
          const wy = r * ch + 18;
          const ww = cw - 40;
          const wh = ch - 30;
          const lit = ((r * 3 + col * 7) % 3) === 0;
          ctx.fillStyle = lit ? "#fde68a" : "#2d425e";
          ctx.fillRect(wx, wy, ww, wh);
          ctx.strokeStyle = "#f5efe6";
          ctx.lineWidth = 3;
          ctx.strokeRect(wx, wy, ww, wh);
          ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        }
      }

      // Ground floor retail fascia & glowing storefronts (y = 384..512)
      ctx.fillStyle = "#3f3833";
      ctx.fillRect(0, 384, size, 128);
      const awningColors = ["#dc2626", "#0f766e", "#d97706", "#1d4ed8"];
      for (let col = 0; col < cols; col++) {
        const sx = col * cw + 8;
        const sw = cw - 16;
        // Glowing warm shop glass
        const sg = ctx.createLinearGradient(sx, 418, sx, 510);
        sg.addColorStop(0, "#fff4d2");
        sg.addColorStop(0.55, "#f59e0b");
        sg.addColorStop(1, "#7c2d12");
        ctx.fillStyle = sg;
        ctx.fillRect(sx + 6, 424, sw - 12, 82);
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 4;
        ctx.strokeRect(sx + 6, 424, sw - 12, 82);
        // Vertical shop mullions
        ctx.fillRect(sx + sw * 0.5 - 2, 424, 4, 82);

        // Crisp striped café awning overhang
        const aCol = awningColors[col % awningColors.length];
        for (let st = 0; st < 8; st++) {
          ctx.fillStyle = st % 2 === 0 ? aCol : "#f8fafc";
          ctx.fillRect(sx + (st * sw) / 8, 392, sw / 8 + 1, 32);
        }
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.fillRect(sx, 420, sw, 6);
      }
    }

    // Ground-level ambient occlusion darkening gradient on EVERY facade
    const ao = ctx.createLinearGradient(0, size * 0.72, 0, size);
    ao.addColorStop(0, "rgba(18,14,12,0.0)");
    ao.addColorStop(1, "rgba(18,14,12,0.52)");
    ctx.fillStyle = ao;
    ctx.fillRect(0, size * 0.72, size, size * 0.28);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createSignTexture(title, sub, bgColor) {
    const c = makeCanvas(512, 128);
    const ctx = c.getContext("2d");
    ctx.fillStyle = bgColor || "#0284c7";
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 44px -apple-system, Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, 256, 48);

    ctx.fillStyle = "#fde047";
    ctx.font = "800 28px -apple-system, Roboto, sans-serif";
    ctx.fillText(sub, 256, 92);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createParkingDecalTexture() {
    const c = makeCanvas(256, 512);
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 256, 512);
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 18;
    ctx.strokeRect(14, 14, 228, 484);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = "900 180px -apple-system, Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("P", 128, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createRoadArrowTexture() {
    const c = makeCanvas(128, 256);
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 128, 256);
    ctx.fillStyle = "rgba(248,250,252,0.88)";
    ctx.beginPath();
    ctx.moveTo(64, 16); ctx.lineTo(114, 108); ctx.lineTo(82, 108);
    ctx.lineTo(82, 236); ctx.lineTo(46, 236); ctx.lineTo(46, 108); ctx.lineTo(14, 108);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createSoftSmokeTexture() {
    const c = makeCanvas(64, 64);
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, "rgba(255,244,230,0.75)");
    g.addColorStop(0.55, "rgba(235,215,198,0.38)");
    g.addColorStop(1, "rgba(235,215,198,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  window.ApexTextures = {
    createEnvMap,
    createContactShadowTexture,
    createAsphaltMaps,
    createSidewalkTexture,
    createWornPaintTexture,
    createCurbStripeTexture,
    createGrassTexture,
    createBuildingFacade512,
    createSignTexture,
    createParkingDecalTexture,
    createRoadArrowTexture,
    createSoftSmokeTexture
  };
})();
