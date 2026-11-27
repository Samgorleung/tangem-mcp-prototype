import { useEffect, useRef } from 'react';
import {
  Activity,
  CloudLightning,
  CloudRain,
  EyeOff,
  PieChart,
  Route,
  ShieldCheck,
  Sun,
  TrendingUp,
} from 'lucide-react';
import type {
  HealthSignalTile,
  HealthTone,
  PortfolioHealthReport,
  WeatherCondition,
} from '../utils/portfolioHealth';

interface PortfolioHealthCardProps {
  report: PortfolioHealthReport;
  highlighted?: boolean;
}

function pillClassForTone(tone: HealthTone): string {
  if (tone === 'green') return 'pill-emerald';
  if (tone === 'amber') return 'pill-amber';
  if (tone === 'red') return 'pill-red';
  return 'pill-slate';
}

function renderWeatherIcon(condition: WeatherCondition) {
  switch (condition) {
    case 'Storm':
      return <CloudLightning size={15} />;
    case 'Rain':
      return <CloudRain size={15} />;
    case 'Rally':
      return <TrendingUp size={15} />;
    case 'Clear':
      return <Sun size={15} />;
    case 'Off':
      return <EyeOff size={15} />;
    default:
      return <Activity size={15} />;
  }
}

function renderSignalIcon(tile: HealthSignalTile, weatherCondition: WeatherCondition) {
  switch (tile.id) {
    case 'hygiene':
      return <ShieldCheck size={15} />;
    case 'concentration':
      return <PieChart size={15} />;
    case 'routes':
      return <Route size={15} />;
    case 'weather':
      return renderWeatherIcon(weatherCondition);
  }
}

export function PortfolioHealthCard({
  report,
  highlighted = false,
}: PortfolioHealthCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (highlighted && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlighted]);

  const tiles: HealthSignalTile[] = [
    report.signals.hygiene,
    report.signals.concentration,
    report.signals.routes,
    report.signals.weather,
  ];

  return (
    <section
      ref={cardRef}
      className={`card health-card ${highlighted ? 'autopilot-highlight' : ''}`}
      aria-label="Portfolio Health Dashboard"
    >
      <div className="health-header">
        <div className="health-title-block">
          <div className="eyebrow">
            <Activity size={14} />
            <span>v0.3.0 Portfolio Health Dashboard</span>
            {highlighted && <span className="pill pill-blue">Autopilot Focus</span>}
          </div>
          <h2>Portfolio Health Summary</h2>
          <p className="muted-sm">{report.summary}</p>
        </div>

        <div className={`health-score-badge health-score-${report.overallTone}`}>
          <div className="health-score-value">
            <strong>{report.overallScore}</strong>
            <span>/100</span>
          </div>
          <span className={`pill ${pillClassForTone(report.overallTone)}`}>
            {report.overallLabel}
          </span>
        </div>
      </div>

      <div className="health-signals-grid">
        {tiles.map((tile) => (
          <div key={tile.id} className={`health-tile health-tile-${tile.tone}`}>
            <div className="health-tile-top">
              <span className="health-tile-title">
                {renderSignalIcon(tile, report.weatherCondition)}
                {tile.title}
              </span>
              <span className={`pill ${pillClassForTone(tile.tone)}`}>{tile.statusLabel}</span>
            </div>
            <div className="health-tile-headline">{tile.headline}</div>
            <p className="health-tile-detail">{tile.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
