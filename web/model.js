/* Encuadre: obligación de equipamiento sanitario-pluvial en vía pública con reintegro
   en cuotas por ejecución subsidiaria (contribución de mejoras: referencia secundaria).
   Datos base y fórmulas. Sin dependencias; también se puede cargar en Node para probar. */
(function (root) {
  "use strict";

  const DATOS = {
    viviendas: 182329,            // Censo INDEC 2022
    utDic2026: 856.61,            // UT municipal, dic-2026
    utEne2027: 890,               // proyección
    mantenimientoUSD: 12e6,       // Plan Hídrico 2040, por año
    planUSD: 1226e6,
    obras: 90,
    zonasAltaUSD: 706,            // millones, zonas alta + muy alta
    diasEstivales: 121,           // temporada completa dic–mar (31 + 31 + 28 + 31)
  };

  /* Editables: supuestos a validar con datos internos. */
  const SUPUESTOS = {
    costoUnitario: 150000,        // ARS por cesto provisto e instalado
    tipoCambio: 1600,             // ARS por USD
    pctPrivado: 30,               // % de frentistas que instalan cesto propio
    pctMorosidad: 20,             // % de cuotas no cobradas en término
    pctRecuperoMora: 50,          // % del saldo moroso recuperado (apremio sobre la partida; sin interés ni costos)
    baseSector: 6000,             // cestos a repartir entre sectores (preliminar: falta ponderar frentes y obstrucciones)
  };

  const ESCENARIOS = {
    conservador: { nombre: "Conservador", kgDia: 1.5, uso: 60, arrastre: 2 },
    medio:       { nombre: "Medio",       kgDia: 2.5, uso: 75, arrastre: 5 },
    alto:        { nombre: "Alto",        kgDia: 3.5, uso: 90, arrastre: 8 },
  };

  const OBRAS = [
    [1,  "Obras de Plaza Gurruchaga", "centro", 17.2],
    [2,  "Canal Yrigoyen", "centro", 10.4],
    [3,  "Canal Lavalle", "centro", 16.0],
    [4,  "Canal Alvear y subsidiarios", "centro", 76.0],
    [5,  "Canal Walter Adet", "sudeste", 9.0],
    [6,  "Canal Ciudad del Milagro", "norte", 31.8],
    [7,  "Canal Calle 115 – Tramo 1", "sudeste", 17.8],
    [8,  "Canales 10 de Octubre e Ing. Clement", "centro", 46.6],
    [9,  "Canal Floresta y Canal Calle 220", "este", 43.2],
    [10, "Canal Av. Patrón Costas", "norte", 22.4],
  ];

  const sector = (id, nombre, usd) => ({
    id, nombre, usd,
    min: 0, max: 0,
    def: Math.round(SUPUESTOS.baseSector * usd / DATOS.zonasAltaUSD / 10) * 10,
  });

  const ETAPAS = [
    { id: "piloto",  nombre: "Piloto",         min: 500,  max: 1000, def: 750 },
    { id: "inicial", nombre: "Escala inicial", min: 5000, max: 7000, def: 6000 },
    sector("centro",  "Centro",        299),
    sector("sudeste", "Sudeste",       239),
    sector("norte",   "Norte",         114),
    sector("este",    "Este",           46),
    sector("oeste",   "Oeste/Suroeste",  8),
  ];
  ETAPAS.forEach(e => { if (e.usd) { e.min = 50; e.max = Math.max(500, e.def * 3); } });

  const SANCIONES = [
    { nivel: "Emplazamiento previo (30 días)", min: 0,   max: 0,    nota: "Intimación sin multa. El frentista elige: cesto privado homologado o cesto municipal en cuotas." },
    { nivel: "Incumplimiento domiciliario",     min: 10,  max: 30,   nota: "Vencido el plazo. Se suma la ejecución subsidiaria." },
    { nivel: "Primera reincidencia",            min: 30,  max: 80,   nota: "Dentro de los 12 meses." },
    { nivel: "Reincidencia reiterada / comercios", min: 80, max: 200, nota: "Graduable por capacidad contributiva y daño." },
    { nivel: "Arrojo intencional de voluminosos o escombros en canales y bocas de tormenta", min: 500, max: 3000, nota: "Rango severo, exclusivo para esta conducta. Sin emplazamiento previo; con acta de constatación, notificación y descargo.", grave: true },
  ];

  /* Cálculo principal. Todos los porcentajes entran como 0–100. */
  function calcular(p) {
    const cestos = Math.max(0, p.cestos);
    const financiados = cestos * (1 - p.pctPrivado / 100);
    const cuotaARS = p.costoUnitario / p.plazo;
    const cuotaUT = cuotaARS / p.ut;
    const inversionMuniARS = financiados * p.costoUnitario;
    const inversionTotalARS = cestos * p.costoUnitario;
    const inversionMuniUSD = inversionMuniARS / p.tipoCambio;
    const recuperoMensualARS = financiados * cuotaARS * (1 - p.pctMorosidad / 100);
    const recuperoEnTerminoARS = recuperoMensualARS * p.plazo;
    const recuperoApremioARS = (inversionMuniARS - recuperoEnTerminoARS) * p.pctRecuperoMora / 100;
    const recuperoTotalARS = recuperoEnTerminoARS + recuperoApremioARS;
    const noRecuperadoARS = inversionMuniARS - recuperoTotalARS;
    const toneladas = cestos * p.kgDia * (p.uso / 100) * DATOS.diasEstivales / 1000;
    return {
      cestos, financiados,
      cobertura: cestos / DATOS.viviendas * 100,
      cuotaARS, cuotaUT,
      inversionMuniARS, inversionTotalARS, inversionMuniUSD,
      pctMantenimiento: inversionMuniUSD / DATOS.mantenimientoUSD * 100,
      recuperoMensualARS,
      recuperoEnTerminoARS, recuperoApremioARS, recuperoTotalARS, noRecuperadoARS,
      pctSostenido: inversionMuniARS ? recuperoTotalARS / inversionMuniARS * 100 : 0,
      reposicionAnual: p.costoUnitario ? recuperoMensualARS * 12 / p.costoUnitario : 0,
      toneladas,
      toneladasEvitadas: toneladas * p.arrastre / 100,
    };
  }

  const api = { DATOS, SUPUESTOS, ESCENARIOS, OBRAS, ETAPAS, SANCIONES, calcular };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PIHGU = api;
})(this);
