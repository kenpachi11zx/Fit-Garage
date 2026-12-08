import { useEffect, useRef } from 'react';
import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend,
  type ChartConfiguration,
} from 'chart.js';
import { motion, useReducedMotion } from 'motion/react';
import { FG_EASE } from './MotionPrimitives.tsx';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend
);

interface ChartCanvasProps {
  config: ChartConfiguration;
  heightClass?: string;
}

export function ChartCanvas({ config, heightClass = 'h-64' }: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const enhancedConfig: ChartConfiguration = {
      ...config,
      options: {
        ...config.options,
        animation: prefersReduced
          ? false
          : {
              duration: 720,
              easing: 'easeOutQuart',
            },
      },
    };

    chartRef.current = new Chart(canvas, enhancedConfig);
    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [config, prefersReduced]);

  return (
    <motion.div
      initial={prefersReduced ? undefined : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: FG_EASE }}
      className={`relative w-full ${heightClass}`}
    >
      <canvas ref={canvasRef} />
    </motion.div>
  );
}
