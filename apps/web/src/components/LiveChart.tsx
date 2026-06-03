import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';

interface LiveChartProps {
  /** Timestamps (epoch s) */
  x: number[];
  /** Valeurs */
  y: number[];
  color: string;
  height?: number;
  min?: number;
  max?: number;
  /** Mode détaillé : axes visibles + échelle de temps. */
  showAxes?: boolean;
  /** Formatte la valeur de l'axe Y (ex. pourcentage, octets). */
  fmtY?: (v: number) => string;
}

const AXIS_STROKE = '#7c8499';
const GRID = { stroke: '#ffffff10', width: 1 };

/**
 * Wrapper uPlot : rendu canvas léger, pensé pour le streaming haute fréquence.
 * On réutilise une seule instance et on met à jour les données via setData()
 * (pas de recréation à chaque tick → 60 fps tenus).
 */
export function LiveChart({ x, y, color, height = 64, min = 0, max, showAxes = false, fmtY }: LiveChartProps) {
  const elRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);

  useEffect(() => {
    if (!elRef.current) return;
    const width = elRef.current.clientWidth || 280;

    const opts: uPlot.Options = {
      width,
      height,
      cursor: showAxes ? { x: true, y: false } : { show: false },
      legend: { show: false },
      padding: showAxes ? [8, 8, 0, 0] : [2, 0, 0, 0],
      scales: {
        x: { time: showAxes },
        y: { range: [min, max ?? null] as uPlot.Scale.Range },
      },
      axes: showAxes
        ? [
            { stroke: AXIS_STROKE, grid: GRID, ticks: { stroke: '#ffffff10' }, size: 30 },
            {
              stroke: AXIS_STROKE,
              grid: GRID,
              ticks: { stroke: '#ffffff10' },
              size: 46,
              values: fmtY ? (_u, splits) => splits.map((v) => fmtY(v)) : undefined,
            },
          ]
        : [{ show: false }, { show: false }],
      series: [
        {},
        {
          stroke: color,
          width: 2,
          fill: `color-mix(in oklab, ${color} 10%, transparent)`,
          points: { show: false },
        },
      ],
    };

    const plot = new uPlot(opts, [x, y], elRef.current);
    plotRef.current = plot;

    const ro = new ResizeObserver(() => {
      if (elRef.current) plot.setSize({ width: elRef.current.clientWidth, height });
    });
    ro.observe(elRef.current);

    return () => {
      ro.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
    // Recrée seulement si la couleur/hauteur/mode change.
  }, [color, height, min, max, showAxes, fmtY]);

  useEffect(() => {
    plotRef.current?.setData([x, y]);
  }, [x, y]);

  return <div ref={elRef} className="w-full" style={{ height }} />;
}
