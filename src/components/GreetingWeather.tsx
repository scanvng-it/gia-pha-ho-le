import React, { useEffect, useState } from 'react';

type Weather = { temperature: number; code: number; place: string };
type SavedLocation = { latitude: number; longitude: number };
const DANANG = { latitude: 16.0544, longitude: 108.2022, place: 'Đà Nẵng' };
const LOCATION_CHOICE_KEY = 'app-nhac-gio-weather-location-choice-v1';
const SAVED_LOCATION_KEY = 'app-nhac-gio-weather-location-v1';
const SAVED_PLACE_KEY = 'app-nhac-gio-weather-place-v1';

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
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>>([]);
  const [citySearching, setCitySearching] = useState(false);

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
        try { window.localStorage.setItem(SAVED_PLACE_KEY, resolvedPlace); } catch { /* Weather still works without storage. */ }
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
    if (choice === 'manual' || choice === 'allowed') {
      setLocationChoice('saved');
      const hasSaved = !!saved && Number.isFinite(saved.latitude) && Number.isFinite(saved.longitude);
      const savedPlace = (() => {
        try { return window.localStorage.getItem(SAVED_PLACE_KEY) || 'Địa điểm đã chọn'; }
        catch { return 'Địa điểm đã chọn'; }
      })();
      if (navigator.geolocation) {
        setLoadingLocation(true);
        navigator.geolocation.getCurrentPosition(position => {
          const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
          try {
            window.localStorage.setItem(LOCATION_CHOICE_KEY, 'allowed');
            window.localStorage.setItem(SAVED_LOCATION_KEY, JSON.stringify(coords));
          } catch { /* Weather can still load for this visit. */ }
          setLoadingLocation(false);
          void loadWeather(coords.latitude, coords.longitude, AUTO_LOCATION);
        }, () => {
          setLoadingLocation(false);
          if (hasSaved) {
            void loadWeather(saved!.latitude, saved!.longitude, choice === 'manual' ? savedPlace : AUTO_LOCATION);
          } else {
            void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
          }
        }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 });
      } else if (hasSaved) {
        void loadWeather(saved!.latitude, saved!.longitude, choice === 'manual' ? savedPlace : AUTO_LOCATION);
      } else {
        void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
      }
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
          }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 0 });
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
    }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 0 });
  };

  const skipLocation = () => {
    try { window.localStorage.setItem(LOCATION_CHOICE_KEY, 'skipped'); } catch { /* ignore */ }
    setLocationChoice('skipped');
    void loadWeather(DANANG.latitude, DANANG.longitude, DANANG.place);
  };

  const searchCity = async () => {
    const query = cityQuery.trim();
    if (!query || citySearching) return;
    setCitySearching(true);
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=vi&format=json`);
      if (!response.ok) throw new Error('Không tìm được địa điểm');
      const data = await response.json();
      setCityResults(Array.isArray(data.results) ? data.results : []);
    } catch {
      setCityResults([]);
    } finally {
      setCitySearching(false);
    }
  };

  const selectCity = (city: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }) => {
    const place = [city.name, city.admin1, city.country].filter(Boolean).join(', ');
    const coords = { latitude: city.latitude, longitude: city.longitude };
    try {
      window.localStorage.setItem(LOCATION_CHOICE_KEY, 'manual');
      window.localStorage.setItem(SAVED_LOCATION_KEY, JSON.stringify(coords));
      window.localStorage.setItem(SAVED_PLACE_KEY, place);
    } catch { /* Weather still works for this visit. */ }
    setLocationChoice('saved');
    setShowLocationPicker(false);
    setCityResults([]);
    void loadWeather(coords.latitude, coords.longitude, place);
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
      <>
      <button type="button" onClick={() => setShowLocationPicker((value) => !value)} className="mt-0.5 flex max-w-full items-center gap-1 text-left text-amber-200/90 underline-offset-2 hover:underline" aria-label="Chọn hoặc định vị lại địa điểm thời tiết">
        <span>{wx?.icon ?? '🌤️'}</span>
        <span className="truncate">{weather ? `${wx?.text} • ${weather.temperature}°C • ${weather.place}` : 'Đang cập nhật thời tiết…'}</span>
      </button>
      {showLocationPicker && (
        <div className="mt-2 rounded-lg border border-amber-200/40 bg-black/20 p-2">
          <button type="button" onClick={chooseLocation} disabled={loadingLocation} className="w-full rounded-md bg-amber-300 px-2.5 py-1.5 text-left font-bold text-amber-950 disabled:opacity-60">
            {loadingLocation ? 'Đang định vị…' : 'Định vị lại bằng GPS'}
          </button>
          <div className="mt-2 flex gap-1.5">
            <input value={cityQuery} onChange={(event) => setCityQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void searchCity(); }} placeholder="Tìm tỉnh/thành phố…" className="min-w-0 flex-1 rounded-md border border-amber-200/50 bg-white px-2 py-1.5 text-xs text-stone-900" />
            <button type="button" onClick={() => void searchCity()} disabled={citySearching || !cityQuery.trim()} className="rounded-md border border-amber-200/60 px-2 py-1 text-xs font-bold text-amber-50 disabled:opacity-50">{citySearching ? 'Đang tìm…' : 'Tìm'}</button>
          </div>
          {cityResults.map((city, index) => (
            <button key={`${city.name}-${city.latitude}-${index}`} type="button" onClick={() => selectCity(city)} className="mt-1 block w-full rounded-md px-2 py-1.5 text-left text-xs text-amber-50 hover:bg-white/10">
              { [city.name, city.admin1, city.country].filter(Boolean).join(', ') }
            </button>
          ))}
          <button type="button" onClick={() => setShowLocationPicker(false)} className="mt-1 w-full rounded-md border border-amber-200/40 px-2 py-1 text-xs text-amber-100">Đóng</button>
        </div>
      )}
      </>
    )}
  </div>;
}
