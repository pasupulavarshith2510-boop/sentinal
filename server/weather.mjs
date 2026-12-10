const FORECAST_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=17.385&longitude=78.4867&current=temperature_2m,precipitation,wind_speed_10m&timezone=Asia%2FKolkata";
export const weatherRefreshMs = (weather) =>
  weather.source === "Open-Meteo" ? 15 * 60_000 : 60_000;

function observation(current, now) {
  if (
    !current ||
    ![
      current.temperature_2m,
      current.precipitation,
      current.wind_speed_10m,
    ].every(Number.isFinite) ||
    current.precipitation < 0 ||
    current.wind_speed_10m < 0 ||
    typeof current.time !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(current.time)
  )
    return { source: "Unavailable" };

  // The API is explicitly queried in Hyderabad local time.
  const age = now - Date.parse(current.time + ":00+05:30");
  if (!Number.isFinite(age) || age < -60_000 || age > 2 * 60 * 60_000)
    return { source: "Unavailable" };
  return {
    source: "Open-Meteo",
    temp: current.temperature_2m,
    rain: current.precipitation,
    wind: current.wind_speed_10m,
    time: current.time,
  };
}

export function createWeatherTool(request = fetch, now = Date.now) {
  let last, pending;
  async function refresh() {
    let value;
    try {
      const response = await request(FORECAST_URL, {
        signal: AbortSignal.timeout(4000),
      });
      value = response.ok
        ? observation((await response.json()).current, now())
        : { source: "Unavailable" };
    } catch {
      value = { source: "Unavailable" };
    }
    last = { ...value, checked: now() };
    return last;
  }
  return function weather() {
    if (last && now() - last.checked < weatherRefreshMs(last))
      return Promise.resolve(last);
    pending ??= refresh().finally(() => {
      pending = undefined;
    });
    return pending;
  };
}
export const weatherTool = createWeatherTool();
