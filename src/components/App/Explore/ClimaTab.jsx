import { useEffect, useMemo, useState } from "react"
import { useFarm } from "./hooks/useFarm"

const API_KEY = "d77668673cf15b7d0488f921007cbd6b"

const getWindDirection = (deg = 0) => {
  const dirs = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"]
  return dirs[Math.round(deg / 45) % 8]
}

const formatDecimal = (value, digits = 1) => {
  const number = Number(value)
  if (!Number.isFinite(number)) return "0"
  return number.toFixed(digits).replace(".", ",")
}

const getAgroStatus = (weather) => {
  if (!weather) return null

  if (weather.rain > 5 || weather.windSpeed > 8) {
    return {
      tone: "danger",
      icon: weather.rain > 5 ? "rainy_heavy" : "air",
      title: "Atenção no campo",
      text: "Evite pulverização e operações sensíveis agora."
    }
  }

  if (weather.humidity > 82 || weather.temperature > 32 || weather.temperature < 15) {
    return {
      tone: "warning",
      icon: weather.humidity > 82 ? "humidity_high" : "device_thermostat",
      title: "Condição exige cuidado",
      text: "Monitore a lavoura antes de decidir qualquer manejo."
    }
  }

  if (weather.windSpeed <= 5 && weather.rain === 0 && weather.temperature >= 18 && weather.temperature <= 30) {
    return {
      tone: "success",
      icon: "check_circle",
      title: "Boa janela de manejo",
      text: "Condição favorável para atividades gerais no campo."
    }
  }

  return {
    tone: "info",
    icon: "info",
    title: "Clima estável",
    text: "Condição sem alerta crítico neste momento."
  }
}

const getDiseaseRisk = (weather) => {
  if (!weather) return null
  const isHumid = weather.humidity >= 78 || weather.rain > 0
  const isMildTemp = weather.temperature >= 18 && weather.temperature <= 28

  if (isHumid && isMildTemp) {
    return { label: "Alto", tone: "danger", icon: "microbiology" }
  }

  if (weather.humidity >= 65 || weather.clouds >= 70) {
    return { label: "Moderado", tone: "warning", icon: "coronavirus" }
  }

  return { label: "Baixo", tone: "success", icon: "health_and_safety" }
}

const getRecommendations = (weather) => {
  if (!weather) return []

  const recs = []

  if (weather.windSpeed > 8) {
    recs.push({
      type: "danger",
      icon: "air",
      title: "Vento forte",
      msg: "Evite pulverização e confira estruturas expostas."
    })
  }

  if (weather.rain > 5) {
    recs.push({
      type: "info",
      icon: "rainy_heavy",
      title: "Chuva relevante",
      msg: "Suspenda irrigação e observe pontos de drenagem."
    })
  }

  if (weather.humidity > 82) {
    recs.push({
      type: "warning",
      icon: "humidity_high",
      title: "Alta umidade",
      msg: "Ambiente favorável a fungos. Reforce o monitoramento."
    })
  }

  if (weather.humidity < 45 && weather.rain === 0) {
    recs.push({
      type: "warning",
      icon: "water_drop",
      title: "Baixa umidade",
      msg: "Avalie necessidade de irrigação conforme solo e cultura."
    })
  }

  if (weather.temperature > 32) {
    recs.push({
      type: "warning",
      icon: "local_fire_department",
      title: "Calor intenso",
      msg: "Evite operações em horários de maior estresse térmico."
    })
  }

  if (weather.temperature < 15) {
    recs.push({
      type: "warning",
      icon: "ac_unit",
      title: "Temperatura baixa",
      msg: "Observe risco de frio para plantas mais sensíveis."
    })
  }

  if (recs.length === 0) {
    recs.push({
      type: "success",
      icon: "agriculture",
      title: "Condição favorável",
      msg: "Boa leitura geral para atividades agrícolas de rotina."
    })
  }

  return recs.slice(0, 4)
}

export default function ClimaTab() {
  const { farmData, loading: farmLoading } = useFarm()
  const [weatherData, setWeatherData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchWeather = async () => {
    if (!farmData) {
      setError("Nenhuma fazenda cadastrada")
      setLoading(false)
      return
    }

    if (!farmData.municipio || !farmData.uf) {
      setError("Localização da fazenda incompleta")
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const city = encodeURIComponent(farmData.municipio)
      const state = farmData.uf
      const [weatherRes, forecastRes] = await Promise.all([
        fetch(`https://api.openweathermap.org/data/2.5/weather?q=${city},${state},BR&appid=${API_KEY}&units=metric&lang=pt_br`),
        fetch(`https://api.openweathermap.org/data/2.5/forecast?q=${city},${state},BR&appid=${API_KEY}&units=metric&lang=pt_br`)
      ])

      const weather = await weatherRes.json()
      const forecast = await forecastRes.json().catch(() => null)

      if (Number(weather.cod) !== 200 || !weather.main) {
        setError(weather?.message ? `Cidade não encontrada: ${weather.message}` : "Cidade não encontrada")
        return
      }

      let minTempDay = weather.main.temp_min ?? weather.main.temp
      let maxTempDay = weather.main.temp_max ?? weather.main.temp

      if (forecast?.cod === "200" && Array.isArray(forecast.list)) {
        const today = new Date().toISOString().split("T")[0]
        const todayList = forecast.list.filter(item => item.dt_txt?.startsWith(today))
        if (todayList.length > 0) {
          const temps = todayList.map(item => item.main.temp)
          minTempDay = Math.min(...temps)
          maxTempDay = Math.max(...temps)
        }
      }

      setWeatherData({
        city: weather.name,
        state,
        farmName: farmData.name,
        temperature: Math.round(weather.main.temp),
        feelsLike: Math.round(weather.main.feels_like),
        tempMin: Math.round(minTempDay),
        tempMax: Math.round(maxTempDay),
        humidity: weather.main.humidity,
        pressure: weather.main.pressure,
        windSpeed: weather.wind?.speed || 0,
        windDeg: weather.wind?.deg || 0,
        windGust: weather.wind?.gust || 0,
        rain: weather.rain?.["1h"] || 0,
        description: weather.weather?.[0]?.description || "Condição atual",
        icon: weather.weather?.[0]?.icon || "01d",
        clouds: weather.clouds?.all || 0,
        visibility: weather.visibility ? weather.visibility / 1000 : 0,
        sunrise: new Date(weather.sys.sunrise * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        sunset: new Date(weather.sys.sunset * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        date: new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }),
        updatedAt: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
      })
    } catch (err) {
      console.error(err)
      setError("Erro ao buscar clima")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!farmLoading) fetchWeather()
  }, [farmData, farmLoading])

  const agroStatus = useMemo(() => getAgroStatus(weatherData), [weatherData])
  const diseaseRisk = useMemo(() => getDiseaseRisk(weatherData), [weatherData])
  const recommendations = useMemo(() => getRecommendations(weatherData), [weatherData])

  if (loading || farmLoading) {
    return (
      <div className="clima-state-shell">
        <div className="clima-state-card">
          <span className="material-symbols-outlined clima-state-icon loading">cloud_sync</span>
          <h3>Buscando clima</h3>
          <p>{farmData ? `Obtendo dados para ${farmData.municipio}...` : "Carregando dados da fazenda..."}</p>
        </div>
      </div>
    )
  }

  if (error || !weatherData) {
    return (
      <div className="clima-state-shell">
        <div className="clima-state-card error">
          <span className="material-symbols-outlined clima-state-icon">error</span>
          <h3>Não foi possível carregar o clima</h3>
          <p>{error || "Tente novamente em alguns instantes."}</p>
          {farmData && (
            <button className="clima-retry-btn" onClick={fetchWeather}>
              <span className="material-symbols-outlined">refresh</span>
              Tentar novamente
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="clima-premium-dashboard animate-fade-in">
      <style>{`
        .clima-premium-dashboard {
          max-width: 1240px;
          margin: 0 auto;
          padding: 1.5rem 1rem 2rem;
          display: flex;
          flex-direction: column;
          gap: 1.4rem;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          cursor: default;
          user-select: none;
        }

        .clima-premium-dashboard *,
        .clima-state-shell *,
        .clima-state-card * {
          cursor: default;
          user-select: none;
        }

        .clima-main-desktop-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.32fr) minmax(330px, 0.88fr);
          gap: 1.25rem;
          align-items: stretch;
        }

        .clima-panel {
          background: linear-gradient(145deg, rgba(9, 24, 17, 0.98), rgba(7, 14, 20, 0.96));
          border: 1px solid rgba(0, 255, 170, 0.16);
          border-radius: 18px;
          box-shadow: 0 18px 45px rgba(0, 0, 0, 0.42);
          overflow: hidden;
          position: relative;
        }

        .clima-panel::before {
          content: "";
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(135deg, rgba(0, 255, 170, 0.08), transparent 34%, rgba(0, 102, 255, 0.06));
          opacity: 0.8;
        }

        .clima-hero-card {
          padding: 1.6rem;
          min-height: 330px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 1.6rem;
        }

        .clima-hero-header,
        .clima-hero-body,
        .clima-quick-row,
        .clima-section-header,
        .clima-rec-list,
        .clima-metric-grid,
        .clima-footer-meta {
          position: relative;
          z-index: 1;
        }

        .clima-hero-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
        }

        .clima-location {
          display: flex;
          align-items: flex-start;
          gap: 0.85rem;
          min-width: 0;
        }

        .clima-location-icon {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #00ffaa;
          background: rgba(0, 255, 170, 0.08);
          border: 1px solid rgba(0, 255, 170, 0.24);
          flex-shrink: 0;
        }

        .clima-location h2 {
          margin: 0;
          color: #ffffff;
          font-size: clamp(1.35rem, 2vw, 1.85rem);
          line-height: 1.12;
          overflow-wrap: anywhere;
        }

        .clima-location p {
          margin: 0.28rem 0 0;
          color: #8fa3a0;
          font-size: 0.88rem;
          overflow-wrap: anywhere;
        }

        .clima-refresh-btn {
          width: 42px;
          height: 42px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(5, 10, 7, 0.82);
          color: #dce7e2;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.2s ease;
          flex-shrink: 0;
        }

        .clima-refresh-btn,
        .clima-refresh-btn *,
        .clima-retry-btn,
        .clima-retry-btn * {
          cursor: pointer;
        }

        .clima-refresh-btn:hover {
          color: #00ffaa;
          border-color: rgba(0, 255, 170, 0.42);
          transform: rotate(45deg);
        }

        .clima-hero-body {
          display: grid;
          grid-template-columns: minmax(230px, 0.8fr) minmax(0, 1fr);
          align-items: center;
          gap: 1.4rem;
        }

        .clima-temperature-block {
          display: flex;
          align-items: flex-start;
          justify-content: center;
          gap: 0.15rem;
          padding: 1.15rem 1.35rem;
          border-radius: 18px;
          background: linear-gradient(135deg, #00ffaa, #00b8ff);
          box-shadow: 0 22px 42px rgba(0, 255, 170, 0.16);
        }

        .clima-temperature-block strong {
          color: #04120c;
          font-size: clamp(3.4rem, 5vw, 4.7rem);
          font-weight: 850;
          letter-spacing: 0;
          line-height: 0.92;
        }

        .clima-temperature-block span {
          margin-top: 0.2rem;
          color: #04120c;
          font-size: 1.3rem;
          font-weight: 800;
        }

        .clima-condition-stack {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .clima-condition-main {
          display: flex;
          align-items: center;
          gap: 0.9rem;
        }

        .clima-condition-main img {
          width: 70px;
          height: 70px;
          object-fit: contain;
          filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.35));
        }

        .clima-condition-main h3 {
          margin: 0;
          color: #ffffff;
          font-size: clamp(1.15rem, 1.8vw, 1.55rem);
          text-transform: capitalize;
          overflow-wrap: anywhere;
        }

        .clima-condition-main p,
        .clima-field-name {
          margin: 0.25rem 0 0;
          color: #9aaca8;
          font-size: 0.92rem;
        }

        .clima-status-chip {
          display: inline-flex;
          align-items: flex-start;
          gap: 0.55rem;
          width: 100%;
          max-width: 100%;
          padding: 0.65rem 0.8rem;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.045);
          border: 1px solid rgba(255, 255, 255, 0.08);
          color: #dce7e2;
          font-weight: 700;
          line-height: 1.35;
          box-sizing: border-box;
          overflow: hidden;
        }

        .clima-status-chip.status-success { color: #00ffaa; border-color: rgba(0, 255, 170, 0.22); }
        .clima-status-chip.status-warning { color: #facc15; border-color: rgba(250, 204, 21, 0.24); }
        .clima-status-chip.status-danger { color: #f87171; border-color: rgba(248, 113, 113, 0.26); }
        .clima-status-chip.status-info { color: #38bdf8; border-color: rgba(56, 189, 248, 0.24); }

        .clima-status-chip span {
          flex-shrink: 0;
        }

        .clima-status-chip span:last-child {
          min-width: 0;
          flex: 1;
          overflow-wrap: anywhere;
        }

        .clima-quick-row {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.75rem;
        }

        .clima-quick-card {
          background: rgba(5, 10, 7, 0.72);
          border: 1px solid rgba(255, 255, 255, 0.07);
          border-radius: 14px;
          padding: 0.85rem;
          min-width: 0;
        }

        .clima-quick-card small {
          display: block;
          color: #7d918d;
          font-size: 0.72rem;
          font-weight: 700;
          text-transform: uppercase;
          margin-bottom: 0.35rem;
        }

        .clima-quick-card strong {
          color: #ffffff;
          font-size: 1.02rem;
          overflow-wrap: anywhere;
        }

        .clima-recommendations {
          padding: 1.35rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .clima-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          border-bottom: 1px solid rgba(255, 255, 255, 0.07);
          padding-bottom: 0.75rem;
        }

        .clima-section-title {
          display: flex;
          align-items: center;
          gap: 0.55rem;
          color: #ffffff;
          font-size: 0.82rem;
          font-weight: 800;
          letter-spacing: 0.05em;
        }

        .clima-section-title span {
          color: #00ffaa;
        }

        .clima-risk-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.45rem 0.6rem;
          border-radius: 999px;
          font-size: 0.78rem;
          font-weight: 800;
          color: #dce7e2;
          background: rgba(255, 255, 255, 0.05);
          white-space: nowrap;
        }

        .clima-risk-badge.risk-success { color: #00ffaa; }
        .clima-risk-badge.risk-warning { color: #facc15; }
        .clima-risk-badge.risk-danger { color: #f87171; }

        .clima-rec-list {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .clima-rec-card {
          display: grid;
          grid-template-columns: auto minmax(0, 1fr);
          gap: 0.75rem;
          align-items: flex-start;
          padding: 0.9rem;
          border-radius: 14px;
          background: rgba(5, 10, 7, 0.72);
          border: 1px solid rgba(255, 255, 255, 0.07);
          border-left: 4px solid #38bdf8;
        }

        .clima-rec-card.type-success { border-left-color: #00ffaa; }
        .clima-rec-card.type-warning { border-left-color: #facc15; }
        .clima-rec-card.type-danger { border-left-color: #f87171; }

        .clima-rec-card > span {
          color: #38bdf8;
          margin-top: 0.1rem;
        }

        .clima-rec-card.type-success > span { color: #00ffaa; }
        .clima-rec-card.type-warning > span { color: #facc15; }
        .clima-rec-card.type-danger > span { color: #f87171; }

        .clima-rec-card strong {
          display: block;
          color: #ffffff;
          font-size: 0.95rem;
          margin-bottom: 0.15rem;
        }

        .clima-rec-card p {
          margin: 0;
          color: #9aaca8;
          line-height: 1.38;
          font-size: 0.86rem;
          overflow-wrap: anywhere;
        }

        .clima-metrics-section {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .clima-metric-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 0.85rem;
        }

        .clima-metric-card {
          display: flex;
          align-items: center;
          gap: 0.78rem;
          min-width: 0;
          padding: 1rem;
          border-radius: 14px;
          background: #0a1810;
          border: 1px solid rgba(0, 255, 170, 0.14);
          transition: all 0.2s ease;
        }

        .clima-metric-card:hover {
          border-color: rgba(0, 255, 170, 0.38);
          transform: translateY(-2px);
        }

        .clima-metric-card > span {
          width: 38px;
          height: 38px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 10px;
          color: #00ffaa;
          background: rgba(0, 255, 170, 0.08);
          flex-shrink: 0;
        }

        .clima-metric-card small {
          display: block;
          color: #7d918d;
          font-size: 0.72rem;
          font-weight: 800;
          text-transform: uppercase;
        }

        .clima-metric-card strong {
          display: block;
          color: #ffffff;
          font-size: 1rem;
          margin-top: 0.15rem;
          overflow-wrap: anywhere;
        }

        .clima-footer-meta {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.4rem;
          color: #7d918d;
          font-size: 0.82rem;
        }

        .clima-state-shell {
          min-height: 70vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1rem;
        }

        .clima-state-card {
          width: 100%;
          max-width: 360px;
          padding: 2rem;
          text-align: center;
          border-radius: 18px;
          background: linear-gradient(145deg, rgba(9, 24, 17, 0.98), rgba(7, 14, 20, 0.96));
          border: 1px solid rgba(0, 255, 170, 0.18);
          box-shadow: 0 18px 45px rgba(0, 0, 0, 0.42);
        }

        .clima-state-card.error {
          border-color: rgba(248, 113, 113, 0.26);
        }

        .clima-state-icon {
          font-size: 3rem;
          color: #00ffaa;
        }

        .clima-state-card.error .clima-state-icon {
          color: #f87171;
        }

        .clima-state-icon.loading {
          animation: climaPulse 1.8s ease-in-out infinite;
        }

        .clima-state-card h3 {
          margin: 0.75rem 0 0.35rem;
          color: #ffffff;
        }

        .clima-state-card p {
          margin: 0;
          color: #9aaca8;
        }

        .clima-retry-btn {
          margin-top: 1rem;
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          border: 0;
          border-radius: 999px;
          padding: 0.75rem 1rem;
          color: #04120c;
          background: #00ffaa;
          font-weight: 800;
          cursor: pointer;
        }

        .animate-fade-in {
          animation: climaFadeIn 0.45s ease forwards;
        }

        @keyframes climaFadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes climaPulse {
          0%, 100% { transform: scale(1); opacity: 0.72; }
          50% { transform: scale(1.08); opacity: 1; }
        }

        @media (max-width: 1100px) {
          .clima-main-desktop-grid,
          .clima-hero-body {
            grid-template-columns: 1fr;
          }

          .clima-metric-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }

        @media (max-width: 720px) {
          .clima-quick-row,
          .clima-metric-grid {
            grid-template-columns: 1fr;
          }

          .clima-hero-header {
            align-items: flex-start;
          }
        }
      `}</style>

      <div className="clima-main-desktop-grid">
        <section className="clima-panel clima-hero-card">
          <div className="clima-hero-header">
            <div className="clima-location">
              <span className="material-symbols-outlined clima-location-icon">location_on</span>
              <div>
                <h2>{weatherData.city}, {weatherData.state}</h2>
                <p>{weatherData.date}</p>
                {weatherData.farmName && <p className="clima-field-name">{weatherData.farmName}</p>}
              </div>
            </div>

            <button className="clima-refresh-btn" onClick={fetchWeather} title="Atualizar clima">
              <span className="material-symbols-outlined">refresh</span>
            </button>
          </div>

          <div className="clima-hero-body">
            <div className="clima-temperature-block">
              <strong>{weatherData.temperature}</strong>
              <span>°C</span>
            </div>

            <div className="clima-condition-stack">
              <div className="clima-condition-main">
                <img
                  src={`https://openweathermap.org/img/wn/${weatherData.icon}@2x.png`}
                  alt={weatherData.description}
                />
                <div>
                  <h3>{weatherData.description}</h3>
                  <p>Sensação térmica: <strong>{weatherData.feelsLike}°C</strong></p>
                </div>
              </div>

              <div className={`clima-status-chip status-${agroStatus.tone}`}>
                <span className="material-symbols-outlined">{agroStatus.icon}</span>
                <span>{agroStatus.title}: {agroStatus.text}</span>
              </div>
            </div>
          </div>

          <div className="clima-quick-row">
            <div className="clima-quick-card">
              <small>Mínima</small>
              <strong>{weatherData.tempMin}°C</strong>
            </div>
            <div className="clima-quick-card">
              <small>Máxima</small>
              <strong>{weatherData.tempMax}°C</strong>
            </div>
            <div className="clima-quick-card">
              <small>Vento</small>
              <strong>{formatDecimal(weatherData.windSpeed)} m/s</strong>
            </div>
            <div className="clima-quick-card">
              <small>Chuva 1h</small>
              <strong>{formatDecimal(weatherData.rain)} mm</strong>
            </div>
          </div>
        </section>

        <aside className="clima-panel clima-recommendations">
          <div className="clima-section-header">
            <div className="clima-section-title">
              <span className="material-symbols-outlined">psychology</span>
              RECOMENDAÇÕES DE MANEJO
            </div>
            <div className={`clima-risk-badge risk-${diseaseRisk.tone}`}>
              <span className="material-symbols-outlined">{diseaseRisk.icon}</span>
              Risco {diseaseRisk.label}
            </div>
          </div>

          <div className="clima-rec-list">
            {recommendations.map((rec, index) => (
              <div key={index} className={`clima-rec-card type-${rec.type}`}>
                <span className="material-symbols-outlined">{rec.icon}</span>
                <div>
                  <strong>{rec.title}</strong>
                  <p>{rec.msg}</p>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <section className="clima-metrics-section">
        <div className="clima-section-header">
          <div className="clima-section-title">
            <span className="material-symbols-outlined">analytics</span>
            MÉTRICAS METEOROLÓGICAS
          </div>
        </div>

        <div className="clima-metric-grid">
          {[
            { icon: "humidity_percentage", label: "Umidade", value: `${weatherData.humidity}%` },
            { icon: "air", label: "Vento", value: `${formatDecimal(weatherData.windSpeed)} m/s ${getWindDirection(weatherData.windDeg)}` },
            { icon: "speed", label: "Pressão", value: `${weatherData.pressure} hPa` },
            { icon: "rainy", label: "Chuva", value: `${formatDecimal(weatherData.rain)} mm` },
            { icon: "airwave", label: "Rajada", value: `${formatDecimal(weatherData.windGust)} m/s` },
            { icon: "visibility", label: "Visibilidade", value: `${formatDecimal(weatherData.visibility)} km` },
            { icon: "cloud", label: "Nuvens", value: `${weatherData.clouds}%` },
            { icon: "sunny", label: "Nascer do sol", value: weatherData.sunrise },
            { icon: "nightlight", label: "Pôr do sol", value: weatherData.sunset },
            { icon: "update", label: "Atualizado", value: weatherData.updatedAt }
          ].map(item => (
            <div key={item.label} className="clima-metric-card">
              <span className="material-symbols-outlined">{item.icon}</span>
              <div>
                <small>{item.label}</small>
                <strong>{item.value}</strong>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="clima-footer-meta">
        <span className="material-symbols-outlined">verified</span>
        <span>Dados meteorológicos em tempo real para apoio ao manejo agrícola</span>
      </div>
    </div>
  )
}
