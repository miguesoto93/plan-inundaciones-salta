(function () {
  "use strict";
  const { SUPUESTOS, ESCENARIOS, OBRAS, ETAPAS, SANCIONES, DATOS, calcular } = window.PIHGU;
  const $ = id => document.getElementById(id);

  const num = (v, d = 0) => v.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const ars = v => "ARS " + num(Math.round(v));
  const millones = (v, moneda) => v >= 1e6
    ? `${moneda} ${num(v / 1e6, v >= 1e8 ? 0 : 1)} M`
    : `${moneda} ${num(Math.round(v))}`;

  let etapa = ETAPAS[1];
  let plazo = 48;
  let cestos = etapa.def;

  /* `cestos` es el dato exacto; el deslizador solo lo acompaña y estira su rango si hace falta */
  function moverDeslizador() {
    const r = $("cestos");
    r.min = cestos < etapa.min ? 0 : etapa.min;
    r.max = Math.max(etapa.max, cestos);
    r.value = cestos;
  }

  /* Entero escrito a mano ("12.000" son doce mil). null mientras no sea una cantidad válida */
  function leerCestos() {
    const t = $("cestos-num").value;
    if (!/^(\d+|\d{1,3}\.\d{3})$/.test(t)) return null;
    const v = Number(t.replace(".", ""));
    return v >= 1 ? Math.min(DATOS.viviendas, v) : null;
  }

  /* Entradas numéricas: valor inicial desde model.js */
  const iniciales = {
    costo: SUPUESTOS.costoUnitario, ut: DATOS.utDic2026, tc: SUPUESTOS.tipoCambio,
    privado: SUPUESTOS.pctPrivado, mora: SUPUESTOS.pctMorosidad,
    recmora: SUPUESTOS.pctRecuperoMora,
  };
  Object.entries(iniciales).forEach(([id, v]) => { $(id).value = v; $(id).placeholder = v; });

  /* Vacío (o UT / tipo de cambio menor que 1): se usa el valor inicial */
  function leer(id, min, max) {
    const v = parseFloat($(id).value);
    if (!Number.isFinite(v) || (min > 0 && v < min)) return iniciales[id] ?? min;
    return Math.min(max === undefined ? Infinity : max, Math.max(min, v));
  }

  function marcar(contenedor, boton) {
    contenedor.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === boton)));
  }

  function elegirEtapa(e) {
    etapa = e;
    cestos = e.def;
    moverDeslizador();
    $("cestos-num").value = cestos;
    let texto;
    if (e.id === "piloto") {
      texto = "Validación de 500 a 1.000 cestos en cuencas de peligrosidad muy alta.";
    } else if (e.id === "inicial") {
      texto = "5.000 a 7.000 cestos (2,7 a 3,8 cada 100 viviendas) en las 11 cuencas de peligrosidad muy alta y las zonas de las 10 obras prioritarias.";
    } else {
      const obras = OBRAS.filter(o => o[2] === e.id).map(o => o[1]);
      texto = (obras.length ? `Obras prioritarias de la zona: ${obras.join(", ")}. ` : "La zona no tiene obras entre las 10 prioritarias. ") +
        `El valor precargado (${num(e.def)} cestos) es solo una referencia preliminar, proporcional a los USD de obra del Plan Hídrico 2040 (reparto de ${num(SUPUESTOS.baseSector)} cestos). Podés reemplazarlo libremente con el dato del censo de frentes sin cesto apto.`;
    }
    $("detalle-etapa").textContent = texto;
  }

  ETAPAS.forEach(e => {
    const b = document.createElement("button");
    b.textContent = e.usd ? e.nombre : `${e.nombre} ${num(e.min)}–${num(e.max)}`;
    b.setAttribute("aria-pressed", String(e === etapa));
    b.addEventListener("click", () => { marcar($("etapas"), b); elegirEtapa(e); pintar(); });
    $("etapas").appendChild(b);
  });

  $("plazos").addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b) return;
    plazo = Number(b.dataset.plazo);
    marcar($("plazos"), b);
    pintar();
  });

  function cargarEscenario(id) {
    const e = ESCENARIOS[id];
    $("kgdia").value = e.kgDia; $("uso").value = e.uso; $("arrastre").value = e.arrastre;
  }
  $("escenarios").addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b) return;
    marcar($("escenarios"), b);
    cargarEscenario(b.dataset.esc);
    pintar();
  });

  /* Editar un valor del escenario lo convierte en personalizado */
  ["kgdia", "uso", "arrastre"].forEach(id =>
    $(id).addEventListener("input", () => marcar($("escenarios"), null)));
  ["costo", "ut", "tc", "privado", "mora", "recmora", "kgdia", "uso", "arrastre"].forEach(id =>
    $(id).addEventListener("input", pintar));

  $("cestos").addEventListener("input", () => {
    cestos = Math.max(1, Number($("cestos").value));
    $("cestos-num").value = cestos;
    pintar();
  });
  $("cestos-num").addEventListener("input", () => {
    const v = leerCestos();
    if (v === null) return;
    cestos = v;
    moverDeslizador();
    pintar();
  });
  /* Al salir del campo, muestra la cantidad que se está calculando */
  $("cestos-num").addEventListener("change", () => { $("cestos-num").value = cestos; });

  function pintar() {
    const p = {
      cestos, plazo,
      costoUnitario: leer("costo", 0), ut: leer("ut", 1), tipoCambio: leer("tc", 1),
      pctPrivado: leer("privado", 0, 100), pctMorosidad: leer("mora", 0, 100),
      pctRecuperoMora: leer("recmora", 0, 100),
      kgDia: leer("kgdia", 0), uso: leer("uso", 0, 100), arrastre: leer("arrastre", 0, 100),
    };
    const r = calcular(p);

    $("cestos-valor").textContent = num(r.cestos);
    $("resumen").textContent = `${etapa.usd ? "Zona " : ""}${etapa.nombre}: simulación de ${num(r.cestos)} cestos en altura en total.`;
    const enCestos = `${num(r.cestos)} cestos${etapa.usd && r.cestos === etapa.def ? " (asignación preliminar)" : ""}, por ${millones(r.inversionTotalARS, "ARS")} en total; de eso, el municipio adelanta ${millones(r.inversionMuniARS, "ARS")}`;
    $("contexto-etapa").textContent = etapa.usd
      ? `${etapa.nombre}: el Plan Hídrico 2040 invierte USD ${etapa.usd} M en obras. La simulación de cestos asigna ${enCestos}.`
      : `Simulación de cestos: ${enCestos}.`;
    $("vivo").textContent = `Cuota por frentista ${ars(r.cuotaARS)}/mes · Adelanto del municipio ${millones(r.inversionMuniARS, "ARS")}`;
    $("k-cuota").textContent = ars(r.cuotaARS) + "/mes";
    $("k-cuota-ut").textContent = `por mes y por cesto municipal, ${plazo} meses, a la UT de hoy (${num(r.cuotaUT, 2)} UT, Unidades Tributarias)`;
    $("k-cobertura").textContent = num(r.cobertura, 2);
    $("k-inversion").textContent = millones(r.inversionMuniARS, "ARS");
    $("k-inversion-usd").textContent = `≈ ${millones(r.inversionMuniUSD, "USD")} por ${num(r.financiados)} cestos municipales; se recupera ${num(r.pctSostenido)} % según los supuestos`;
    $("k-toneladas").textContent = num(r.toneladas, r.toneladas < 100 ? 1 : 0) + " t";
    $("k-toneladas-ev").textContent = `${num(r.toneladasEvitadas, 1)} t de ellas no llegarían al desagüe`;

    [["termino", r.recuperoEnTerminoARS], ["apremio", r.recuperoApremioARS], ["perdida", r.noRecuperadoARS]].forEach(([id, v]) => {
      $("barra-" + id).style.width = (r.inversionMuniARS ? v / r.inversionMuniARS * 100 : 0) + "%";
      $("barra-" + id + "-v").textContent = millones(v, "ARS");
    });
    $("frase-fris").textContent = `Adelanto del municipio: ${millones(r.inversionMuniARS, "ARS")}. Recuperable: ${millones(r.recuperoTotalARS, "ARS")} (${num(r.pctSostenido, 1)} %).`;

    $("barra-cestos").style.width = Math.min(100, r.pctMantenimiento) + "%";
    $("barra-cestos-v").textContent = millones(r.inversionMuniUSD, "USD");
    $("frase-mant").textContent = `Equivale al ${num(r.pctMantenimiento, 1)} % de un año de mantenimiento.`;

    const formulas = [
      ["Cestos por cada 100 viviendas (total ciudad)", "cestos ÷ 182.329 × 100", `${num(r.cestos)} ÷ 182.329 × 100 = ${num(r.cobertura, 2)}`],
      ["Cestos que coloca el municipio", "cestos × (1 − % privado)", `${num(r.cestos)} × (1 − ${num(p.pctPrivado)} %) = ${num(r.financiados)}`],
      ["Cuota por frentista en ARS a la UT de hoy (sin interés financiero; la deuda se expresa en UT, así que el monto en pesos se actualiza con la UT municipal)", "costo unitario ÷ meses", `${ars(p.costoUnitario)} ÷ ${plazo} = ${ars(r.cuotaARS)}`],
      ["Cuota por frentista en Unidades Tributarias (UT)", "cuota ARS ÷ UT", `${ars(r.cuotaARS)} ÷ ${num(p.ut, 2)} = ${num(r.cuotaUT, 3)} UT`],
      ["Adelanto del municipio", "financiados × costo unitario", `${num(r.financiados)} × ${ars(p.costoUnitario)} = ${ars(r.inversionMuniARS)}`],
      ["Peso sobre el mantenimiento", "inversión ÷ tipo de cambio ÷ USD 12 M × 100",`${millones(r.inversionMuniUSD, "USD")} ÷ USD 12 M = ${num(r.pctMantenimiento, 2)} %`],
      ["Recupero mensual en término", "financiados × cuota × (1 − morosidad)", `${ars(r.recuperoMensualARS)} por mes; ${ars(r.recuperoEnTerminoARS)} en ${plazo} meses (a la UT de hoy)`],
      ["Recupero por mora sobre el inmueble", "(capital − recupero en término) × % recupero por mora", `${ars(r.recuperoApremioARS)}`],
      ["Recuperado por el Fondo Rotatorio (FRIS)", "en término + apremio", `${ars(r.recuperoTotalARS)} = ${num(r.pctSostenido, 1)} % del capital; no vuelve ${ars(r.noRecuperadoARS)}`],
      ["Capacidad de reposición (sin apremio)", "recupero anual ÷ costo unitario", `${num(r.reposicionAnual)} cestos por año`],
      ["Basura en los cestos (estimación dic–mar)", `cestos × kg/día × % uso × ${DATOS.diasEstivales} días ÷ 1.000`, `${num(r.toneladas, 1)} t (dic–mar)`],
      ["Basura que no llega al desagüe (dic–mar)", "residuos en altura × % de arrastre", `${num(r.toneladasEvitadas, 1)} t`],
    ];
    $("formulas").innerHTML = formulas
      .map(([t, f, v]) => `<div><dt>${t}</dt><dd><code>${f}</code><br>${v}</dd></div>`).join("");

    $("sanciones").innerHTML = SANCIONES.map(s => {
      const ut = s.max ? `${num(s.min)} – ${num(s.max)}` : "0";
      const pesos = s.max ? `${num(Math.round(s.min * p.ut))} – ${num(Math.round(s.max * p.ut))}` : "0";
      return `<tr${s.grave ? ' class="grave"' : ""}><th>${s.nivel}</th><td>${ut}</td><td>${pesos}</td><td>${s.nota}</td></tr>`;
    }).join("");
  }

  const zonas = { centro: "Centro", sudeste: "Sudeste", norte: "Norte", este: "Este" };
  $("obras").innerHTML = OBRAS
    .map(([n, nombre, z, usd]) => `<tr><td>${n}</td><td>${nombre}</td><td>${zonas[z]}</td><td>${num(usd, 1)}</td></tr>`).join("");

  /* Selector de modo; #tecnica permite compartir el enlace directo */
  function modo(tecnica) {
    $("vista-simple").hidden = tecnica;
    $("vista-tecnica").hidden = !tecnica;
    $("tab-simple").setAttribute("aria-selected", String(!tecnica));
    $("tab-tecnica").setAttribute("aria-selected", String(tecnica));
  }
  [["tab-simple", false], ["tab-tecnica", true]].forEach(([id, t]) =>
    $(id).addEventListener("click", () => {
      modo(t);
      history.replaceState(null, "", t ? "#tecnica" : location.pathname + location.search);
    }));
  window.addEventListener("hashchange", () => modo(location.hash === "#tecnica"));

  cargarEscenario("medio");
  elegirEtapa(etapa);
  pintar();
  modo(location.hash === "#tecnica");
})();
