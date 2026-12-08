import React, { useMemo, useState } from 'react';
import { Check, Edit3 } from 'lucide-react';
import type {
  AnalogClockThemeId,
  ClockMode,
  ClockPreferences,
  DigitalClockThemeId,
} from '../types/widget';

interface ClockCardProps {
  now: Date;
  prefs: ClockPreferences;
  onUpdatePrefs: (patch: Partial<ClockPreferences>) => void;
  clockOnlyMode?: boolean;
  onToggleClockOnly?: () => void;
}

interface AnalogThemeConfig {
  id: AnalogClockThemeId;
  name: string;
  desc: string;
  swatchBg: string;
  swatchRing: string;
  swatchAccent: string;
  outerFrame: string;
  innerDial: string;
  dialStroke: string;
  majorTick: string;
  minorTick: string;
  numeralColor: string;
  numeralStyle: 'all' | 'cardinal' | 'none';
  hourHand: string;
  minuteHand: string;
  secondHand: string;
  centerCap: string;
  secondStyle: 'classic' | 'lollipop' | 'needle';
  cardBgClass: string;
  subTextClass: string;
}

interface DigitalThemeConfig {
  id: DigitalClockThemeId;
  name: string;
  desc: string;
  swatchBg: string;
  swatchText: string;
  swatchAccent: string;
}

const ANALOG_THEMES: AnalogThemeConfig[] = [
  {
    id: 'classroom-wood',
    name: '교실 우드',
    desc: '선명한 1~12 숫자와 따뜻한 우드 테두리',
    swatchBg: '#FDFBF5',
    swatchRing: '#A67247',
    swatchAccent: '#D9534F',
    outerFrame: '#9A6B44',
    innerDial: '#FFFDF7',
    dialStroke: '#78502E',
    majorTick: '#473628',
    minorTick: '#C7B8A5',
    numeralColor: '#2B2118',
    numeralStyle: 'all',
    hourHand: '#2B2118',
    minuteHand: '#3E2F23',
    secondHand: '#C84B31',
    centerCap: '#C84B31',
    secondStyle: 'classic',
    cardBgClass: 'bg-[#FAF6EE] dark:bg-slate-900/90 border-[#E5DAC8] dark:border-slate-800',
    subTextClass: 'text-[#6B5744] dark:text-slate-300',
  },
  {
    id: 'swiss-rail',
    name: '스위스 역 시계',
    desc: '굵은 바톤 눈금과 레드 원형 초침',
    swatchBg: '#FFFFFF',
    swatchRing: '#334155',
    swatchAccent: '#DC2626',
    outerFrame: '#334155',
    innerDial: '#FFFFFF',
    dialStroke: '#CBD5E1',
    majorTick: '#0F172A',
    minorTick: '#64748B',
    numeralColor: '#0F172A',
    numeralStyle: 'none',
    hourHand: '#0F172A',
    minuteHand: '#0F172A',
    secondHand: '#DC2626',
    centerCap: '#DC2626',
    secondStyle: 'lollipop',
    cardBgClass: 'bg-slate-50/90 dark:bg-slate-900/90 border-slate-200 dark:border-slate-800',
    subTextClass: 'text-slate-600 dark:text-slate-300',
  },
  {
    id: 'bauhaus-minimal',
    name: '바우하우스 모던',
    desc: '절제된 12·3·6·9 인덱스와 틸 포인트',
    swatchBg: '#F8FAFC',
    swatchRing: '#0F766E',
    swatchAccent: '#0D9488',
    outerFrame: '#1E293B',
    innerDial: '#F8FAFC',
    dialStroke: '#E2E8F0',
    majorTick: '#0F172A',
    minorTick: '#CBD5E1',
    numeralColor: '#1E293B',
    numeralStyle: 'cardinal',
    hourHand: '#0F172A',
    minuteHand: '#334155',
    secondHand: '#0D9488',
    centerCap: '#0D9488',
    secondStyle: 'needle',
    cardBgClass: 'bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800',
    subTextClass: 'text-slate-600 dark:text-slate-300',
  },
  {
    id: 'midnight-brass',
    name: '미드나잇 브라스',
    desc: '딥 네이비 다이얼과 황동 골드 바늘',
    swatchBg: '#0F172A',
    swatchRing: '#C59D5F',
    swatchAccent: '#E5C17B',
    outerFrame: '#B8914E',
    innerDial: '#0F172A',
    dialStroke: '#334155',
    majorTick: '#E5C17B',
    minorTick: '#475569',
    numeralColor: '#F3DCAA',
    numeralStyle: 'cardinal',
    hourHand: '#F8E6BE',
    minuteHand: '#E5C17B',
    secondHand: '#38BDF8',
    centerCap: '#E5C17B',
    secondStyle: 'needle',
    cardBgClass: 'bg-[#0B1220] border-slate-800',
    subTextClass: 'text-slate-300',
  },
  {
    id: 'chalkboard-green',
    name: '칠판 그린',
    desc: '교실 흑판 감성의 딥그린·분필 숫자',
    swatchBg: '#163B30',
    swatchRing: '#8B5E3C',
    swatchAccent: '#FACC15',
    outerFrame: '#8B5E3C',
    innerDial: '#15382E',
    dialStroke: '#255647',
    majorTick: '#F1F5F0',
    minorTick: '#5E8A7B',
    numeralColor: '#F4F7F2',
    numeralStyle: 'all',
    hourHand: '#FFFFFF',
    minuteHand: '#E2EBE4',
    secondHand: '#FACC15',
    centerCap: '#FACC15',
    secondStyle: 'classic',
    cardBgClass: 'bg-[#102C24] border-[#1F4A3D]',
    subTextClass: 'text-[#C8DED4]',
  },
];

const DIGITAL_THEMES: DigitalThemeConfig[] = [
  {
    id: 'flip-desk',
    name: '데스크 플립',
    desc: '분할 패널 스타일의 클래식 탁상 시계',
    swatchBg: '#1E293B',
    swatchText: '#FFFFFF',
    swatchAccent: '#F59E0B',
  },
  {
    id: 'oled-obsidian',
    name: 'OLED 다크',
    desc: '고대비 블랙 배경과 선명한 화이트 숫자',
    swatchBg: '#090D16',
    swatchText: '#F8FAFC',
    swatchAccent: '#14B8A6',
  },
  {
    id: 'retro-lcd',
    name: '클래식 LCD',
    desc: '전자탁상시계 감성의 세이지 LCD 화면',
    swatchBg: '#C6D2B8',
    swatchText: '#1F2A1E',
    swatchAccent: '#3D4D3A',
  },
  {
    id: 'warm-paper',
    name: '미니멀 페이퍼',
    desc: '밝고 정갈한 라이트 타이포그래피',
    swatchBg: '#FAF8F3',
    swatchText: '#1C1917',
    swatchAccent: '#0F766E',
  },
  {
    id: 'slate-teal',
    name: '에듀데스크 틸',
    desc: '에듀데스크 시그니처 딥틸 와이드 디스플레이',
    swatchBg: '#11423F',
    swatchText: '#F0FDFA',
    swatchAccent: '#5EEAD4',
  },
];

const KOREAN_DAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatFullKoreanDate(d: Date): string {
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${KOREAN_DAYS[d.getDay()]})`;
}

const AnalogClockFace: React.FC<{
  now: Date;
  theme: AnalogThemeConfig;
  showSeconds: boolean;
}> = ({ now, theme, showSeconds }) => {
  const hours = now.getHours() % 12;
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  const hourAngle = hours * 30 + minutes * 0.5 + seconds * (0.5 / 60);
  const minuteAngle = minutes * 6 + seconds * 0.1;
  const secondAngle = seconds * 6;

  const isSwiss = theme.id === 'swiss-rail';
  const ticks = useMemo(() => Array.from({ length: 60 }, (_, i) => i), []);
  const numerals = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), []);

  return (
    <svg
      viewBox="0 0 220 220"
      className="w-44 h-44 sm:w-48 sm:h-48 shrink-0 select-none"
      role="img"
      aria-label={`아날로그 시계 ${pad2(now.getHours())}:${pad2(minutes)}`}
    >
      {/* Outer Frame */}
      <circle cx="110" cy="110" r="105" fill={theme.outerFrame} />
      {/* Inner Bezel Ring */}
      <circle
        cx="110"
        cy="110"
        r="96"
        fill={theme.innerDial}
        stroke={theme.dialStroke}
        strokeWidth="1.5"
      />

      {/* 60 Minute & 12 Hour Tick Marks */}
      {ticks.map((tick) => {
        const isHour = tick % 5 === 0;
        const angle = tick * 6;
        if (isSwiss) {
          return (
            <line
              key={tick}
              x1="110"
              y1={isHour ? 22 : 23}
              x2="110"
              y2={isHour ? 37 : 29}
              stroke={isHour ? theme.majorTick : theme.minorTick}
              strokeWidth={isHour ? 4.2 : 1.5}
              strokeLinecap="butt"
              transform={`rotate(${angle} 110 110)`}
            />
          );
        }
        return (
          <line
            key={tick}
            x1="110"
            y1="21"
            x2="110"
            y2={isHour ? 29 : 25}
            stroke={isHour ? theme.majorTick : theme.minorTick}
            strokeWidth={isHour ? 2.2 : 1}
            strokeLinecap="round"
            transform={`rotate(${angle} 110 110)`}
          />
        );
      })}

      {/* Hour Numerals */}
      {theme.numeralStyle !== 'none' &&
        numerals.map((num) => {
          if (theme.numeralStyle === 'cardinal' && num % 3 !== 0) return null;
          const rad = ((num * 30 - 90) * Math.PI) / 180;
          const radius = theme.numeralStyle === 'all' ? 72 : 73;
          const x = 110 + Math.cos(rad) * radius;
          const y = 110 + Math.sin(rad) * radius;
          return (
            <text
              key={num}
              x={x}
              y={y}
              fill={theme.numeralColor}
              fontSize={theme.numeralStyle === 'all' ? '14' : '15'}
              fontWeight="700"
              textAnchor="middle"
              dominantBaseline="central"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {num}
            </text>
          );
        })}

      {/* Subtle date plate on Swiss / Midnight themes */}
      {(theme.id === 'swiss-rail' || theme.id === 'midnight-brass') && (
        <g>
          <rect
            x="140"
            y="102"
            width="22"
            height="16"
            rx="2.5"
            fill={theme.id === 'midnight-brass' ? '#1E293B' : '#F1F5F9'}
            stroke={theme.id === 'midnight-brass' ? '#B8914E' : '#CBD5E1'}
            strokeWidth="1"
          />
          <text
            x="151"
            y="110.5"
            fill={theme.id === 'midnight-brass' ? '#F8E6BE' : '#0F172A'}
            fontSize="9.5"
            fontWeight="700"
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {now.getDate()}
          </text>
        </g>
      )}

      {/* Hour Hand */}
      <g transform={`rotate(${hourAngle} 110 110)`}>
        <line
          x1="110"
          y1={isSwiss ? 124 : 118}
          x2="110"
          y2="58"
          stroke={theme.hourHand}
          strokeWidth={isSwiss ? 6.5 : 5}
          strokeLinecap={isSwiss ? 'butt' : 'round'}
        />
      </g>

      {/* Minute Hand */}
      <g transform={`rotate(${minuteAngle} 110 110)`}>
        <line
          x1="110"
          y1={isSwiss ? 128 : 120}
          x2="110"
          y2="38"
          stroke={theme.minuteHand}
          strokeWidth={isSwiss ? 4.5 : 3.5}
          strokeLinecap={isSwiss ? 'butt' : 'round'}
        />
      </g>

      {/* Second Hand */}
      {showSeconds && (
        <g transform={`rotate(${secondAngle} 110 110)`}>
          <line
            x1="110"
            y1="130"
            x2="110"
            y2={theme.secondStyle === 'lollipop' ? 40 : 32}
            stroke={theme.secondHand}
            strokeWidth={theme.secondStyle === 'lollipop' ? 2 : 1.6}
            strokeLinecap="round"
          />
          {theme.secondStyle === 'lollipop' && (
            <circle cx="110" cy="44" r="5.5" fill={theme.secondHand} />
          )}
        </g>
      )}

      {/* Center Cap */}
      <circle cx="110" cy="110" r="4.8" fill={theme.centerCap} />
      <circle cx="110" cy="110" r="1.8" fill={theme.innerDial} />
    </svg>
  );
};

const DigitalClockFace: React.FC<{
  now: Date;
  themeId: DigitalClockThemeId;
  showSeconds: boolean;
  use24Hour: boolean;
}> = ({ now, themeId, showSeconds, use24Hour }) => {
  const rawH = now.getHours();
  const isPM = rawH >= 12;
  const displayH = use24Hour ? rawH : rawH % 12 || 12;
  const hh = pad2(displayH);
  const mm = pad2(now.getMinutes());
  const ss = pad2(now.getSeconds());
  const ampmKr = isPM ? '오후' : '오전';
  const ampmEn = isPM ? 'PM' : 'AM';
  const dateText = formatFullKoreanDate(now);
  const todayIdx = now.getDay();

  if (themeId === 'flip-desk') {
    const FlipTile: React.FC<{ value: string; label?: string; small?: boolean }> = ({
      value,
      label,
      small,
    }) => (
      <div
        className={`relative rounded-lg bg-[#1C2331] border border-slate-700/90 shadow-inner overflow-hidden flex items-center justify-center ${
          small ? 'w-12 h-14' : 'w-[68px] sm:w-[74px] h-20'
        }`}
      >
        <div className="absolute inset-x-0 top-0 h-1/2 bg-white/[0.04]" />
        <span
          className={`font-mono font-bold tabular-nums tracking-tight text-white leading-none ${
            small ? 'text-2xl text-amber-400' : 'text-4xl sm:text-[42px]'
          }`}
        >
          {value}
        </span>
        {/* Mechanical Flip Hinge Line */}
        <div className="absolute inset-x-0 top-1/2 h-[1.5px] bg-black/70" />
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-2.5 bg-slate-950 rounded-r-xs" />
        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-2.5 bg-slate-950 rounded-l-xs" />
        {label && (
          <span className="absolute top-1.5 left-1.5 text-[9px] font-bold tracking-wider text-amber-400">
            {label}
          </span>
        )}
      </div>
    );

    return (
      <div className="rounded-xl bg-[#10151F] border border-slate-800 px-3.5 py-4 text-center">
        <div className="flex items-center justify-center gap-1.5">
          <FlipTile value={hh} label={!use24Hour ? ampmEn : undefined} />
          <span className="font-mono font-bold text-2xl text-slate-500 pb-0.5">:</span>
          <FlipTile value={mm} />
          {showSeconds && (
            <>
              <span className="font-mono font-bold text-xl text-slate-600 pb-0.5">:</span>
              <FlipTile value={ss} small />
            </>
          )}
        </div>
        <div className="mt-3 text-[11px] font-medium text-slate-400 tabular-nums">
          {dateText}
        </div>
      </div>
    );
  }

  if (themeId === 'oled-obsidian') {
    return (
      <div className="rounded-xl bg-[#070B12] border border-slate-800 px-4 py-5 text-center">
        <div className="flex items-baseline justify-center gap-1.5">
          {!use24Hour && (
            <span className="text-xs font-semibold text-teal-400 mr-1">{ampmKr}</span>
          )}
          <span className="font-mono font-bold text-4xl sm:text-[46px] tracking-tight tabular-nums text-white leading-none">
            {hh}:{mm}
          </span>
          {showSeconds && (
            <span className="font-mono font-semibold text-xl tabular-nums text-teal-400 leading-none">
              {ss}
            </span>
          )}
        </div>
        <div className="mt-3 flex items-center justify-center gap-2 text-[11px] text-slate-400 tabular-nums">
          <span>{dateText}</span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span className="text-slate-300">{use24Hour ? '24H' : ampmEn}</span>
        </div>
      </div>
    );
  }

  if (themeId === 'retro-lcd') {
    return (
      <div className="rounded-xl bg-[#2C332B] p-2 border border-[#1E241D]">
        <div className="rounded-lg bg-[#C5D1B6] border-2 border-[#99A88A] shadow-inner px-3.5 py-3.5 text-[#1B241A]">
          {/* Weekday Strip */}
          <div className="flex items-center justify-between text-[10px] font-mono font-bold pb-2 border-b border-[#1B241A]/15">
            {KOREAN_DAYS.map((day, idx) => (
              <span
                key={day}
                className={
                  idx === todayIdx
                    ? 'px-1.5 py-0.5 rounded-xs bg-[#1B241A] text-[#C5D1B6]'
                    : 'opacity-35'
                }
              >
                {day}
              </span>
            ))}
          </div>

          <div className="mt-3 flex items-baseline justify-center gap-1.5">
            {!use24Hour && (
              <span className="font-mono text-xs font-bold tracking-wider opacity-80">
                {ampmEn}
              </span>
            )}
            <span className="font-mono font-bold text-4xl sm:text-[44px] tracking-wider tabular-nums leading-none">
              {hh}:{mm}
            </span>
            {showSeconds && (
              <span className="font-mono font-bold text-xl tabular-nums opacity-80 leading-none">
                {ss}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono font-semibold opacity-75 tabular-nums">
            <span>{`${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`}</span>
            <span>{use24Hour ? '24HR MODE' : '12HR MODE'}</span>
          </div>
        </div>
      </div>
    );
  }

  if (themeId === 'warm-paper') {
    return (
      <div className="rounded-xl bg-[#FAF8F3] dark:bg-slate-900 border border-[#E6DFD1] dark:border-slate-800 px-4 py-5 text-center">
        <div className="text-[11px] font-medium text-[#78716C] dark:text-slate-400 tabular-nums">
          {dateText}
        </div>
        <div className="mt-2 flex items-baseline justify-center gap-1.5">
          {!use24Hour && (
            <span className="text-xs font-semibold text-teal-800 dark:text-teal-400 mr-0.5">
              {ampmKr}
            </span>
          )}
          <span className="font-mono font-semibold text-4xl sm:text-[46px] tracking-tight tabular-nums text-[#1C1917] dark:text-slate-100 leading-none">
            {hh}:{mm}
          </span>
          {showSeconds && (
            <span className="font-mono font-medium text-lg tabular-nums text-[#78716C] dark:text-slate-400 leading-none">
              :{ss}
            </span>
          )}
        </div>
      </div>
    );
  }

  // slate-teal
  return (
    <div className="rounded-xl bg-gradient-to-br from-[#0F2F2E] via-[#134240] to-[#0D2B2A] border border-teal-800/80 px-4 py-5 text-center text-white">
      <div className="flex items-baseline justify-center gap-1.5">
        {!use24Hour && (
          <span className="text-xs font-semibold text-teal-200 mr-1">{ampmKr}</span>
        )}
        <span className="font-mono font-bold text-4xl sm:text-[46px] tracking-tight tabular-nums text-white leading-none">
          {hh}:{mm}
        </span>
        {showSeconds && (
          <span className="font-mono font-semibold text-xl tabular-nums text-teal-300 leading-none">
            {ss}
          </span>
        )}
      </div>
      <div className="mt-3 text-[11px] font-medium text-teal-100/80 tabular-nums">
        {dateText}
      </div>
    </div>
  );
};

export const ClockCard: React.FC<ClockCardProps> = ({
  now,
  prefs,
  onUpdatePrefs,
  clockOnlyMode = false,
  onToggleClockOnly,
}) => {
  const [showControls, setShowControls] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const activeAnalogTheme = useMemo(
    () => ANALOG_THEMES.find((t) => t.id === prefs.analogTheme) ?? ANALOG_THEMES[0],
    [prefs.analogTheme]
  );

  const activeDigitalTheme = useMemo(
    () => DIGITAL_THEMES.find((t) => t.id === prefs.digitalTheme) ?? DIGITAL_THEMES[0],
    [prefs.digitalTheme]
  );

  const activeThemeName =
    prefs.mode === 'analog' ? activeAnalogTheme.name : activeDigitalTheme.name;

  const analogDigitalSubline = useMemo(() => {
    const h24 = now.getHours();
    const isPM = h24 >= 12;
    const h = prefs.use24Hour ? h24 : h24 % 12 || 12;
    const prefix = prefs.use24Hour ? '' : `${isPM ? '오후' : '오전'} `;
    const secPart = prefs.showSeconds ? `:${pad2(now.getSeconds())}` : '';
    return `${prefix}${pad2(h)}:${pad2(now.getMinutes())}${secPart}`;
  }, [now, prefs.showSeconds, prefs.use24Hour]);

  const handleModeChange = (mode: ClockMode) => {
    onUpdatePrefs({ mode });
  };

  if (clockOnlyMode) {
    return (
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          onToggleClockOnly?.();
        }}
        title="시계를 더블클릭하면 전체 대시보드가 다시 펼쳐집니다"
        className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-3 cursor-pointer select-none"
      >
        {prefs.mode === 'analog' ? (
          <div
            className={`rounded-xl border px-3 py-3.5 flex flex-col items-center justify-center transition-colors ${activeAnalogTheme.cardBgClass}`}
          >
            <AnalogClockFace
              now={now}
              theme={activeAnalogTheme}
              showSeconds={prefs.showSeconds}
            />
            <div
              className={`mt-2.5 flex items-center gap-2 text-xs font-medium tabular-nums ${activeAnalogTheme.subTextClass}`}
            >
              <span className="font-mono font-semibold">{analogDigitalSubline}</span>
              <span aria-hidden="true" className="opacity-40">
                ·
              </span>
              <span className="text-[11px]">{formatFullKoreanDate(now)}</span>
            </div>
          </div>
        ) : (
          <DigitalClockFace
            now={now}
            themeId={prefs.digitalTheme}
            showSeconds={prefs.showSeconds}
            use24Hour={prefs.use24Hour}
          />
        )}
      </div>
    );
  }

  const controlsVisible = showControls || isEditing;

  return (
    <div className="h-full bg-white/95 dark:bg-slate-900/95 border border-slate-200/85 dark:border-slate-800 rounded-2xl shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-3.5 flex flex-col justify-center">
      {/* Header with Edit Button — ONLY shown after double-clicking the clock widget */}
      {controlsVisible && (
        <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200/80 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              시계
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {prefs.mode === 'analog' ? '아날로그' : '디지털'} · {activeThemeName}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleClockOnly && (
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setShowControls(false);
                  onToggleClockOnly();
                }}
                className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                시계만 보기
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isEditing) {
                  setIsEditing(false);
                  setShowControls(false);
                } else {
                  setIsEditing(true);
                }
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap shrink-0 transition-colors ${
                isEditing
                  ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                  : 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60'
              }`}
            >
              {isEditing ? (
                <>
                  <Check className="w-3 h-3" />
                  완료
                </>
              ) : (
                <>
                  <Edit3 className="w-3 h-3" />
                  수정
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Clock Display (Double-click to show/hide the Edit button) */}
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (controlsVisible) {
            setIsEditing(false);
            setShowControls(false);
          } else {
            setShowControls(true);
          }
        }}
        title={
          controlsVisible
            ? '시계를 더블클릭하면 수정 버튼을 숨기고 시계만 표시합니다'
            : '시계를 더블클릭하면 테마·형식 수정 버튼이 나타납니다'
        }
        className="cursor-pointer select-none"
      >
        {prefs.mode === 'analog' ? (
          <div
            className={`rounded-xl border px-3 py-3.5 flex flex-col items-center justify-center transition-colors ${activeAnalogTheme.cardBgClass}`}
          >
            <AnalogClockFace
              now={now}
              theme={activeAnalogTheme}
              showSeconds={prefs.showSeconds}
            />
            <div className={`mt-2.5 flex items-center gap-2 text-xs font-medium tabular-nums ${activeAnalogTheme.subTextClass}`}>
              <span className="font-mono font-semibold">{analogDigitalSubline}</span>
              <span aria-hidden="true" className="opacity-40">·</span>
              <span className="text-[11px]">{formatFullKoreanDate(now)}</span>
            </div>
          </div>
        ) : (
          <DigitalClockFace
            now={now}
            themeId={prefs.digitalTheme}
            showSeconds={prefs.showSeconds}
            use24Hour={prefs.use24Hour}
          />
        )}
      </div>

      {/* Inline Theme & Format Editor */}
      {isEditing && (
        <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
          {/* Analog / Digital Segmented Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => handleModeChange('analog')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                prefs.mode === 'analog'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              아날로그 (5테마)
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('digital')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                prefs.mode === 'digital'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              디지털 (5테마)
            </button>
          </div>

          {/* 5 Theme Options */}
          {prefs.mode === 'analog' ? (
            <div className="space-y-1">
              {ANALOG_THEMES.map((theme) => {
                const selected = prefs.analogTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ analogTheme: theme.id })}
                    className={`w-full px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/50 text-blue-950 dark:text-blue-100'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* Mini Analog Dial Swatch */}
                      <span
                        className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center border-2"
                        style={{
                          backgroundColor: theme.swatchBg,
                          borderColor: theme.swatchRing,
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: theme.swatchAccent }}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{theme.name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {theme.desc}
                        </div>
                      </div>
                    </div>
                    {selected && (
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1">
              {DIGITAL_THEMES.map((theme) => {
                const selected = prefs.digitalTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ digitalTheme: theme.id })}
                    className={`w-full px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/50 text-blue-950 dark:text-blue-100'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* Mini Digital Screen Swatch */}
                      <span
                        className="w-9 h-6 rounded-md shrink-0 flex items-center justify-center font-mono text-[9px] font-bold border border-black/10"
                        style={{
                          backgroundColor: theme.swatchBg,
                          color: theme.swatchText,
                        }}
                      >
                        12:00
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{theme.name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {theme.desc}
                        </div>
                      </div>
                    </div>
                    {selected && (
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Display Options: Seconds + 12h/24h */}
          <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
            <button
              type="button"
              onClick={() => onUpdatePrefs({ showSeconds: !prefs.showSeconds })}
              className={`flex-1 py-1.5 px-2 rounded-lg border font-medium transition-colors ${
                prefs.showSeconds
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              초침·초 표시 {prefs.showSeconds ? '켜짐' : '꺼짐'}
            </button>
            <button
              type="button"
              onClick={() => onUpdatePrefs({ use24Hour: !prefs.use24Hour })}
              className={`flex-1 py-1.5 px-2 rounded-lg border font-medium transition-colors ${
                prefs.use24Hour
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {prefs.use24Hour ? '24시간 표기' : '오전/오후 (12시간)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
