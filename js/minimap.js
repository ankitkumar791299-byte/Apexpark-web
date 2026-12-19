(function () {
  "use strict";

  // Crisp real-time CarX Street-style rotating GPS Mini-Map drawn on a 2D Canvas
  class MiniMap {
    constructor(canvasId) {
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.zoom = 0.24; // pixels per meter (~450m view window on 108px canvas)
    }

    render(worldData, phys, targetPos, mode) {
      if (!this.ctx || !this.canvas) return;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = mode === "parking" ? 1.1 : this.zoom;

      ctx.save();
      ctx.clearRect(0, 0, w, h);

      // Dark translucent map base
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.fillRect(0, 0, w, h);

      // Transform to world space centered on player (north-up for easy reading OR heading-up)
      // Heading-up feels super intuitive like CarX Street:
      // Player forward is (sin(yaw), cos(yaw)); map UP should match forward
      ctx.translate(cx, cy);
      ctx.rotate(-phys.yaw); // rotates world so player forward points UP (-Y on canvas)
      ctx.scale(scale, scale);
      ctx.translate(-phys.x, phys.z); // Note: canvas +Y is down, world +Z is north (up)

      // Coastal Ocean Bay on West side (x < -430)
      ctx.fillStyle = "#0284c7";
      ctx.fillRect(-750, -700, 320, 1400);

      // Sunset Boardwalk Pier & Ferris Wheel (z = -120 -> canvas y = +120)
      ctx.fillStyle = "#b45309";
      ctx.fillRect(-508, 112, 82, 16);
      ctx.fillStyle = "#fb7185";
      ctx.beginPath();
      ctx.arc(-496, 120, 7, 0, Math.PI * 2);
      ctx.fill();

      // Drift Plaza pad (260, 260)
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.arc(260, -260, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(260, -260, 24, 0, Math.PI * 2);
      ctx.stroke();

      // Road grid lines (match world.js exact road coordinates!)
      ctx.fillStyle = "#64748b";
      // North-South roads: -400, -120, 0, 120, 400
      for (const rx of [-400, -260, -120, 0, 120, 260, 400]) {
        const rw = Math.abs(rx) === 400 ? 24 : rx === 0 ? 26 : 18;
        ctx.fillRect(rx - rw * 0.5, -420, rw, 840);
      }
      // East-West roads: -400, -260, -120, 0, 120, 260, 400
      for (const rz of [-400, -260, -120, 0, 120, 260, 400]) {
        const rw = Math.abs(rz) === 400 ? 24 : 18;
        ctx.fillRect(-420, -rz - rw * 0.5, 840, rw);
      }

      // Gas stations (glowing green/yellow squares)
      if (worldData.gasStations) {
        for (const gs of worldData.gasStations) {
          ctx.fillStyle = "#22c55e";
          ctx.fillRect(gs.x - 10, -gs.z - 10, 20, 20);
        }
      }

      // AI traffic dots
      if (worldData.trafficCars) {
        ctx.fillStyle = "#f97316";
        for (let i = 0; i < worldData.trafficCars.length; i++) {
          const t = worldData.trafficCars[i];
          ctx.fillRect(t.x - 4, -t.z - 4, 8, 8);
        }
      }

      // Nearby coins (tiny gold glints)
      if (worldData.coins) {
        ctx.fillStyle = "#facc15";
        for (let i = 0; i < worldData.coins.length; i++) {
          const c = worldData.coins[i];
          if (c.collected) continue;
          ctx.fillRect(c.x - 2.8, -c.z - 2.8, 5.6, 5.6);
        }
      }

      // Target waypoint marker (Parking Bay / Fuel / Finish Gate)
      if (targetPos) {
        ctx.fillStyle = mode === "fuel" ? "#facc15" : mode === "parking" ? "#2dd4bf" : "#38bdf8";
        ctx.beginPath();
        ctx.arc(targetPos.x, -targetPos.z, mode === "parking" ? 3.5 : 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = mode === "parking" ? 1.2 : 4;
        ctx.stroke();
      }

      ctx.restore();

      // Player chevron arrow always dead-center pointing UP
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 7);
      ctx.lineTo(0, 4);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Subtle circular compass rim ring
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, cx - 1, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  window.ApexMiniMap = { MiniMap };
})();
