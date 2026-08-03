import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../utils/scroll';

export default function Hero({ onExplore }: { onExplore: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const animated = !prefersReducedMotion();
    let animId: number;
    const particles: { x: number; y: number; vx: number; vy: number; r: number; color: string; pulse: number }[] = [];
    const colors = ['#00d4ff', '#a855f7', '#f472b6', '#34d399', '#fbbf24', '#fb7185', '#818cf8'];
    const connections: [number, number][] = [];

    const resize = () => {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };
    resize();

    // Create nodes for a network-like visualization
    const nodeCount = 35;
    for (let i = 0; i < nodeCount; i++) {
      particles.push({
        x: Math.random() * canvas.offsetWidth,
        y: Math.random() * canvas.offsetHeight,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        r: 2 + Math.random() * 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        pulse: Math.random() * Math.PI * 2
      });
    }

    // Create connections
    for (let i = 0; i < nodeCount; i++) {
      for (let j = i + 1; j < nodeCount; j++) {
        if (Math.random() < 0.08) connections.push([i, j]);
      }
    }

    const animate = () => {
      ctx.clearRect(0, 0, canvas.offsetWidth, canvas.offsetHeight);

      // Update and draw connections
      for (const [i, j] of connections) {
        const a = particles[i], b = particles[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 250) {
          const alpha = (1 - dist / 250) * 0.15;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
          grad.addColorStop(0, a.color + Math.round(alpha * 255).toString(16).padStart(2, '0'));
          grad.addColorStop(1, b.color + Math.round(alpha * 255).toString(16).padStart(2, '0'));
          ctx.strokeStyle = grad;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }

      // Update and draw particles
      for (const p of particles) {
        if (animated) {
          p.x += p.vx;
          p.y += p.vy;
          p.pulse += 0.02;

          if (p.x < 0 || p.x > canvas.offsetWidth) p.vx *= -1;
          if (p.y < 0 || p.y > canvas.offsetHeight) p.vy *= -1;
        }

        const glowR = p.r + Math.sin(p.pulse) * 1.5;
        const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR * 4);
        gradient.addColorStop(0, p.color + '60');
        gradient.addColorStop(1, p.color + '00');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(p.x, p.y, glowR * 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Reduced motion: render one static frame of the network instead of looping forever.
      if (animated) animId = requestAnimationFrame(animate);
    };
    animate();

    const onResize = () => {
      resize();
      if (!animated) animate();
    };

    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" aria-hidden="true" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-dark-900/50 to-dark-900" aria-hidden="true" />
      
      <div className="relative z-10 text-center px-6 max-w-5xl mx-auto">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-card text-sm text-slate-400 mb-8">
          <span className="w-2 h-2 rounded-full bg-accent-teal animate-pulse" />
          Based on Sutton &amp; Barto — 2nd Edition
        </div>

        <h1 className="text-5xl sm:text-7xl lg:text-8xl font-black tracking-tight mb-6 leading-[0.9]">
          <span className="gradient-text">RL Odyssey</span>
        </h1>
        
        <p className="text-xl sm:text-2xl text-slate-400 max-w-3xl mx-auto mb-4 font-light leading-relaxed">
          An interactive visual guide to{' '}
          <span className="text-accent-cyan font-medium">Reinforcement Learning</span>
        </p>
        <p className="text-base text-slate-500 max-w-2xl mx-auto mb-12">
          Explore bandits, MDPs, dynamic programming, TD learning, function approximation, and policy gradients — 
          all with live, interactive visualizations inspired by the beauty of mathematics.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={onExplore}
            className="group px-8 py-4 rounded-2xl bg-gradient-to-r from-accent-cyan to-accent-purple text-dark-900 font-bold text-lg transition-all hover:scale-105 hover:shadow-[0_0_40px_rgba(0,212,255,0.3)]"
          >
            Begin Your Odyssey
            <span className="inline-block ml-2 group-hover:translate-x-1 transition-transform">→</span>
          </button>
          <a
            href="http://incompleteideas.net/book/the-book-2nd.html"
            target="_blank"
            rel="noopener noreferrer"
            className="px-8 py-4 rounded-2xl glass-card text-slate-300 font-medium text-lg hover:text-white transition-colors"
          >
            📖 Read the Book
          </a>
        </div>

        <div className="mt-20 grid grid-cols-3 sm:grid-cols-5 gap-4 max-w-2xl mx-auto">
          {[
            { icon: '🎰', label: 'Bandits' },
            { icon: '🔗', label: 'MDPs' },
            { icon: '📐', label: 'DP' },
            { icon: '⚡', label: 'TD' },
            { icon: '🎯', label: 'Policy' },
          ].map((item, i) => (
            <div key={i} className="flex flex-col items-center gap-2 opacity-60 hover:opacity-100 transition-opacity">
              <span className="text-2xl">{item.icon}</span>
              <span className="text-xs text-slate-500 font-medium">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
        <svg className="w-6 h-6 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
        </svg>
      </div>
    </section>
  );
}
