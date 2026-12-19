(function () {
  "use strict";

  const { createSoftSmokeTexture } = window.ApexTextures;

  // Lightweight pooled tire smoke, skid mark ribbons, and coin sparkle effects
  class DrivingEffects {
    constructor(scene) {
      this.scene = scene;
      this.smokeTex = createSoftSmokeTexture();
      this.puffs = [];
      this.skids = [];
      this.sparkles = [];
      this.smokeTimer = 0;
      this.skidTimer = 0;

      const puffGeo = new THREE.PlaneGeometry(0.95, 0.95);
      for (let i = 0; i < 48; i++) {
        const mat = new THREE.MeshBasicMaterial({
          map: this.smokeTex,
          transparent: true,
          opacity: 0,
          depthWrite: false
        });
        const m = new THREE.Mesh(puffGeo, mat);
        m.visible = false;
        this.scene.add(m);
        this.puffs.push({ mesh: m, mat, life: 0, maxLife: 0.6, vx: 0, vy: 0, vz: 0 });
      }

      const skidGeo = new THREE.PlaneGeometry(0.24, 0.72);
      for (let i = 0; i < 90; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0x0f172a,
          transparent: true,
          opacity: 0,
          depthWrite: false
        });
        const m = new THREE.Mesh(skidGeo, mat);
        m.rotation.x = -Math.PI / 2;
        m.visible = false;
        this.scene.add(m);
        this.skids.push({ mesh: m, mat, life: 0, maxLife: 5.5 });
      }
      this.skidIdx = 0;
      this.puffIdx = 0;

      const spGeo = new THREE.OctahedronGeometry(0.16, 0);
      for (let i = 0; i < 18; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0 });
        const m = new THREE.Mesh(spGeo, mat);
        m.visible = false;
        this.scene.add(m);
        this.sparkles.push({ mesh: m, mat, life: 0, vx: 0, vy: 0, vz: 0 });
      }
    }

    spawnCoinBurst(x, z) {
      let count = 0;
      for (let i = 0; i < this.sparkles.length && count < 8; i++) {
        const s = this.sparkles[i];
        if (s.life > 0) continue;
        const a = (count / 8) * Math.PI * 2;
        s.life = 0.55;
        s.vx = Math.cos(a) * 3.8;
        s.vy = 2.6 + Math.random() * 1.6;
        s.vz = Math.sin(a) * 3.8;
        s.mesh.position.set(x, 0.95, z);
        s.mesh.visible = true;
        s.mat.opacity = 1;
        count++;
      }
    }

    _spawnPuff(x, z, intensity) {
      const p = this.puffs[this.puffIdx];
      this.puffIdx = (this.puffIdx + 1) % this.puffs.length;
      p.life = 0.52;
      p.maxLife = 0.52;
      p.vx = (Math.random() - 0.5) * 1.1;
      p.vy = 1.2 + Math.random() * 0.8;
      p.vz = (Math.random() - 0.5) * 1.1;
      p.mesh.position.set(x, 0.28, z);
      p.mesh.scale.setScalar(0.55);
      p.mesh.visible = true;
      p.mat.opacity = Math.min(0.6, 0.25 + intensity * 0.35);
    }

    _spawnSkid(x, z, yaw, alpha) {
      const s = this.skids[this.skidIdx];
      this.skidIdx = (this.skidIdx + 1) % this.skids.length;
      s.life = 5.0;
      s.maxLife = 5.0;
      s.mesh.position.set(x, 0.02, z);
      s.mesh.rotation.z = yaw;
      s.mesh.visible = true;
      s.mat.opacity = Math.min(0.45, alpha);
    }

    update(dt, phys, camera) {
      // Emit tire smoke & crisp dark skid marks on hard braking, launch wheelspin, or handbrake drift
      if (phys.slipRatio > 0.22 && Math.abs(phys.signedSpeed) > 2.2) {
        const sinY = Math.sin(phys.yaw);
        const cosY = Math.cos(phys.yaw);
        const rearX = phys.x - sinY * 1.35;
        const rearZ = phys.z - cosY * 1.35;
        const rx = -cosY * 0.78;
        const rz = sinY * 0.78;

        this.smokeTimer += dt;
        if (this.smokeTimer >= 0.032) {
          this.smokeTimer = 0;
          this._spawnPuff(rearX + rx, rearZ + rz, phys.slipRatio);
          this._spawnPuff(rearX - rx, rearZ - rz, phys.slipRatio);
        }

        this.skidTimer += dt;
        if (this.skidTimer >= 0.028) {
          this.skidTimer = 0;
          this._spawnSkid(rearX + rx, rearZ + rz, phys.yaw, phys.slipRatio * 0.5);
          this._spawnSkid(rearX - rx, rearZ - rz, phys.yaw, phys.slipRatio * 0.5);
        }
      }

      // Billboard smoke puffs toward active camera
      for (let i = 0; i < this.puffs.length; i++) {
        const p = this.puffs[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        const t = 1 - p.life / p.maxLife;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.setScalar(0.55 + t * 1.9);
        p.mat.opacity = (1 - t) * 0.42;
        p.mesh.quaternion.copy(camera.quaternion);
      }

      for (let i = 0; i < this.skids.length; i++) {
        const s = this.skids[i];
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
          continue;
        }
        if (s.life < 1.2) s.mat.opacity = (s.life / 1.2) * 0.35;
      }

      for (let i = 0; i < this.sparkles.length; i++) {
        const s = this.sparkles[i];
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
          continue;
        }
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.vy -= 9.8 * dt;
        s.mesh.rotation.y += dt * 7;
        s.mat.opacity = s.life / 0.55;
      }
    }

    clearSkids() {
      for (const s of this.skids) { s.life = 0; s.mesh.visible = false; }
      for (const p of this.puffs) { p.life = 0; p.mesh.visible = false; }
    }
  }

  window.ApexEffects = { DrivingEffects };
})();
