import { useCallback, useEffect, useRef, useState } from 'react';
import { CityHUD } from './components/CityHUD';
import { BASANTPUR_CITY, BASANTPUR_STATIONS } from './courier/basantpur';
import { BasantpurCityViewer } from './courier/cityViewer';
import {
  CameraDistancePreset,
  GraphicsQuality,
  TimeOfDayMode,
  ViewerSnapshot,
} from './courier/types';

function createInitialSnapshot(): ViewerSnapshot {
  return {
    cityId: BASANTPUR_CITY.id,
    cityName: BASANTPUR_CITY.name,
    fullTitle: BASANTPUR_CITY.fullTitle,
    cityScript: BASANTPUR_CITY.script,
    cityLang: BASANTPUR_CITY.lang,
    cityAccent: BASANTPUR_CITY.accent,
    cityLine: BASANTPUR_CITY.line,
    loading: true,
    loadLabel: 'Loading Basantpur...',
    loadProgress: 0.02,
    error: null,
    stations: BASANTPUR_STATIONS,
    activeStationId: BASANTPUR_STATIONS[2]?.id ?? null,
    zone: null,
    timeOfDay: 'golden',
    rain: false,
    graphicsQuality: 'high',
    distancePreset: 'standard',
    shoulderSide: 'right',
    autoStroll: false,
    muted: false,
    isMoving: false,
    guideX: -102,
    guideZ: BASANTPUR_CITY.defaultSpawnZ,
    followDist: BASANTPUR_CITY.defaultFollowDist,
    connectionStatus: 'connecting',
    networkError: null,
    selfId: '',
    playerName: 'Explorer',
    roomId: 'basantpur-central',
    roomName: 'Rajpath Market · Public #1',
    roomCapacity: 20,
    playerCount: 1,
    rooms: [],
    players: [],
    currentVehicleId: null,
    currentVehicleKind: null,
    currentVehicleLabel: null,
    isDriver: false,
    vehicleSpeedKmh: 0,
    nearbyVehicle: null,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<BasantpurCityViewer | null>(null);
  const [snap, setSnap] = useState<ViewerSnapshot>(() => createInitialSnapshot());
  const [started, setStarted] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(() =>
    typeof window !== 'undefined' ? !window.matchMedia('(pointer: coarse)').matches : true,
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const viewer = new BasantpurCityViewer(el, (next) => {
      setSnap(next);
    });
    viewerRef.current = viewer;
    viewer.init();

    return () => {
      viewer.dispose();
      viewerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleStart = useCallback(() => {
    setStarted(true);
    viewerRef.current?.startExploring();
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleVirtualJoystick = useCallback((x: number, y: number, sprint: boolean) => {
    viewerRef.current?.setVirtualJoystick(x, y, sprint);
  }, []);

  const handleDrivingPedals = useCallback((throttle: number, brake: number) => {
    viewerRef.current?.setDrivingPedals(throttle, brake);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.repeat) return;
      if (!started && !snap.loading && !snap.error && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
      } else if (started && e.code === 'KeyH') {
        setControlsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, snap.loading, snap.error, handleStart]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#231a26]">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      <CityHUD
        snap={snap}
        started={started}
        controlsOpen={controlsOpen}
        isFullscreen={isFullscreen}
        onStart={handleStart}
        onReload={() => viewerRef.current?.reloadCity()}
        onToggleControls={() => setControlsOpen((prev) => !prev)}
        onToggleFullscreen={handleToggleFullscreen}
        onJumpStation={(stationId: string) => viewerRef.current?.jumpToStation(stationId)}
        onSetDistancePreset={(preset: CameraDistancePreset) => viewerRef.current?.setDistancePreset(preset)}
        onToggleShoulder={() => viewerRef.current?.toggleShoulder()}
        onZoom={(delta: number) => viewerRef.current?.zoomBy(delta)}
        onResetCamera={() => viewerRef.current?.resetCamera()}
        onSetTimeOfDay={(mode: TimeOfDayMode) => viewerRef.current?.setTimeOfDay(mode)}
        onToggleRain={() => viewerRef.current?.toggleRain()}
        onToggleAutoStroll={() => viewerRef.current?.toggleAutoStroll()}
        onToggleMute={() => viewerRef.current?.toggleMute()}
        onSetGraphicsQuality={(q: GraphicsQuality) => viewerRef.current?.setGraphicsQuality(q)}
        onSwitchRoom={(roomId: string) => viewerRef.current?.switchRoom(roomId)}
        onSetPlayerName={(name: string) => viewerRef.current?.setPlayerName(name)}
        onReconnect={() => viewerRef.current?.reconnectMultiplayer()}
        onEnterOrExitVehicle={() => viewerRef.current?.enterOrExitNearestVehicle()}
        onHonk={() => viewerRef.current?.honkVehicle()}
        onVirtualJoystick={handleVirtualJoystick}
        onDrivingPedals={handleDrivingPedals}
      />
    </div>
  );
}
