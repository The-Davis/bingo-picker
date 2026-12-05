/**
 * High-DPI HTML5 Canvas particle engine for visual celebrations:
 * 1. Radiant burst around a newly picked bingo ball
 * 2. Full-screen multi-wave confetti & star shower for BINGO!
 *
 * Visual celebrations are intentionally bright and clear so players with
 * hearing difficulties enjoy unmistakable, joyful feedback.
 */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape: 'circle' | 'ribbon' | 'star';
  rotation: number;
  rotationSpeed: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
}

interface RingWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

const FESTIVE_COLORS = [
  '#2563EB', // B Blue
  '#DC2626', // I Red
  '#16A34A', // N Green
  '#F59E0B', // G Gold
  '#7C3AED', // O Purple
  '#EC4899', // Pink
  '#14B8A6', // Teal
  '#FACC15', // Bright Yellow
];

export class CelebrationCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private particles: Particle[] = [];
  private rings: RingWave[] = [];
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private scheduledTimers: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  private resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };

  /**
   * Radiant celebratory burst centered behind the newly picked ball.
   */
  public triggerPickBurst(
    originX: number,
    originY: number,
    ballRadius: number,
    primaryColor: string,
    accentColor: string,
  ): void {
    this.rings.push({
      x: originX,
      y: originY,
      radius: ballRadius * 0.65,
      maxRadius: ballRadius * 1.48,
      color: primaryColor,
      life: 0,
      maxLife: 0.68,
    });

    this.rings.push({
      x: originX,
      y: originY,
      radius: ballRadius * 0.45,
      maxRadius: ballRadius * 1.24,
      color: accentColor,
      life: 0,
      maxLife: 0.52,
    });

    const palette = [primaryColor, accentColor, '#FACC15', '#FFFFFF'];
    const count = 38;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
      const speed = 180 + Math.random() * 260;
      this.particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        size: 6 + Math.random() * 7,
        color: palette[i % palette.length],
        shape: i % 3 === 0 ? 'star' : i % 2 === 0 ? 'circle' : 'ribbon',
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 8,
        gravity: 340,
        drag: 0.955,
        life: 0,
        maxLife: 0.78 + Math.random() * 0.4,
      });
    }

    this.startLoop();
  }

  /**
   * Full-screen joyous BINGO! multi-wave confetti and star celebration.
   */
  public triggerBingoCelebration(): void {
    this.clearScheduled();
    const w = window.innerWidth;
    const h = window.innerHeight;

    const launchCannon = (x: number, y: number, baseAngle: number, spread: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * spread;
        const speed = 420 + Math.random() * 560;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 8 + Math.random() * 10,
          color: FESTIVE_COLORS[Math.floor(Math.random() * FESTIVE_COLORS.length)],
          shape: i % 4 === 0 ? 'star' : i % 5 === 0 ? 'circle' : 'ribbon',
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 11,
          gravity: 520,
          drag: 0.985,
          life: 0,
          maxLife: 2.0 + Math.random() * 1.4,
        });
      }
      this.startLoop();
    };

    // Wave 1: Left & right corner cannons + center burst
    launchCannon(w * 0.08, h * 0.78, -Math.PI * 0.34, 0.7, 60);
    launchCannon(w * 0.92, h * 0.78, -Math.PI * 0.66, 0.7, 60);
    launchCannon(w * 0.5, h * 0.42, -Math.PI * 0.5, Math.PI * 1.8, 55);

    // Wave 2: Top celebratory shower
    const t1 = window.setTimeout(() => {
      launchCannon(w * 0.25, h * 0.15, Math.PI * 0.42, 1.1, 45);
      launchCannon(w * 0.75, h * 0.15, Math.PI * 0.58, 1.1, 45);
    }, 450);

    // Wave 3: Encore gold & rainbow burst
    const t2 = window.setTimeout(() => {
      launchCannon(w * 0.5, h * 0.35, -Math.PI * 0.5, Math.PI * 2, 65);
    }, 950);

    this.scheduledTimers.push(t1, t2);
  }

  public clear(): void {
    this.clearScheduled();
    this.particles = [];
    this.rings = [];
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.ctx) {
      this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  private clearScheduled(): void {
    this.scheduledTimers.forEach((id) => window.clearTimeout(id));
    this.scheduledTimers = [];
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    const dt = Math.min((now - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = now;

    if (!this.ctx) {
      this.rafId = null;
      return;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    // Update & render expanding rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const progress = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentRadius = r.radius + (r.maxRadius - r.radius) * eased;
      const alpha = (1 - progress) * 0.55;

      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, currentRadius, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(2, 12 * (1 - progress));
      ctx.stroke();
      ctx.restore();
    }

    // Update & render particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }

      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.rotationSpeed * dt;

      const progress = p.life / p.maxLife;
      const alpha = progress < 0.72 ? 1 : Math.max(0, 1 - (progress - 0.72) / 0.28);

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'ribbon') {
        const flutter = Math.cos(p.life * 10 + i);
        ctx.fillRect(-p.size * 0.65, -p.size * 0.35 * flutter, p.size * 1.3, p.size * 0.7);
      } else {
        this.drawStar(ctx, p.size * 0.75);
      }
      ctx.restore();
    }

    if (this.particles.length > 0 || this.rings.length > 0) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.rafId = null;
    }
  };

  private drawStar(ctx: CanvasRenderingContext2D, outerRadius: number): void {
    const innerRadius = outerRadius * 0.45;
    const spikes = 5;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const angle = (Math.PI * i) / spikes - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
}
