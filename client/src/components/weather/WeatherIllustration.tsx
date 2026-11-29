import { useState } from 'react';
import './WeatherIllustration.css';

type WeatherKind = 'sun' | 'partly' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'storm' | 'snow' | 'unknown';

interface WeatherIllustrationProps {
  icon: string;
  weatherCode: number;
  description: string;
}

function getWeatherKind(icon: string, code: number): WeatherKind {
  if (Number.isFinite(code)) {
    if (code === 0) return 'sun';
    if (code === 1 || code === 2) return 'partly';
    if (code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if ([51, 53, 55, 56, 57].includes(code)) return 'drizzle';
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain';
    if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
    if ([95, 96, 99].includes(code)) return 'storm';
  }

  const normalized = icon.toLowerCase().trim();
  if (normalized === 'sun') return 'sun';
  if (normalized === 'cloud-sun') return 'partly';
  if (normalized === 'cloud') return 'cloud';
  if (normalized === 'cloud-drizzle') return 'drizzle';
  if (normalized === 'cloud-rain') return 'rain';
  if (normalized === 'snowflake') return 'snow';
  if (normalized === 'zap') return 'storm';
  return 'unknown';
}

function WeatherScene({ kind, label }: { kind: WeatherKind; label: string }) {
  const cloud = (
    <g className="weather-illustration__cloud" fill="#f8fbf5" stroke="#6e9272" strokeWidth="1.7">
      <path d="M48 71h47a14 14 0 0 0 0-28 21 21 0 0 0-40-4 16 16 0 0 0-7 32Z" />
    </g>
  );

  const sun = (
    <g className="weather-illustration__sun">
      <g className="weather-illustration__sun-rays" stroke="#d5a92f" strokeWidth="2.2" strokeLinecap="round">
        <path d="M82 13v6M82 65v6M53 42h6M105 42h6M61.5 21.5l4.2 4.2M98.3 58.3l4.2 4.2M102.5 21.5l-4.2 4.2M65.7 58.3l-4.2 4.2" />
      </g>
      <circle cx="82" cy="42" r="16" fill="#f2c94c" stroke="#d5a92f" strokeWidth="1.5" />
    </g>
  );

  return (
    <svg className="weather-illustration__svg" viewBox="0 0 154 118" role="img" aria-label={label}>
      <path d="M20 101c20-7 38-6 57 0s39 7 58-1" fill="none" stroke="#9fbd8c" strokeWidth="2" strokeLinecap="round" />
      {kind === 'sun' && sun}
      {kind === 'partly' && <>{sun}<g className="weather-illustration__cloud--back">{cloud}</g></>}
      {kind === 'cloud' && cloud}
      {kind === 'fog' && (
        <>
          <g className="weather-illustration__cloud--back">{cloud}</g>
          <g className="weather-illustration__mist" fill="none" stroke="#8ba99b" strokeWidth="3" strokeLinecap="round">
            <path d="M42 79h68" />
          </g>
          <g className="weather-illustration__mist weather-illustration__mist--two" fill="none" stroke="#8ba99b" strokeWidth="3" strokeLinecap="round">
            <path d="M51 88h58" />
          </g>
        </>
      )}
      {(kind === 'drizzle' || kind === 'rain' || kind === 'storm') && (
        <>
          {cloud}
          <g className="weather-illustration__rain" fill="none" stroke="#6e9bb0" strokeWidth="2.5" strokeLinecap="round">
            <path d="m59 82-3 7" />
          </g>
          <g className="weather-illustration__rain weather-illustration__rain--two" fill="none" stroke="#6e9bb0" strokeWidth="2.5" strokeLinecap="round">
            <path d="m76 82-3 7" />
          </g>
          {kind !== 'drizzle' && (
            <g className="weather-illustration__rain weather-illustration__rain--three" fill="none" stroke="#6e9bb0" strokeWidth="2.5" strokeLinecap="round">
              <path d="m94 82-3 7" />
            </g>
          )}
          {kind === 'storm' && (
            <path className="weather-illustration__bolt" d="m82 74-9 16h8l-4 12 14-19h-9l5-9Z" fill="#f2c94c" stroke="#d5a92f" strokeWidth="1.2" strokeLinejoin="round" />
          )}
        </>
      )}
      {kind === 'snow' && (
        <>
          {cloud}
          <g className="weather-illustration__snow" fill="#f8fbf5" stroke="#6e9bb0" strokeWidth="1.5">
            <circle cx="59" cy="87" r="3" />
          </g>
          <g className="weather-illustration__snow weather-illustration__snow--two" fill="#f8fbf5" stroke="#6e9bb0" strokeWidth="1.5">
            <circle cx="77" cy="91" r="3" />
          </g>
          <g className="weather-illustration__snow weather-illustration__snow--three" fill="#f8fbf5" stroke="#6e9bb0" strokeWidth="1.5">
            <circle cx="96" cy="86" r="3" />
          </g>
        </>
      )}
      {kind === 'unknown' && (
        <g className="weather-illustration__cloud" fill="#f8fbf5" stroke="#829786" strokeWidth="1.7">
          <path d="M48 71h47a14 14 0 0 0 0-28 21 21 0 0 0-40-4 16 16 0 0 0-7 32Z" />
          <path d="M72 51v10m0 5v.5" fill="none" stroke="#63783d" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export default function WeatherIllustration({ icon, weatherCode, description }: WeatherIllustrationProps) {
  const [paused, setPaused] = useState(false);
  const kind = getWeatherKind(icon, weatherCode);
  const labels: Record<WeatherKind, string> = {
    sun: 'Céu claro',
    partly: 'Parcialmente nublado',
    cloud: 'Nublado',
    fog: 'Neblina',
    drizzle: 'Garoa',
    rain: 'Chuva',
    storm: 'Tempestade',
    snow: 'Neve',
    unknown: 'Condição do tempo não identificada',
  };

  return (
    <div className={`weather-illustration${paused ? ' weather-illustration--paused' : ''}`}>
      <WeatherScene kind={kind} label={`${labels[kind]}: ${description}`} />
      <button
        type="button"
        className="weather-illustration__pause"
        aria-label={paused ? 'Retomar animação do clima' : 'Pausar animação do clima'}
        aria-pressed={paused}
        onClick={() => setPaused((current) => !current)}
      >
        <span aria-hidden="true">{paused ? '▶' : 'Ⅱ'}</span>
        {paused ? 'Retomar' : 'Pausar'}
      </button>
    </div>
  );
}
