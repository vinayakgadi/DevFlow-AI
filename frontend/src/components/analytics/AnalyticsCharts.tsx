import React from 'react';

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export const DonutChartCard: React.FC<{
  title: string;
  subtitle?: string;
  segments: DonutSegment[];
  emptyText?: string;
}> = ({ title, subtitle, segments, emptyText = 'No records available for the selected filters.' }) => {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  let accumulatedOffset = 0;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-[#101C2C]">{title}</h3>
        {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
      </div>

      {total === 0 ? (
        <div className="py-10 text-center text-xs text-[#64748B]">{emptyText}</div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative h-36 w-36 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 140 140" className="h-36 w-36 -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="transparent"
                stroke="#F1F5F9"
                strokeWidth="18"
              />
              {segments
                .filter((s) => s.value > 0)
                .map((seg) => {
                  const pct = seg.value / total;
                  const dashLength = pct * circumference;
                  const dashOffset = -accumulatedOffset;
                  accumulatedOffset += dashLength;
                  return (
                    <circle
                      key={seg.label}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={`${dashLength} ${circumference}`}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-[#101C2C]">{total}</span>
              <span className="text-[10px] font-medium text-[#64748B] uppercase">Total</span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2">
            {segments.map((seg) => {
              const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
              return (
                <div key={seg.label} className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="text-[#1E293B] truncate">{seg.label}</span>
                  </div>
                  <span className="font-mono text-[#64748B] shrink-0">
                    {seg.value} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export interface TrendSeriesPoint {
  label: string;
  primary: number;
  secondary?: number;
}

export const LineTrendChartCard: React.FC<{
  title: string;
  subtitle?: string;
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor?: string;
  secondaryColor?: string;
  points: TrendSeriesPoint[];
  emptyText?: string;
}> = ({
  title,
  subtitle,
  primaryLabel,
  secondaryLabel,
  primaryColor = '#14B8A6',
  secondaryColor = '#101C2C',
  points,
  emptyText = 'Insufficient historical data for this period.',
}) => {
  const width = 560;
  const height = 200;
  const padX = 36;
  const padY = 24;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const maxValue = Math.max(
    1,
    ...points.map((p) => Math.max(p.primary, p.secondary ?? 0))
  );

  const buildPath = (getter: (p: TrendSeriesPoint) => number) => {
    if (points.length === 0) return '';
    return points
      .map((p, idx) => {
        const x =
          points.length === 1
            ? padX + plotW / 2
            : padX + (idx / (points.length - 1)) * plotW;
        const y = padY + plotH - (getter(p) / maxValue) * plotH;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const primaryPath = buildPath((p) => p.primary);
  const secondaryPath = secondaryLabel ? buildPath((p) => p.secondary ?? 0) : '';

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#101C2C]">{title}</h3>
          {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-4 text-[11px] text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: secondaryColor }}
              />
              {secondaryLabel}
            </span>
          )}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#64748B]">{emptyText}</div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[360px] h-48">
            {[0, 0.25, 0.5, 0.75, 1].map((step) => {
              const y = padY + plotH * (1 - step);
              const val = Math.round(maxValue * step);
              return (
                <g key={step}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                  />
                  <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#64748B">
                    {val}
                  </text>
                </g>
              );
            })}

            {secondaryPath && (
              <path
                d={secondaryPath}
                fill="none"
                stroke={secondaryColor}
                strokeWidth="2.2"
                strokeDasharray="5 4"
              />
            )}

            <path d={primaryPath} fill="none" stroke={primaryColor} strokeWidth="2.5" />

            {points.map((p, idx) => {
              const x =
                points.length === 1
                  ? padX + plotW / 2
                  : padX + (idx / (points.length - 1)) * plotW;
              const y = padY + plotH - (p.primary / maxValue) * plotH;
              const showLabel =
                points.length <= 7 ||
                idx === 0 ||
                idx === points.length - 1 ||
                idx === Math.floor(points.length / 2);

              return (
                <g key={`${p.label}-${idx}`}>
                  <circle cx={x} cy={y} r="3.5" fill={primaryColor} />
                  <title>{`${p.label}: ${primaryLabel}=${p.primary}${
                    secondaryLabel ? `, ${secondaryLabel}=${p.secondary ?? 0}` : ''
                  }`}</title>
                  {showLabel && (
                    <text
                      x={x}
                      y={height - 6}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#64748B"
                    >
                      {p.label.slice(5)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
};
