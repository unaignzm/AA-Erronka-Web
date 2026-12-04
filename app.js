/* ==========================================================================
   RENFE · Billetes de tren (Errondo → Malaga)
   ========================================================================== */


/* ==========================================================================
   1. UTILIDADES
   ========================================================================== */

// Atajos para querySelector / querySelectorAll
const $  = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// Almacenamiento: localStorage con respaldo en memoria si falla
const memoria = {};
const LS = {
    get(clave, porDefecto) {
        try {
            return JSON.parse(localStorage.getItem(clave)) ?? porDefecto;
        } catch (e) {
            return memoria[clave] ?? porDefecto;
        }
    },
    set(clave, valor) {
        try {
            localStorage.setItem(clave, JSON.stringify(valor));
        } catch (e) {
            memoria[clave] = valor;
        }
    }
};

// Minutos → "HH:MM"
const fm = minutos =>
    String(Math.floor(minutos / 60) % 24).padStart(2, "0") + ":" +
    String(minutos % 60).padStart(2, "0");

// Número → "12,50 €"
const eur = n => n.toFixed(2).replace(".", ",") + " €";

// Date → "AAAA-MM-DD"
const iso = d =>
    d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0");

const today = iso(new Date());

// Fechas en euskera
const DIAS = ["igandea", "astelehena", "asteartea", "asteazkena", "osteguna", "ostirala", "larunbata"];
const MESES = [
    "urtarrilaren", "otsailaren", "martxoaren", "apirilaren", "maiatzaren", "ekainaren",
    "uztailaren", "abuztuaren", "irailaren", "urriaren", "azaroaren", "abenduaren"
];

// "2026-12-03" → "ostirala, abenduaren 3"
const fd = texto => {
    const d = new Date(texto + "T12:00");
    return DIAS[d.getDay()] + ", " + MESES[d.getMonth()] + " " + d.getDate();
};

// Mensaje flotante temporal
function toast(texto) {
    const el = $("#toast");
    el.textContent = texto;
    el.style.display = "block";
    clearTimeout(toast.t);
    toast.t = setTimeout(() => (el.style.display = "none"), 2800);
}


/* ==========================================================================
   2. DATOS: ESTACIONES, TIPOS DE TREN Y SERVICIOS
   ========================================================================== */

// [nombre, posición en km, minutos desde Errondo]
const ST = [
    ["Errondo",     0,     0],
    ["Kontubernio", 49,    29],
    ["Ametzaga",    63.7,  38],
    ["Zubieta",     147.5, 93],
    ["Aranburu",    246.3, 154],
    ["Etxeberri",   292.1, 183],
    ["Mendialde",   340.8, 214],
    ["Urumea",      389.9, 246],
    ["Urdaneta",    445.7, 281],
    ["Malaga",      500,   316]
];

// Tipos de tren
//   off:   desfase de salida (min)
//   stops: estaciones donde para (null = todas)
//   f:     factor de duración
//   m:     multiplicador de precio
const TY = [
    { n: "Erregionala", off: 0,  stops: null,          f: 1,  m: 1 },
    { n: "Alvia",       off: 30, stops: [0, 3, 6, 9],  f: .8, m: 1.35 }
];

// Genera los servicios entre dos estaciones (a → b)
function svcs(a, b) {
    const ida = b > a;
    const servicios = [];

    for (let k = 0; k < 16; k++) {
        for (const tipo of TY) {
            // El Alvia solo sirve si para en ambas estaciones
            if (tipo.stops && (!tipo.stops.includes(a) || !tipo.stops.includes(b))) continue;

            const inicio = 360 + k * 60 + (ida ? tipo.off : tipo.off + 15);
            const total  = ST[9][2] * tipo.f;
            const pos    = i => ida ? ST[i][2] * tipo.f : total - ST[i][2] * tipo.f;

            servicios.push({
                id:    (ida ? "I" : "V") + tipo.n[0] + k,
                type:  tipo.n,
                dep:   Math.round(inicio + pos(a)),
                arr:   Math.round(inicio + pos(b)),
                price: +((3 + Math.abs(ST[b][1] - ST[a][1]) * .11) * tipo.m).toFixed(2)
            });
        }
    }
    return servicios.sort((x, y) => x.dep - y.dep);
}

// Hash simple para plazas libres y QR "deterministas"
const hash = texto =>
    [...texto].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const sold    = () => LS.get("sold", {});
const tickets = () => LS.get("tickets", []);

// Plazas libres de un servicio en una fecha
const free = (id, fecha) =>
    Math.max(0, 120 - hash(id + fecha) % 75 - (sold()[id + fecha] || 0));

// <option> de todas las estaciones
const opts = seleccionada =>
    ST.map((s, i) => `<option value="${i}"${i == seleccionada ? " selected" : ""}>${s[0]}</option>`).join("");


/* ==========================================================================
   3. IMÁGENES
   ========================================================================== */

const IMAGENES = {
    hero: "img/portada.jpg",      // portada grande
    t1:   "img/regional.jpg",     // tren Regional
    t2:   "img/alvia.jpg",        // tren Alvia
    o1:   "img/gazte.jpg",        // oferta 1
    o2:   "img/joan-etorri.jpg",  // oferta 2
    o3:   "img/taldea.jpg"        // oferta 3
};

const TRAIN = `<svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 14h.01M15 14h.01M8 21l2-4M16 21l-2-4"/></svg>`;

// Marcador de posición mientras la imagen no existe
function ph(clave, titulo, estilo = "") {
    return `<div class="ph" data-k="${clave}" style="${estilo}">${TRAIN}<b>${titulo}</b><span class="mono">${IMAGENES[clave]}</span></div>`;
}

// Si la imagen carga, sustituye el marcador por la imagen de fondo
function loadImgs() {
    $$(".ph[data-k]").forEach(el => {
        const url = IMAGENES[el.dataset.k];
        const img = new Image();
        img.onload = () => {
            el.classList.add("has");
            el.innerHTML = "";
            el.style.backgroundImage = `url("${url}")`;
        };
        img.src = url;
    });
}


/* ==========================================================================
   4. FORMULARIO DE BÚSQUEDA
   ========================================================================== */

let cur = "hasiera"; // vista actual

function searchForm(el) {
    el.innerHTML = `
        <div><label>Jatorria</label><select name="o">${opts(0)}</select></div>
        <button type="button" class="btn sw" title="Trukatu" aria-label="Trukatu jatorria eta helmuga">⇄</button>
        <div><label>Helmuga</label><select name="d">${opts(9)}</select></div>
        <div><label>Data</label><input type="date" name="f" min="${today}" value="${today}"></div>
        <div><label>Bidaiariak</label><select name="n">${[1, 2, 3, 4, 5, 6].map(n => `<option>${n}</option>`).join("")}</select></div>
        <button type="submit" class="btn p bs" style="height:38px">Bilatu</button>`;

    // Botón de intercambiar origen y destino
    $(".sw", el).onclick = () => {
        const origen = el.o.value;
        el.o.value = el.d.value;
        el.d.value = origen;
    };

    const buscar = () => {
        if (el.o.value == el.d.value) return toast("Aukeratu jatorri eta helmuga desberdinak");

        LS.set("q", { o: +el.o.value, d: +el.d.value, f: el.f.value || today, n: +el.n.value });

        if (cur === "billeteak") {
            const caja = $("#res");
            caja.innerHTML = '<div class="emp">Trenak bilatzen…</div>';
            setTimeout(() => {
                results();
                caja.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 250);
        } else {
            nav("billeteak");
        }
    };

    el.onsubmit = e => { e.preventDefault(); buscar(); };
    $(".bs", el).onclick = e => { e.preventDefault(); buscar(); };
}


/* ==========================================================================
   5. RESULTADOS DE BÚSQUEDA
   ========================================================================== */

function results() {
    const q   = LS.get("q");
    const caja = $("#res");
    const f2  = $("#f2");

    if (!q) {
        caja.innerHTML = `<div class="emp">Aukeratu jatorria, helmuga eta data trenak ikusteko.</div>`;
        return;
    }

    // Rellena el formulario con la última búsqueda
    f2.o.value = q.o;
    f2.d.value = q.d;
    f2.f.value = q.f;
    f2.n.value = q.n;

    // Si es hoy, solo trenes que aún no han salido
    const ahora    = new Date();
    const minAhora = ahora.getHours() * 60 + ahora.getMinutes();
    const lista    = svcs(q.o, q.d).filter(s => q.f > today || s.dep > minAhora);

    const cabecera = `<p class="mu" style="margin-top:20px">${ST[q.o][0]} → ${ST[q.d][0]} · ${fd(q.f)} · ${q.n} bidaiari</p>`;

    const filas = lista.map(s => {
        const libres = free(s.id, q.f);
        const hayPlaza = libres >= q.n;
        const duracion = `${Math.floor((s.arr - s.dep) / 60)} h ${(s.arr - s.dep) % 60} min`;
        const estado = libres > 15
            ? "plaza libre dago"
            : hayPlaza ? libres + " plaza geratzen dira" : "beteta";

        return `
        <div class="box res">
            <div>
                <div class="tm">${fm(s.dep)}</div>
                <div class="mu" style="font-size:12px">${fm(s.arr)} iritsiera</div>
            </div>
            <div>
                <span class="tag${s.type == "Alvia" ? " a" : ""}">${s.type}</span>
                <span class="mu" style="margin-left:6px">${duracion} · ${estado}</span>
            </div>
            <div class="price">${eur(s.price)}</div>
            <button class="btn p" ${hayPlaza ? "" : "disabled"} data-id="${s.id}">Hautatu</button>
        </div>`;
    }).join("");

    const vacio = `<div class="emp">Ez da trenik geratzen egun honetarako. Saiatu beste data batekin.</div>`;

    caja.innerHTML = cabecera + (lista.length ? filas : vacio);

    $$("[data-id]", caja).forEach(boton => {
        boton.onclick = () => checkout(lista.find(s => s.id == boton.dataset.id), q);
    });
}


/* ==========================================================================
   6. COMPRA (CHECKOUT)
   ========================================================================== */

function checkout(servicio, q) {
    const modal = $("#md");

    // Un bloque de nombre + apellidos por viajero
    const pasajeros = [...Array(q.n)].map((_, i) => `
        <div class="r">
            <div><label>${i + 1}. bidaiaria: izena</label><input name="nm${i}" required autocomplete="given-name"></div>
            <div><label>Abizenak</label><input name="ab${i}" required autocomplete="family-name"></div>
        </div>`).join("");

    modal.innerHTML = `
        <h3 style="font-size:20px">Erosketa amaitu</h3>
        <p class="mu">${ST[q.o][0]} → ${ST[q.d][0]} · ${fd(q.f)} · ${fm(servicio.dep)}–${fm(servicio.arr)} · ${servicio.type}</p>
        <form id="pf">
            <div class="f">
                <label>Klasea</label>
                <select name="c">
                    <option value="1">Turista</option>
                    <option value="1.5">Hobetsia (+ % 50)</option>
                </select>
            </div>
            ${pasajeros}
            <div class="f">
                <label>Telefonoa</label>
                <input name="tel" type="tel" required inputmode="tel" pattern="[0-9 +]{9,15}" placeholder="600 123 456">
            </div>
            <div class="r" style="margin-top:20px">
                <button type="button" class="btn" id="cx">Utzi</button>
                <button class="btn p" id="pay"></button>
            </div>
        </form>`;

    const form  = $("#pf");
    const total = () => +(servicio.price * q.n * form.c.value).toFixed(2);
    const actualizarPrecio = () => ($("#pay").textContent = "Erosi · " + eur(total()));

    actualizarPrecio();
    form.c.onchange = actualizarPrecio;
    $("#cx").onclick = () => $("#ov").classList.remove("on");

    const comprar = () => {
        const codigo = Math.random().toString(36).slice(2, 8).toUpperCase();

        const billete = {
            code:  codigo,
            from:  ST[q.o][0],
            to:    ST[q.d][0],
            date:  q.f,
            dep:   servicio.dep,
            arr:   servicio.arr,
            type:  servicio.type,
            cls:   form.c.value == "1" ? "Turista" : "Hobetsia",
            total: total(),
            sid:   servicio.id,
            n:     q.n,
            tel:   form.tel.value,
            pax:   [...Array(q.n)].map((_, i) => ({ nm: form["nm" + i].value + " " + form["ab" + i].value }))
        };

        // Guarda el billete y descuenta plazas
        const lista = tickets();
        lista.push(billete);
        LS.set("tickets", lista);

        const vendidos = sold();
        vendidos[servicio.id + q.f] = (vendidos[servicio.id + q.f] || 0) + q.n;
        LS.set("sold", vendidos);

        // Pantalla de confirmación
        modal.innerHTML = `
            <h3 style="font-size:20px;color:var(--ok)">Erosketa burutu da</h3>
            <p class="mu">Zure billetea Nire billeteak atalean gorde dugu.</p>
            ${tk(billete)}
            <div class="r" style="margin-top:18px">
                <button class="btn" id="cx">Itxi</button>
                <a class="btn p" href="#nire-billeteak" id="go">Ikusi nire billeteak</a>
            </div>`;

        $("#cx").onclick = $("#go").onclick = () => {
            $("#ov").classList.remove("on");
            results();
        };
        badge();
    };

    form.onsubmit = e => { e.preventDefault(); comprar(); };
    $("#pay").onclick = e => {
        e.preventDefault();
        if (form.reportValidity()) comprar();
    };

    $("#ov").classList.add("on");
}


/* ==========================================================================
   7. BILLETES: QR, TARJETA Y "MIS BILLETES"
   ========================================================================== */

// QR decorativo generado a partir del código (no es un QR real)
function qr(codigo) {
    let h = hash(codigo);
    let celdas = "";
    const g = [...Array(21)].map(() => []);

    // Relleno pseudoaleatorio determinista
    for (let y = 0; y < 21; y++) {
        for (let x = 0; x < 21; x++) {
            h = (h * 1103515245 + 12345) >>> 0;
            g[y][x] = (h >> 16) & 1;
        }
    }

    // Tres cuadrados de posición en las esquinas
    const marcador = (x0, y0) => {
        for (let y = 0; y < 7; y++) {
            for (let x = 0; x < 7; x++) {
                g[y0 + y][x0 + x] =
                    (x % 6 == 0 || y % 6 == 0 || (x > 1 && x < 5 && y > 1 && y < 5)) ? 1 : 0;
            }
        }
    };
    marcador(0, 0);
    marcador(14, 0);
    marcador(0, 14);

    for (let y = 0; y < 21; y++) {
        for (let x = 0; x < 21; x++) {
            if (g[y][x]) celdas += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
        }
    }

    return `<svg class="qr" viewBox="0 0 21 21" fill="#000" role="img" aria-label="QR kodea ${codigo}">${celdas}</svg>`;
}

// Tarjeta de un billete
function tk(t, extra = "") {
    const ahora = new Date();
    const pasado = t.date + fm(t.dep) < today + fm(ahora.getHours() * 60 + ahora.getMinutes());

    return `
    <div class="box tk${pasado ? " past" : ""}">
        <div class="l">
            <div class="rt">${t.from} → ${t.to}</div>
            <dl>
                <div><dt>Data</dt><dd>${fd(t.date)}</dd></div>
                <div><dt>Irteera</dt><dd>${fm(t.dep)}</dd></div>
                <div><dt>Iritsiera</dt><dd>${fm(t.arr)}</dd></div>
                <div><dt>Trena</dt><dd>${t.type}</dd></div>
                <div><dt>Klasea</dt><dd>${t.cls}</dd></div>
                <div><dt>Guztira</dt><dd>${eur(t.total)}</dd></div>
            </dl>
            <p class="mu" style="margin-top:12px">${t.pax.map(p => p.nm).join(", ")} · ${t.tel || ""}</p>
            ${extra}
        </div>
        <div class="rg">${qr(t.code)}<span class="mono">${t.code}</span></div>
    </div>`;
}

// Vista "Nire billeteak"
function mine() {
    const lista = tickets();
    const caja  = $("#tks");

    if (!lista.length) {
        caja.innerHTML = `
            <div class="emp box">
                Oraindik ez duzu billeterik.<br>
                <a class="btn p" style="margin-top:14px" href="#billeteak">Bilatu trenak</a>
            </div>`;
        return;
    }

    // Ordenados por fecha y hora de salida
    lista.sort((a, b) => (a.date + fm(a.dep)).localeCompare(b.date + fm(b.dep)));

    caja.innerHTML = lista.map(t =>
        tk(t, `<button class="btn d" style="margin-top:12px" data-c="${t.code}">Bertan behera utzi eta dirua itzuli</button>`)
    ).join("");

    // Cancelar billete (pide confirmación con un segundo clic)
    $$("[data-c]", caja).forEach(boton => {
        boton.onclick = () => {
            if (boton.dataset.s !== "1") {
                boton.dataset.s = "1";
                boton.textContent = "Ziur zaude? Egin klik berriro berresteko";
                return;
            }

            const t = tickets().find(x => x.code == boton.dataset.c);
            LS.set("tickets", tickets().filter(x => x.code != t.code));

            const vendidos = sold();
            vendidos[t.sid + t.date] = Math.max(0, (vendidos[t.sid + t.date] || 0) - t.n);
            LS.set("sold", vendidos);

            mine();
            badge();
            toast("Billetea bertan behera utzi da. Itzulketa: " + eur(t.total));
        };
    });
}

// Contador de billetes en el menú
function badge() {
    const n = tickets().length;
    const contador = $("#cnt");
    contador.hidden = !n;
    contador.textContent = n;
}


/* ==========================================================================
   8. HORARIOS
   ========================================================================== */

function sched() {
    const f3 = $("#f3");
    const s  = +f3.s.value;
    const tabla = $("#hr");
    const filas = [];

    // Hacia Malaga y hacia Errondo
    if (s < 9) svcs(s, 9).forEach(x => filas.push({ ...x, to: 9 }));
    if (s > 0) svcs(s, 0).forEach(x => filas.push({ ...x, to: 0 }));
    filas.sort((a, b) => a.dep - b.dep);

    tabla.innerHTML =
        `<tr><th>Irteera</th><th>Trena</th><th>Azken helmuga</th><th>Iritsiera</th><th></th></tr>` +
        filas.map(r => `
            <tr>
                <td class="mono">${fm(r.dep)}</td>
                <td><span class="tag${r.type == "Alvia" ? " a" : ""}">${r.type}</span></td>
                <td>${ST[r.to][0]}</td>
                <td class="mono">${fm(svcs(s, r.to).find(x => x.id == r.id).arr)}</td>
                <td><a href="#billeteak" data-q="${s},${r.to}" style="color:var(--rf);font-weight:500">Erosi</a></td>
            </tr>`).join("");

    // Al pulsar "Erosi", guarda la búsqueda y salta a billetes
    $$("[data-q]", tabla).forEach(enlace => {
        enlace.onclick = () => {
            const [o, d] = enlace.dataset.q.split(",");
            LS.set("q", { o: +o, d: +d, f: f3.f.value || today, n: 1 });
        };
    });
}


/* ==========================================================================
   9. NAVEGACIÓN (ROUTER POR HASH)
   ========================================================================== */

const VISTAS = ["hasiera", "billeteak", "ordutegiak", "nire-billeteak"];

function nav(id) {
    try { history.pushState(null, "", "#" + id); } catch (e) { }
    route(id);
}

function route(forzada) {
    const hash = forzada || (location.hash || "#hasiera").slice(1);
    const id   = VISTAS.includes(hash) ? hash : "hasiera";
    cur = id;

    $$(".view").forEach(v => v.classList.toggle("on", v.id == "v-" + id));
    $$("#nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") == "#" + id));

    if (id == "billeteak")      results();
    if (id == "ordutegiak")     sched();
    if (id == "nire-billeteak") mine();

    scrollTo(0, 0);
}


/* ==========================================================================
   10. INICIALIZACIÓN
   ========================================================================== */

// Horarios: selector de estación y fecha
$("#f3").innerHTML = `
    <div><label>Geltokia</label><select name="s">${opts(0)}</select></div>
    <div><label>Data</label><input type="date" name="f" min="${today}" value="${today}"></div>`;
$("#f3").onchange = sched;

// Tabla de estaciones
$("#stt").innerHTML =
    `<tr><th>Geltokia</th><th>Posizioa</th><th>Errondotik igarotako denbora</th></tr>` +
    ST.map(s => `
        <tr>
            <td>${s[0]}</td>
            <td class="mono">${String(s[1]).replace(".", ",")} km</td>
            <td class="mono">${s[2]} min</td>
        </tr>`).join("");

// Línea de estaciones
$("#line").innerHTML = ST.map(s => `<i><span>${s[0]}</span></i>`).join("");

// Portada
$("#heroph").innerHTML = ph("hero", "Azala: Renfe trena", ";height:430px");

// Tipos de tren
$("#t1").innerHTML =
    ph("t1", "Erregionala") +
    `<h3>Erregionala</h3>
     <p>Hamar geltokietan gelditzen da. Irteerak ordu bakoitzean Errondotik eta ordu eta laurdenetan Malagatik.</p>
     <span class="tag">Geltoki guztiak</span>`;

$("#t2").innerHTML =
    ph("t2", "Alvia") +
    `<h3>Alvia</h3>
     <p>Errondo, Zubieta, Mendialde eta Malaga bakarrik. Erregionala baino % 20 azkarragoa.</p>
     <span class="tag a">% 20 azkarrago</span>`;

// Ofertas
const OFERTAS = [
    ["o1", "Gazte txartela",  "18 eta 26 urte artekoek % 30eko deskontua dute Turista klasean."],
    ["o2", "Joan-etorria",    "Joan-etorriko bi billeteak batera erosita, % 15 merkeago."],
    ["o3", "Talde bidaiak",   "10 bidaiaritik gora, prezio berezia eta bagoi erreserbatua."]
];

$("#offers").innerHTML = OFERTAS.map(([clave, titulo, texto]) => `
    <div class="it">
        ${ph(clave, titulo)}
        <h3>${titulo}</h3>
        <p>${texto}</p>
    </div>`).join("");

loadImgs();
searchForm($("#f1"));
searchForm($("#f2"));

// Cerrar el modal al hacer clic fuera
$("#ov").onclick = e => {
    if (e.target.id == "ov") e.target.classList.remove("on");
};

// Router: cambios de hash y clics en enlaces internos
addEventListener("hashchange", () => route());
document.addEventListener("click", e => {
    const enlace = e.target.closest('a[href^="#"]');
    if (enlace) {
        e.preventDefault();
        nav(enlace.getAttribute("href").slice(1));
    }
});

badge();
route();