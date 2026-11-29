import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { officialLinks, municipality } from "../shared/municipality";
import { getCurrentWeather, getWeatherForecast } from "./weather";
import { youtubeService } from "./youtube";

test("public links use the Chamber's verified destinations, not city hall's transparency portal", () => {
  assert.equal(officialLinks.transparency, "http://45.175.170.61:8079/transparenciacamara/");
  assert.equal(officialLinks.facebook, "https://www.facebook.com/camaraurania");
  assert.equal(officialLinks.instagram, "https://www.instagram.com/camaramunicipaldeurania/");
  assert.equal(officialLinks.youtube, "https://www.youtube.com/channel/UCDfliNsjuWFO9CksKebye1Q");
  assert.equal(officialLinks.ibge, "https://www.ibge.gov.br/cidades-e-estados/sp/urania.html");
});

test("active home, layout and supporting widgets contain no inherited destinations or city name", () => {
  for (const path of [
    "client/src/public/HomePage.tsx",
    "client/src/public/PublicLayout.tsx",
    "client/src/components/WeatherWidget.tsx",
    "client/src/components/public/InstitutionalAccessCards.tsx",
    "client/src/components/public/CouncilorSection.tsx",
  ]) {
    const source = readFileSync(path, "utf8");
    assert.doesNotMatch(source, /espinosa|MunicipalEsp|cidadesmg|tce\.mg|EKR4kbljKco/i, path);
  }
});

test("municipal indicators identify both the IBGE source and each reference year", () => {
  const source = readFileSync("client/src/public/HomePage.tsx", "utf8");
  for (const text of ["8.833", "209,262 km²", "42,21 hab/km²", "R$ 41.505,75", "0,746",
    "Censo 2022", "Área — 2025", "Demográfica — 2022", "capita — 2023", "IDHM — 2010", "officialLinks.ibge"]) {
    assert.ok(source.includes(text), text);
  }
});

test("current weather uses Urânia's coordinates, km/h and an unambiguous timestamp", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input);
    assert.equal(url.searchParams.get("latitude"), String(municipality.latitude));
    assert.equal(url.searchParams.get("longitude"), String(municipality.longitude));
    assert.equal(url.searchParams.get("wind_speed_unit"), "kmh");
    assert.equal(url.searchParams.get("timezone"), "America/Sao_Paulo");
    return Response.json({ current: {
      temperature_2m: 30.4, relative_humidity_2m: 45, wind_speed_10m: 12,
      weather_code: 0, apparent_temperature: 32, surface_pressure: 960,
      visibility: 38000, uv_index: 6, time: "2026-10-22T14:30",
    } });
  });
  const weather = await getCurrentWeather();
  assert.equal(weather?.temperature, 30);
  assert.equal(weather?.windSpeed, 12);
  assert.equal(weather?.timestamp, "2026-10-22T14:30-03:00");
});

test("weather forecast also queries Urânia rather than the inherited municipality", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input);
    assert.equal(url.searchParams.get("latitude"), "-20.24611");
    assert.equal(url.searchParams.get("longitude"), "-50.64306");
    assert.equal(url.searchParams.get("forecast_days"), "3");
    return Response.json({ daily: {
      time: ["2026-10-22"], temperature_2m_max: [31], temperature_2m_min: [20],
      weather_code: [0], precipitation_probability_max: [5],
    } });
  });
  assert.equal((await getWeatherForecast(3))[0].maxTemp, 31);
});

test("a failed YouTube lookup never substitutes another municipality's example videos", async (t) => {
  t.mock.method(youtubeService as any, "isConfigured", () => false);
  assert.deepEqual(await youtubeService.getLatestVideos("camaraurania"), []);
  assert.equal(await youtubeService.getChannelInfo("camaraurania"), null);
});
