import React, { useEffect, useRef, useState } from 'react';
import {
  CarFront,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Eye,
  Footprints,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Sunrise,
  SwitchCamera,
  Users,
  Volume2,
  VolumeX,
  Megaphone,
} from 'lucide-react';
import {
  CameraDistancePreset,
  GraphicsQuality,
  TimeOfDayMode,
  ViewerSnapshot,
} from '../courier/types';

interface CityHUDProps {
  snap: ViewerSnapshot;
  started: boolean;
  controlsOpen: boolean;
  isFullscreen: boolean;
  onStart: () => void;
  onReload: () => void;
  onToggleControls: () => void;
  onToggleFullscreen: () => void;
  onJumpStation: (stationId: string) => void;
  onSetDistancePreset: (preset: CameraDistancePreset) => void;
  onToggleShoulder: () => void;
  onZoom: (delta: number) => void;
  onResetCamera: () => void;
  onSetTimeOfDay: (mode: TimeOfDayMode) => void;
  onToggleRain: () => void;
  onToggleAutoStroll: () => void;
  onToggleMute: () => void;
  onSetGraphicsQuality: (q: GraphicsQuality) => void;
  onSwitchRoom: (roomId: string) => void;
  onSetPlayerName: (name: string) => void;
  onReconnect: () => void;
  onEnterOrExitVehicle: () => void;
  onHonk: () => void;
  onVirtualJoystick: (x: number, y: number, sprint: boolean) => void;
  onDrivingPedals: (throttle: number, brake: number) => void;
}

type DockTab = 'places' | 'rooms' | 'view';

export const CityHUD: React.FC<CityHUDProps> = ({
  snap,
  started,
  controlsOpen,
  isFullscreen,
  onStart,
  onReload,
  onToggleControls,
  onToggleFullscreen,
  onJumpStation,
  onSetDistancePreset,
  onToggleShoulder,
  onZoom,
  onResetCamera,
  onSetTimeOfDay,
  onToggleRain,
  onToggleAutoStroll,
  onToggleMute,
  onSetGraphicsQuality,
  onSwitchRoom,
  onSetPlayerName,
  onReconnect,
  onEnterOrExitVehicle,
  onHonk,
  onVirtualJoystick,
  onDrivingPedals,
}) => {
  const [tab, setTab] = useState<DockTab>('places');
  const [nameDraft, setNameDraft] = useState(snap.playerName);
  const [isTouchLayout, setIsTouchLayout] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);

  // Virtual analog joystick UI state
  const joyPadRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [joyNub, setJoyNub] = useState({ x: 0, y: 0 });
  const [gasActive, setGasActive] = useState(false);
  const [brakeActive, setBrakeActive] = useState(false);

  useEffect(() => {
    setNameDraft(snap.playerName);
  }, [snap.playerName]);

  useEffect(() => {
    const checkLayout = () => {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      const smallViewport = window.innerWidth <= 920 && 'ontouchstart' in window;
      const touch = coarse || smallViewport;
      setIsTouchLayout(touch);
      setIsPortraitMobile(touch && window.innerHeight > window.innerWidth);
    };
    checkLayout();
    window.addEventListener('resize', checkLayout);
    window.addEventListener('orientationchange', checkLayout);
    return () => {
      window.removeEventListener('resize', checkLayout);
      window.removeEventListener('orientationchange', checkLayout);
    };
  }, []);

  useEffect(() => {
    onDrivingPedals(gasActive ? 1 : 0, brakeActive ? 1 : 0);
  }, [gasActive, brakeActive, onDrivingPedals]);

  const handleJoyUpdate = (clientX: number, clientY: number) => {
    const el = joyPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.4;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    const nx = dx / maxR;
    const ny = -dy / maxR; // up = +1 forward
    setJoyNub({ x: dx, y: dy });
    onVirtualJoystick(nx, ny, dist > maxR * 0.85);
  };

  const resetJoy = () => {
    joyPointerId.current = null;
    setJoyNub({ x: 0, y: 0 });
    onVirtualJoystick(0, 0, false);
  };

  const commitName = () => {
    const clean = nameDraft.trim();
    if (clean && clean !== snap.playerName) {
      onSetPlayerName(clean);
    }
  };

  // Loading Overlay
  if (snap.loading) {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-[#231a26]/75">
        <div
          className="pointer-events-auto flex w-[min(390px,90vw)] flex-col items-center gap-3 rounded-lg border-2 border-[#241b24]/30 px-7 py-6 text-center shadow-2xl"
          style={{ backgroundColor: '#f4ecde', color: '#241b24' }}
        >
          <span
            className="cc-display text-3xl leading-tight tracking-wide"
            lang={snap.cityLang}
            style={{ color: snap.cityAccent }}
          >
            {snap.cityScript}
          </span>
          <div className="cc-heading text-lg font-bold tracking-tight">{snap.fullTitle}</div>
          <p className="text-xs font-medium text-[#241b24]/70">{snap.loadLabel || 'Loading Basantpur...'}</p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#241b24]/15">
            <div
              className="h-full transition-all duration-200"
              style={{
                width: `${Math.max(5, Math.min(100, Math.round(snap.loadProgress * 100)))}%`,
                backgroundColor: snap.cityAccent,
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // Error Banner
  if (snap.error) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#231a26]/85 p-4">
        <div
          className="flex max-w-sm flex-col items-center gap-3 rounded-lg border-2 border-[#c94e2c]/40 p-6 text-center shadow-2xl"
          style={{ backgroundColor: '#f4ecde', color: '#241b24' }}
        >
          <div className="cc-heading text-lg font-bold text-[#c94e2c]">Basantpur Load Issue</div>
          <p className="text-sm text-[#241b24]/80">{snap.error}</p>
          <button
            type="button"
            onClick={onReload}
            className="cursor-pointer rounded-md bg-[#241b24] px-4 py-2 text-sm font-semibold text-[#f4ecde] transition hover:opacity-90"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Title Screen & Public Room Lobby hovering over live Basantpur 3D open world
  if (!started) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between gap-3 overflow-y-auto p-4 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          {/* Bespoke Basantpur — India Civic Postal Stamp Lockup */}
          <svg
            width="318"
            height="90"
            viewBox="0 0 318 90"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="BASANTPUR — INDIA"
            className="max-w-[76vw] drop-shadow-[0_3px_12px_rgba(24,16,22,0.55)]"
          >
            <rect x="2" y="4" width="314" height="82" rx="6" fill="#f4ecde" fillOpacity="0.96" stroke="#241b24" strokeWidth="2.5" />
            <rect x="7" y="9" width="304" height="72" rx="3" stroke={snap.cityAccent} strokeWidth="1.2" strokeDasharray="5 3" />
            <circle cx="274" cy="45" r="22" stroke={snap.cityAccent} strokeWidth="1.6" strokeOpacity="0.72" />
            <circle cx="274" cy="45" r="16" stroke="#241b24" strokeWidth="0.9" strokeOpacity="0.45" />
            <path d="M262 45h24M274 33v24" stroke={snap.cityAccent} strokeWidth="1.2" strokeOpacity="0.65" />
            <text
              x="22"
              y="46"
              fill="#241b24"
              fontFamily="Rozha One, Georgia, serif"
              fontSize="29"
              letterSpacing="0.8"
            >
              BASANTPUR
            </text>
            <text
              x="23"
              y="66"
              fill={snap.cityAccent}
              fontFamily="Baloo 2, sans-serif"
              fontSize="11.5"
              fontWeight="700"
              letterSpacing="1.6"
            >
              BASANTPUR — INDIA · MULTIPLAYER OPEN WORLD
            </text>
          </svg>

          {/* Compact Public Room & Name Card */}
          <div
            className="pointer-events-auto w-[min(330px,92vw)] rounded-lg border-2 border-[#241b24]/30 p-3.5 shadow-xl"
            style={{ backgroundColor: 'rgba(244, 236, 222, 0.96)', color: '#241b24' }}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="cc-heading text-xs font-bold uppercase tracking-wider text-[#241b24]/75">
                Public City Rooms
              </span>
              <span className="text-[11px] font-semibold" style={{ color: snap.cityAccent }}>
                {snap.connectionStatus === 'connected' ? 'Live Server' : 'Connecting...'}
              </span>
            </div>

            <div className="mb-2.5 flex items-center gap-1.5">
              <input
                type="text"
                maxLength={18}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitName();
                }}
                placeholder="Your name..."
                aria-label="Player name"
                className="w-full rounded border border-[#241b24]/25 bg-[#fffcf5] px-2.5 py-1.5 text-xs font-semibold text-[#241b24] outline-none focus:border-[#c94e2c]"
              />
              <button
                type="button"
                onClick={commitName}
                className="cursor-pointer rounded bg-[#241b24] px-2.5 py-1.5 text-xs font-semibold text-[#f4ecde]"
              >
                Set
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              {snap.rooms.map((rm) => {
                const active = rm.id === snap.roomId;
                const full = rm.players >= rm.capacity && !active;
                return (
                  <button
                    key={rm.id}
                    type="button"
                    disabled={full}
                    onClick={() => onSwitchRoom(rm.id)}
                    className="flex cursor-pointer items-center justify-between rounded border px-2.5 py-1.5 text-left text-xs font-semibold transition disabled:opacity-50"
                    style={{
                      borderColor: active ? snap.cityAccent : 'rgba(36, 27, 36, 0.2)',
                      backgroundColor: active ? snap.cityAccent : 'rgba(255, 252, 245, 0.8)',
                      color: active ? '#fffaf2' : '#241b24',
                    }}
                  >
                    <span className="truncate pr-2">{rm.name}</span>
                    <span className="shrink-0 tabular-nums">
                      {rm.players}/{rm.capacity}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2.5 pb-1">
          <button
            type="button"
            onClick={() => {
              commitName();
              onStart();
            }}
            className="pointer-events-auto cursor-pointer rounded-md border-2 border-[#241b24] px-8 py-3 cc-heading text-lg font-bold tracking-wide text-[#fffaf2] shadow-[0_6px_0_#241b24] transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
            style={{ backgroundColor: snap.cityAccent }}
          >
            Enter BASANTPUR
          </button>
          <p
            className="rounded px-3 py-1 text-center text-[11px] font-medium tracking-wide text-[#f4ecde]"
            style={{ backgroundColor: 'rgba(35, 26, 38, 0.82)' }}
          >
            {isTouchLayout
              ? 'Landscape recommended · Left Stick Move/Steer · Touch Drag 360° Look · Pedals & Enter/Exit Vehicle'
              : 'WASD Move/Drive · Shift Sprint · Drag 360° Look · F Enter/Exit Vehicle · G Horn · Space Brake · H Hide HUD'}
          </p>
        </div>
      </div>
    );
  }

  const nearbyPrompt = snap.nearbyVehicle;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Bar: BASANTPUR — INDIA Stamp + Room Player Count + Quick Utility Buttons */}
      <div className="flex items-start justify-between gap-2">
        <div
          className="pointer-events-auto flex items-center gap-2.5 rounded-md border border-[#241b24]/25 px-3 py-1.5 shadow-md"
          style={{ backgroundColor: 'rgba(244, 236, 222, 0.94)', color: '#241b24' }}
        >
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#241b24]/20 text-sm font-bold text-[#fffaf2]"
            style={{ backgroundColor: snap.cityAccent }}
            lang={snap.cityLang}
          >
            ब
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="cc-heading text-xs sm:text-sm font-bold tracking-tight">BASANTPUR — INDIA</span>
              <span className="rounded bg-[#241b24]/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                {snap.playerCount}/{snap.roomCapacity} Online
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-medium opacity-80">
              <span>{snap.zone?.latin || 'RAJPATH MARKET'}</span>
              {snap.connectionStatus !== 'connected' && (
                <button
                  type="button"
                  onClick={onReconnect}
                  className="cursor-pointer underline font-semibold text-[#c94e2c]"
                >
                  {snap.connectionStatus === 'reconnecting' ? 'Reconnecting...' : 'Reconnect'}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {isPortraitMobile && (
            <div
              className="pointer-events-auto rounded border border-[#241b24]/25 px-2.5 py-1 text-[10px] font-bold"
              style={{ backgroundColor: 'rgba(244, 236, 222, 0.94)', color: '#c94e2c' }}
            >
              Rotate for Landscape Driving
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setTab('rooms');
              if (!controlsOpen) onToggleControls();
            }}
            aria-label="Rooms and players"
            className="pointer-events-auto flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#241b24]/25 px-2.5 text-xs font-bold shadow-md transition hover:opacity-90"
            style={{ backgroundColor: 'rgba(244, 236, 222, 0.94)', color: '#241b24' }}
          >
            <Users className="h-4 w-4" style={{ color: snap.cityAccent }} />
            <span className="hidden sm:inline">Rooms</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[#241b24]/25 shadow-md transition hover:opacity-90"
            style={{ backgroundColor: 'rgba(244, 236, 222, 0.94)', color: '#241b24' }}
          >
            {snap.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="pointer-events-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[#241b24]/25 shadow-md transition hover:opacity-90"
            style={{ backgroundColor: 'rgba(244, 236, 222, 0.94)', color: '#241b24' }}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Network notice if full or replaced */}
      {snap.networkError && (
        <div className="pointer-events-none flex justify-center">
          <div
            className="pointer-events-auto flex items-center gap-2 rounded-md border border-[#c94e2c]/40 px-3 py-1.5 text-xs font-semibold shadow-lg"
            style={{ backgroundColor: 'rgba(244, 236, 222, 0.96)', color: '#c94e2c' }}
          >
            <span>{snap.networkError}</span>
            <button
              type="button"
              onClick={onReconnect}
              className="cursor-pointer rounded bg-[#241b24] px-2 py-0.5 text-[11px] text-[#f4ecde]"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Middle-Bottom Contextual Vehicle Status / Prompt */}
      <div className="pointer-events-none flex flex-col items-center gap-2">
        {snap.currentVehicleId && (
          <div
            className="pointer-events-auto flex items-center gap-3 rounded-md border border-[#241b24]/30 px-3.5 py-1.5 shadow-lg"
            style={{ backgroundColor: 'rgba(36, 27, 36, 0.92)', color: '#f4ecde' }}
          >
            <CarFront className="h-4 w-4" style={{ color: '#f4c430' }} />
            <div className="flex items-baseline gap-2">
              <span className="cc-heading text-sm font-bold tabular-nums">{snap.vehicleSpeedKmh} km/h</span>
              <span className="text-xs opacity-80">
                {snap.currentVehicleLabel} · {snap.isDriver ? 'Driver' : 'Passenger'}
              </span>
            </div>
            {!isTouchLayout && (
              <>
                <button
                  type="button"
                  onClick={onHonk}
                  className="flex cursor-pointer items-center gap-1 rounded bg-[#f4ecde]/15 px-2 py-0.5 text-xs font-semibold hover:bg-[#f4ecde]/25"
                >
                  <Megaphone className="h-3.5 w-3.5" />
                  Horn (G)
                </button>
                <button
                  type="button"
                  onClick={onEnterOrExitVehicle}
                  className="flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold text-[#fffaf2]"
                  style={{ backgroundColor: snap.cityAccent }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Exit (F)
                </button>
              </>
            )}
          </div>
        )}

        {!snap.currentVehicleId && nearbyPrompt && !isTouchLayout && (
          <button
            type="button"
            onClick={onEnterOrExitVehicle}
            disabled={nearbyPrompt.isFull}
            className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-md border-2 border-[#241b24] px-4 py-1.5 text-xs font-bold text-[#fffaf2] shadow-lg transition hover:-translate-y-0.5 disabled:opacity-60"
            style={{ backgroundColor: snap.cityAccent }}
          >
            <CarFront className="h-4 w-4" />
            {nearbyPrompt.isFull
              ? `${nearbyPrompt.label} Full`
              : nearbyPrompt.hasDriver
              ? `Ride Passenger in ${nearbyPrompt.label} (F)`
              : `Drive ${nearbyPrompt.label} (F)`}
          </button>
        )}

        {/* MOBILE LANDSCAPE TOUCH OVERLAY CONTROLS */}
        {isTouchLayout && (
          <div className="flex w-full items-end justify-between gap-2 pb-1">
            {/* Left-Thumb Virtual Analog Joystick (walks or steers vehicle) */}
            <div
              ref={joyPadRef}
              onPointerDown={(e) => {
                e.stopPropagation();
                joyPointerId.current = e.pointerId;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                handleJoyUpdate(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (joyPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                handleJoyUpdate(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (joyPointerId.current !== e.pointerId) return;
                e.stopPropagation();
                e.currentTarget.releasePointerCapture?.(e.pointerId);
                resetJoy();
              }}
              onPointerCancel={resetJoy}
              className="pointer-events-auto relative flex h-24 w-24 touch-none items-center justify-center rounded-full border-2 border-[#f4ecde]/65 bg-[#241b24]/45 shadow-lg"
            >
              <div className="pointer-events-none h-10 w-10 rounded-full border border-[#f4ecde]/30" />
              <div
                className="pointer-events-none absolute h-10 w-10 rounded-full border-2 border-[#241b24] shadow-md"
                style={{
                  backgroundColor: '#f4ecde',
                  transform: `translate(${joyNub.x}px, ${joyNub.y}px)`,
                }}
              />
            </div>

            {/* Right-Thumb Pedals & Vehicle Action Buttons */}
            <div className="pointer-events-auto flex items-end gap-2">
              {snap.currentVehicleId ? (
                <>
                  <button
                    type="button"
                    onClick={onHonk}
                    className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#241b24] bg-[#f4ecde] text-[#241b24] shadow-lg active:scale-95"
                    aria-label="Horn"
                  >
                    <Megaphone className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={onEnterOrExitVehicle}
                    className="flex h-12 items-center gap-1 rounded-full border-2 border-[#241b24] px-3 text-xs font-bold text-[#fffaf2] shadow-lg active:scale-95"
                    style={{ backgroundColor: snap.cityAccent }}
                  >
                    <LogOut className="h-4 w-4" />
                    Exit
                  </button>
                  {snap.isDriver && (
                    <>
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setBrakeActive(true);
                        }}
                        onPointerUp={() => setBrakeActive(false)}
                        onPointerCancel={() => setBrakeActive(false)}
                        onPointerLeave={() => setBrakeActive(false)}
                        className="flex h-16 w-14 touch-none items-center justify-center rounded-xl border-2 border-[#241b24] text-xs font-bold shadow-lg"
                        style={{
                          backgroundColor: brakeActive ? '#b53428' : '#f4ecde',
                          color: brakeActive ? '#fffaf2' : '#241b24',
                        }}
                      >
                        BRAKE
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setGasActive(true);
                        }}
                        onPointerUp={() => setGasActive(false)}
                        onPointerCancel={() => setGasActive(false)}
                        onPointerLeave={() => setGasActive(false)}
                        className="flex h-20 w-16 touch-none items-center justify-center rounded-xl border-2 border-[#241b24] text-xs font-bold shadow-lg"
                        style={{
                          backgroundColor: gasActive ? '#2d7a47' : snap.cityAccent,
                          color: '#fffaf2',
                        }}
                      >
                        GAS
                      </button>
                    </>
                  )}
                </>
              ) : (
                nearbyPrompt && (
                  <button
                    type="button"
                    onClick={onEnterOrExitVehicle}
                    disabled={nearbyPrompt.isFull}
                    className="flex h-14 items-center gap-1.5 rounded-full border-2 border-[#241b24] px-4 text-xs font-bold text-[#fffaf2] shadow-lg active:scale-95 disabled:opacity-60"
                    style={{ backgroundColor: snap.cityAccent }}
                  >
                    <CarFront className="h-4 w-4" />
                    {nearbyPrompt.isFull
                      ? 'Full'
                      : nearbyPrompt.hasDriver
                      ? `Ride ${nearbyPrompt.label}`
                      : `Drive ${nearbyPrompt.label}`}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {/* Unified Collapsible Bottom Dock */}
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={onToggleControls}
            className="pointer-events-auto mb-1 flex cursor-pointer items-center gap-1.5 rounded-t-md border border-b-0 border-[#241b24]/25 px-3 py-1 text-[11px] font-semibold tracking-wide transition hover:opacity-95"
            style={{ backgroundColor: 'rgba(244, 236, 222, 0.94)', color: '#241b24' }}
          >
            {controlsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            {controlsOpen ? 'Hide Dock' : 'City & Rooms'}
          </button>

          {controlsOpen && (
            <div
              className="pointer-events-auto w-[min(880px,96vw)] rounded-lg border border-[#241b24]/25 px-3 py-2 shadow-xl"
              style={{ backgroundColor: 'rgba(244, 236, 222, 0.95)', color: '#241b24' }}
            >
              {/* Tab Header */}
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#241b24]/12 pb-1.5">
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['places', 'Basantpur Landmarks', MapPin],
                      ['rooms', `Public Rooms (${snap.playerCount}/${snap.roomCapacity})`, Users],
                      ['view', 'Camera & Graphics', Compass],
                    ] as const
                  ).map(([id, label, Icon]) => {
                    const active = tab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTab(id)}
                        className="flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition"
                        style={{
                          backgroundColor: active ? snap.cityAccent : 'transparent',
                          color: active ? '#fffaf2' : '#241b24',
                        }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1">
                  {!snap.currentVehicleId && (
                    <button
                      type="button"
                      onClick={onToggleAutoStroll}
                      title="Auto-stroll (L)"
                      className="flex cursor-pointer items-center gap-1 rounded border border-[#241b24]/20 px-2 py-1 text-[11px] font-semibold transition"
                      style={{
                        backgroundColor: snap.autoStroll ? '#241b24' : 'transparent',
                        color: snap.autoStroll ? '#f4ecde' : '#241b24',
                      }}
                    >
                      <Footprints className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{snap.autoStroll ? 'Strolling' : 'Stroll'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onZoom(-0.8)}
                    title="Zoom closer"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[#241b24]/20 hover:bg-[#241b24]/8"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onZoom(0.8)}
                    title="Zoom wider"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[#241b24]/20 hover:bg-[#241b24]/8"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onResetCamera}
                    title="Reset camera (R)"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[#241b24]/20 hover:bg-[#241b24]/8"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Tab 1: Basantpur Landmarks */}
              {tab === 'places' && (
                <div className="cc-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {snap.stations.map((st) => {
                    const active = snap.activeStationId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onJumpStation(st.id)}
                        className="shrink-0 cursor-pointer rounded border px-2.5 py-1 text-xs font-semibold transition"
                        style={{
                          borderColor: active ? snap.cityAccent : 'rgba(36, 27, 36, 0.2)',
                          backgroundColor: active ? snap.cityAccent : 'rgba(255, 252, 245, 0.78)',
                          color: active ? '#fffaf2' : '#241b24',
                        }}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Tab 2: Public Multiplayer Rooms & Active Roster */}
              {tab === 'rooms' && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={18}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={commitName}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitName();
                      }}
                      aria-label="Nickname"
                      className="w-36 rounded border border-[#241b24]/25 bg-[#fffcf5] px-2 py-1 text-xs font-semibold outline-none focus:border-[#c94e2c]"
                    />
                    <button
                      type="button"
                      onClick={commitName}
                      className="cursor-pointer rounded bg-[#241b24] px-2 py-1 text-[11px] font-semibold text-[#f4ecde]"
                    >
                      Save Name
                    </button>
                    <div className="cc-scroll flex flex-1 items-center gap-1.5 overflow-x-auto">
                      {snap.rooms.map((rm) => {
                        const active = rm.id === snap.roomId;
                        const full = rm.players >= rm.capacity && !active;
                        return (
                          <button
                            key={rm.id}
                            type="button"
                            disabled={full}
                            onClick={() => onSwitchRoom(rm.id)}
                            className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50"
                            style={{
                              borderColor: active ? snap.cityAccent : 'rgba(36, 27, 36, 0.2)',
                              backgroundColor: active ? snap.cityAccent : 'rgba(255, 252, 245, 0.78)',
                              color: active ? '#fffaf2' : '#241b24',
                            }}
                          >
                            <span>{rm.name}</span>
                            <span className="tabular-nums opacity-85">
                              {rm.players}/{rm.capacity}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="cc-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
                    <span className="shrink-0 font-semibold opacity-65">In Room:</span>
                    {snap.players.map((p) => (
                      <span
                        key={p.id}
                        className="flex shrink-0 items-center gap-1 rounded border border-[#241b24]/15 bg-[#fffcf5]/80 px-2 py-0.5 font-semibold"
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.accent }} />
                        {p.name}
                        {p.id === snap.selfId ? ' (You)' : ''}
                        {p.vehicleId ? ' · Driving' : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 3: Camera, Atmosphere & Graphics Quality */}
              {tab === 'view' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide opacity-60">Cam</span>
                    {(
                      [
                        ['close', 'Close'],
                        ['standard', 'Standard'],
                        ['wide', 'Wide'],
                      ] as const
                    ).map(([preset, label]) => {
                      const active = snap.distancePreset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => onSetDistancePreset(preset)}
                          className="flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-xs font-semibold transition"
                          style={{
                            borderColor: active ? snap.cityAccent : 'rgba(36, 27, 36, 0.2)',
                            backgroundColor: active ? snap.cityAccent : 'rgba(255, 252, 245, 0.78)',
                            color: active ? '#fffaf2' : '#241b24',
                          }}
                        >
                          <Eye className="h-3 w-3" />
                          {label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={onToggleShoulder}
                      className="flex cursor-pointer items-center gap-1 rounded border border-[#241b24]/25 bg-[#fffcf5]/80 px-2 py-1 text-xs font-semibold"
                    >
                      <SwitchCamera className="h-3 w-3" />
                      {snap.shoulderSide === 'right' ? 'R Shoulder' : 'L Shoulder'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide opacity-60">Quality</span>
                    {(['low', 'medium', 'high'] as const).map((q) => {
                      const active = snap.graphicsQuality === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => onSetGraphicsQuality(q)}
                          className="cursor-pointer rounded border px-2 py-1 text-xs font-semibold capitalize transition"
                          style={{
                            borderColor: active ? '#241b24' : 'rgba(36, 27, 36, 0.2)',
                            backgroundColor: active ? '#241b24' : 'rgba(255, 252, 245, 0.78)',
                            color: active ? '#f4ecde' : '#241b24',
                          }}
                        >
                          {q}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['golden', 'Day', Sun],
                        ['blue', 'Dusk', Sunrise],
                        ['night', 'Night', Moon],
                      ] as const
                    ).map(([tod, label, Icon]) => {
                      const active = snap.timeOfDay === tod;
                      return (
                        <button
                          key={tod}
                          type="button"
                          onClick={() => onSetTimeOfDay(tod)}
                          className="flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-xs font-semibold transition"
                          style={{
                            borderColor: active ? '#241b24' : 'rgba(36, 27, 36, 0.2)',
                            backgroundColor: active ? '#241b24' : 'rgba(255, 252, 245, 0.78)',
                            color: active ? '#f4ecde' : '#241b24',
                          }}
                        >
                          <Icon className="h-3 w-3" />
                          {label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={onToggleRain}
                      className="flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-xs font-semibold transition"
                      style={{
                        borderColor: snap.rain ? '#2d6a88' : 'rgba(36, 27, 36, 0.2)',
                        backgroundColor: snap.rain ? '#2d6a88' : 'rgba(255, 252, 245, 0.78)',
                        color: snap.rain ? '#fffaf2' : '#241b24',
                      }}
                    >
                      <CloudRain className="h-3 w-3" />
                      Rain
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
