const PARTICLES = [
  { left: '8%', top: '82%', size: 3, duration: '11s', delay: '0s' },
  { left: '16%', top: '68%', size: 2, duration: '14s', delay: '1.5s' },
  { left: '25%', top: '88%', size: 4, duration: '12s', delay: '3s' },
  { left: '34%', top: '74%', size: 2.5, duration: '16s', delay: '0.8s' },
  { left: '46%', top: '86%', size: 3, duration: '13s', delay: '2.2s' },
  { left: '58%', top: '79%', size: 2, duration: '15s', delay: '4s' },
  { left: '67%', top: '90%', size: 3.5, duration: '10.5s', delay: '1.1s' },
  { left: '76%', top: '72%', size: 2.5, duration: '13.5s', delay: '2.8s' },
  { left: '85%', top: '85%', size: 3, duration: '12.5s', delay: '0.4s' },
  { left: '92%', top: '76%', size: 2, duration: '14.5s', delay: '3.4s' },
];

export function AmbientParticles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="animate-float-dust absolute rounded-full bg-[#E8C96A]/50"
          style={{
            left: p.left,
            top: p.top,
            width: `${p.size}px`,
            height: `${p.size}px`,
            animationDuration: p.duration,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  );
}
