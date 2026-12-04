export type DonutSegment = { key: string; value: number; color: string };

type DonutChartProps = {
  segments: readonly DonutSegment[];
  label: string;
  centerValue: string;
  centerCaption?: string;
  size?: number;
  thickness?: number;
};

/** Rosca em SVG com pequenos espaços entre fatias. Decorativa para leitores de tela além do rótulo. */
export function DonutChart({ segments, label, centerValue, centerCaption, size = 120, thickness = 14 }: DonutChartProps) {
  const total = segments.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const gap = segments.length > 1 ? Math.min(2, circumference * 0.01) : 0;
  let offset = 0;
  return <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="block animate-donut-in motion-reduce:animate-none">
      <circle cx={size / 2} cy={size / 2} r={radius} className="stroke-elevated" strokeWidth={thickness} fill="none" />
      {total > 0 && segments.map((segment) => {
        const length = (Math.max(0, segment.value) / total) * circumference;
        const dash = Math.max(0, length - gap);
        const element = <circle key={segment.key} cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={thickness}
          style={{ stroke: segment.color }} strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={-offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`} />;
        offset += length;
        return element;
      })}
    </svg>
    <span className="absolute inset-0 grid place-content-center justify-items-center text-center" aria-hidden="true"><strong className="text-[14px] font-semibold tracking-[-0.02em] tabular-nums text-foreground">{centerValue}</strong>{centerCaption && <small className="text-[11px] text-muted-foreground">{centerCaption}</small>}</span>
  </div>;
}

