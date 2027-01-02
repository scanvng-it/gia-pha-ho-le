import React, { useEffect, useState } from 'react';

type Weather = { temperature: number; code: number; place: string };
type SavedLocation = { latitude: number; longitude: number };
const DANANG = { latitude: 16.0544, longitude: 108.2022, place: 'Đà Nẵng' };
const LOCATION_CHOICE_KEY = 'app-nhac-gio-weather-location-choice-v1';
const SAVED_LOCATION_KEY = 'app-nhac-gio-weather-location-v1';

const AUTO_LOCATION = '__AUTO_LOCATION__';

async function resolvePlaceName(latitude: number, longitude: number): Promise<string> {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=vi`;
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Không tra được tên địa điểm');
    const data = await response.json();
    const name = [data.locality, data.city, data.principalSubdivision]
      .find((value) => typeof value === 'string' && value.trim());
    return name ? String(name).trim() : 'Không xác định được địa điểm';
  } catch {
    return 'Không xác định được địa điểm';
  }
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 11) return 'Chào buổi sáng!';
  if (hour < 14) return 'Chào buổi trưa!';
  if (hour < 18) return 'Chào buổi chiều!';
  return 'Chào buổi tối!';
}
function condition(code: number): { icon: string; text: string } {
  const hour = new Date().getHours();
  const isNight = hour >= 18 || hour < 6;
  if (code === 0) return { icon: isNight ? '🌙' : '☀️', text: 'Trời quang' };
  if ([1, 2].includes(code)) return { icon: isNight ? '☁️🌙' : '🌤️', text: 'Ít mây' };
  if (code === 3) return { icon: isNight ? '☁️🌙' : '☁️', text: 'Nhiều mây' };
  if ([45, 48].includes(code)) return { icon: '🌫️', text: 'Có sương mù' };
  if ([51, 53, 55, 56, 57].includes(code)) return { icon: '🌦️', text: 'Mưa phùn' };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { icon: '🌧️', text: 'Có mưa' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { icon: '🌨️', text: 'Có tuyết' };
  if ([95, 96, 99].includes(code)) return { icon: '⛈️', text: 'Dông' };
  return { icon: '🌡️', text: 'Thời tiết hiện tại' };
}

export function GreetingWeather({ editorName }: { editorName: string }) {
  const [hello, setHello] = useState(greeting);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [locationChoice, setLocationChoice] = useState<'pending' | 'saved' | 'skipped'>('pending');
  const [loadingLocation, setLoadingLocation] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setHello(greeting()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadWeather = async (latitude: number, longitude: number, place: string) => {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&timezone=auto`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('weather unavailable');
      const data = await response.json();
      if (data.current) {
        const resolvedPlace = place === AUTO_LOCATION
          ? await resolvePlaceName(latitude, longitude)
          : place;
        setWeather({ temperature: Math.round(data.current.temperature_2m), code: data.current.weather_code, place: resolvedPlace });
      }
    } catch {
      if (place !== DANANG.place) await loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
    }
  };

  useEffect(() => {
    let choice: string | null = null;
    let saved: SavedLocation | null = null;
    try {
      choice = window.localStorage.getItem(LOCATION_CHOICE_KEY);
      const raw = window.localStorage.getItem(SAVED_LOCATION_KEY);
      if (raw) saved = JSON.parse(raw) as SavedLocation;
    } catch {
      // Continue with the safe Da Nang fallback if local storage is unavailable.
    }

    if (choice === 'skipped') {
      setLocationChoice('skipped');
      void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
      return;
    }
    if (choice === 'allowed' && saved && Number.isFinite(saved.latitude) && Number.isFinite(saved.longitude)) {
      setLocationChoice('saved');
      void loadWeather(saved.latitude, saved.longitude, AUTO_LOCATION);
      return;
    }
    if (choice === 'allowed') {
      setLocationChoice('saved');
      void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
      return;
    }

    // Detect a permission already granted/denied by the browser so we don't ask again.
    let active = true;
    if (navigator.permissions?.query) {
      void navigator.permissions.query({ name: 'geolocation' }).then(permission => {
        if (!active) return;
        if (permission.state === 'granted') {
          setLoadingLocation(true);
          navigator.geolocation.getCurrentPosition(position => {
            if (!active) return;
            const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
            try {
              window.localStorage.setItem(LOCATION_CHOICE_KEY, 'allowed');
              window.localStorage.setItem(SAVED_LOCATION_KEY, JSON.stringify(coords));
            } catch { /* Weather can still load for this visit. */ }
            setLocationChoice('saved');
            setLoadingLocation(false);
            void loadWeather(coords.latitude, coords.longitude, AUTO_LOCATION);
          }, () => {
            if (!active) return;
            setLocationChoice('skipped');
            try { window.localStorage.setItem(LOCATION_CHOICE_KEY, 'skipped'); } catch { /* ignore */ }
            setLoadingLocation(false);
            void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
          }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 30 * 60 * 1000 });
        } else if (permission.state === 'denied') {
          setLocationChoice('skipped');
          try { window.localStorage.setItem(LOCATION_CHOICE_KEY, 'skipped'); } catch { /* ignore */ }
          void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
        }
      }).catch(() => { /* Show the one-time in-app choice if Permissions API is unavailable. */ });
    }
    return () => { active = false; };
  }, []);

  const chooseLocation = () => {
    setLoadingLocation(true);
    if (!navigator.geolocation) {
      try { window.localStorage.setItem(LOCATION_CHOICE_KEY, 'skipped'); } catch { /* ignore */ }
      setLocationChoice('skipped');
      setLoadingLocation(false);
      void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
      return;
    }
    navigator.geolocation.getCurrentPosition(position => {
      const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      try {
        window.localStorage.setItem(LOCATION_CHOICE_KEY, 'allowed');
        window.localStorage.setItem(SAVED_LOCATION_KEY, JSON.stringify(coords));
      } catch { /* Weather can still load for this visit. */ }
      setLocationChoice('saved');
      setLoadingLocation(false);
      void loadWeather(coords.latitude, coords.longitude, AUTO_LOCATION);
    }, () => {
      try { window.localStorage.setItem(LOCATION_CHOICE_KEY, 'skipped'); } catch { /* ignore */ }
      setLocationChoice('skipped');
      setLoadingLocation(false);
      void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
    }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 30 * 60 * 1000 });
  };

  const skipLocation = () => {
    try { window.localStorage.setItem(LOCATION_CHOICE_KEY, 'skipped'); } catch { /* ignore */ }
    setLocationChoice('skipped');
    void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
  };

  const wx = weather ? condition(weather.code) : null;
  return <div className="w-full min-w-0 sm:max-w-[210px] text-[10px] sm:text-[11px] leading-tight text-amber-100">
    <div className="font-extrabold truncate">{hello} {editorName.trim() || 'Gia đình'}</div>
    {locationChoice === 'pending' ? (
      <div className="mt-1 rounded-lg border border-amber-200/40 bg-black/15 p-2">
        <div className="font-semibold text-amber-100">Thời tiết theo vị trí của bạn</div>
        <div className="mt-0.5 text-amber-200/90">Chọn để xem thời tiết trên ứng dụng chính xác nhất.</div>
        <div className="mt-1.5 flex items-center gap-2">
          <button type="button" onClick={chooseLocation} disabled={loadingLocation} className="rounded-md bg-amber-300 px-2.5 py-1 font-bold text-amber-950 disabled:opacity-60">
            {loadingLocation ? 'Đang lấy vị trí…' : 'Chọn vị trí'}
          </button>
          <button type="button" onClick={skipLocation} disabled={loadingLocation} className="rounded-md border border-amber-200/50 px-2.5 py-1 text-amber-100 disabled:opacity-60">Bỏ qua</button>
        </div>
      </div>
    ) : (
      <div className="mt-0.5 flex items-center gap-1 text-amber-200/90">
        <span>{wx?.icon ?? '🌤️'}</span>
        <span className="truncate">{weather ? `${wx?.text} • ${weather.temperature}°C • ${weather.place}` : 'Đang cập nhật thời tiết…'}</span>
      </div>
    )}
  </div>;
}
