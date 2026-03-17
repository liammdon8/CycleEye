// --- 4. VIEW & UI CONTROLLERS ---
const DOM = {
    principal: document.getElementById('ui-principal'), search: document.getElementById('ui-search'),
    dropdown: document.getElementById('ui-dropdown'), timeline: document.getElementById('ui-timeline'),
    chartYear: document.getElementById('ui-chart-year'), displayYear: document.getElementById('ui-display-year'),
    assetCode: document.getElementById('ui-asset-code'), finalValue: document.getElementById('ui-final-value'),
    roi: document.getElementById('ui-roi'), cagr: document.getElementById('ui-cagr'),
    statusDot: document.getElementById('status-dot'), narrative: document.getElementById('ui-narrative'),
    events: document.getElementById('ui-events'), globalGlow: document.getElementById('global-glow'),
    btnShowAll: document.getElementById('btn-show-all'), searchContainer: document.getElementById('search-container')
};

// Typewriter Effect
let typeWriterTimeout; let currentEventText = "";
function runTypewriter(text) {
    if (currentEventText === text) return;
    currentEventText = text; clearTimeout(typeWriterTimeout); DOM.events.innerHTML = '';
    let i = 0;
    (function type() {
        if (i < text.length) { DOM.events.innerHTML += text.charAt(i); i++; typeWriterTimeout = setTimeout(type, 30); }
    })();
}

// Modal System (Staff Engineer: 集中处理全屏脱水风 UI)
const ModalSystem = {
    init() {
        this.modal = document.getElementById('ui-db-modal');
        this.grid = document.getElementById('modal-catalog-grid');
        this.renderCatalog();
        
        // 事件委托：全库点击接管
        this.grid.addEventListener('click', (e) => {
            const card = e.target.closest('.modal-asset-card');
            if (card) {
                appState.setState({ selectedAsset: AssetRepository.getById(card.dataset.id), currentYear: SystemConfig.EPOCH_END });
                this.close();
            }
        });

        document.getElementById('btn-close-modal').addEventListener('click', () => this.close());
        DOM.btnShowAll.addEventListener('click', (e) => { e.stopPropagation(); this.open(); });
    },
    open() { this.modal.classList.remove('hidden'); this.modal.classList.add('flex'); DOM.dropdown.classList.add('hidden'); },
    close() { this.modal.classList.add('hidden'); this.modal.classList.remove('flex'); },
    renderCatalog() {
        const activeAssets = AssetRepository.getAll();
        const grouped = activeAssets.reduce((acc, a) => { acc[a.category] = acc[a.category] || []; acc[a.category].push(a); return acc; }, {});
        
        const countEl = document.getElementById('catalog-count');
        if(countEl) countEl.innerText = activeAssets.length + ' ASSETS';

        let html = '';
        for (const [cat, assets] of Object.entries(grouped)) {
            html += `
            <div class="mb-8 break-inside-avoid">
                <div class="text-[10px] text-white/40 uppercase tracking-[0.2em] mb-4 border-b border-white/10 pb-2">${CATEGORIES[cat] || cat}</div>
                <div class="flex flex-col gap-1.5">
                    ${assets.map(a => `
                        <button class="modal-asset-card text-left px-3 py-2.5 rounded-lg flex justify-between items-center hover:bg-white/10 transition-colors group border border-transparent hover:border-white/5" data-id="${a.id}">
                            <span class="text-[13px] font-medium text-white/70 group-hover:text-white group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.5)] transition-all">${a.name}</span>
                            <span class="text-[10px] font-mono text-white/30 group-hover:text-white/80 bg-white/5 px-2 py-1 rounded transition-colors">${a.code}</span>
                        </button>
                    `).join('')}
                </div>
            </div>`;
        }
        this.grid.innerHTML = html;
    }
};

// --- 5. SEARCH CONTROLLER (Decoupled UI Module) ---
const SearchController = {
    init() {
        this.debounceTimer = null;
        this.bindEvents();
    },
    
    bindEvents() {
        // Delegate click event for options selection and special actions
        DOM.dropdown.addEventListener('click', (e) => {
            const assetEl = e.target.closest('.asset-option');
            if (assetEl) {
                appState.setState({ selectedAsset: AssetRepository.getById(assetEl.dataset.id), currentYear: SystemConfig.EPOCH_END });
                this.hideAndClear();
                return;
            }
            
            const actionBtn = e.target.closest('[data-action]');
            if (actionBtn && actionBtn.dataset.action === 'easter-egg') {
                this.hideAndClear();
                document.dispatchEvent(new CustomEvent('CycleEye:TriggerEasterEgg'));
            }
        });

        // Input event with built-in debounce
        DOM.search.addEventListener('input', (e) => {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = setTimeout(() => this.processQuery(e.target.value), 200);
        });

        // Focus event triggers evaluation of current input
        DOM.search.addEventListener('focus', (e) => {
            this.processQuery(e.target.value);
        });

        // Click outside to close
        document.addEventListener('click', (e) => {
            if (!DOM.searchContainer.contains(e.target)) {
                this.hideAndClear(false);
            }
        });
    },

    processQuery(rawQuery) {
        const query = (rawQuery || "").trim();
        
        if (!query) {
            this.hideAndClear(true);
            return;
        }

        const results = AssetRepository.search(query);
        this.renderResults(results);
    },

    renderResults(results) {
        if (results.length === 0) {
            DOM.dropdown.innerHTML = `
                <div class="p-5 flex flex-col items-center gap-4 text-center">
                    <span class="text-[11px] text-white/50 leading-relaxed">本程序受限于本地数据库，未接搜索和第三方API<br/>暂无您搜索的资产</span>
                    <button data-action="easter-egg" class="px-4 py-1.5 rounded bg-white/5 border border-white/10 text-white/60 hover:text-neonGreen hover:border-neonGreen/40 hover:bg-neonGreen/10 hover:shadow-[0_0_15px_rgba(0,230,118,0.15)] transition-all font-mono text-[10px] tracking-[0.1em] uppercase">
                        我就是要看
                    </button>
                </div>
            `;
            DOM.dropdown.classList.remove('hidden');
            return;
        }

        // Group results
        const grouped = results.reduce((acc, a) => { 
            acc[a.category] = acc[a.category] || []; 
            acc[a.category].push(a); 
            return acc; 
        }, {});

        // Batch DOM updates
        let html = '';
        for (const [catCode, assets] of Object.entries(grouped)) {
            html += `<div class="bg-black/80 px-4 py-2 text-[9px] text-white/30 uppercase tracking-[0.2em] font-bold sticky top-0 backdrop-blur-md z-10">${CATEGORIES[catCode] || catCode}</div>`;
            for (let i = 0; i < assets.length; i++) {
                const asset = assets[i];
                html += `
                    <div class="px-4 py-3 hover:bg-white/10 cursor-pointer transition-colors border-b border-white/5 last:border-0 asset-option group" data-id="${asset.id}">
                        <div class="flex justify-between items-center">
                            <span class="font-medium text-white/80 group-hover:text-white text-sm transition-colors">${asset.name}</span>
                            <span class="text-[10px] font-mono text-white/40 bg-white/5 px-2 py-1 rounded">${asset.code}</span>
                        </div>
                    </div>`;
            }
        }
        
        DOM.dropdown.innerHTML = html;
        DOM.dropdown.classList.remove('hidden');
    },

    hideAndClear(clearDOM = true) {
        DOM.dropdown.classList.add('hidden');
        if (clearDOM) {
            DOM.dropdown.innerHTML = ''; // Reclaim memory and clear stale options
        }
    }
};

// --- 6. EASTER EGG SYSTEM (Decoupled Lazy-Loaded Singleton) ---
const EasterEggSystem = {
    instance: null,
    
    init() {
        document.addEventListener('CycleEye:TriggerEasterEgg', () => this.show());
    },

    show() {
        if (!this.instance) {
            this.instance = this.createDOM();
            document.body.appendChild(this.instance);
        }
        
        // Force reflow for smooth opacity transition
        this.instance.classList.remove('hidden');
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                this.instance.classList.remove('opacity-0');
                this.instance.classList.add('opacity-100');
            });
        });
    },

    close() {
        if (!this.instance) return;
        this.instance.classList.remove('opacity-100');
        this.instance.classList.add('opacity-0');
        setTimeout(() => {
            this.instance.classList.add('hidden');
        }, 300); // Matches transition duration
    },

    createDOM() {
        const modal = document.createElement('div');
        modal.className = "fixed inset-0 z-[100] hidden opacity-0 transition-opacity duration-300 flex items-center justify-center p-4 backdrop-blur-md";
        
        modal.innerHTML = `
            <div class="absolute inset-0 bg-black/60 cursor-pointer" id="easter-egg-backdrop"></div>
            <div class="relative bg-[#151A23] border border-neonGreen/30 shadow-[0_0_40px_rgba(0,230,118,0.1)] rounded-2xl p-8 max-w-sm w-full flex flex-col items-center gap-6">
                <button class="absolute top-4 right-4 text-white/30 hover:text-white transition-colors p-1" id="btn-close-easter-egg">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>
                <div class="text-neonGreen text-sm font-mono tracking-[0.2em] uppercase text-center glow-text mt-2">
                    [ SYSTEM OVERRIDE ]
                </div>
                <p class="text-[14px] text-white/80 leading-relaxed text-center font-light px-4">
                    如执意检索，请联系开发者<span class="text-neonGreen font-bold mx-1 glow-text">V他50（RMB）</span>，<br/>以做赞助开通API～
                </p>
            </div>
        `;

        modal.querySelector('#easter-egg-backdrop').addEventListener('click', () => this.close());
        modal.querySelector('#btn-close-easter-egg').addEventListener('click', () => this.close());

        return modal;
    }
};

// --- CHART JS SETUP ---
Chart.defaults.color = 'rgba(255, 255, 255, 0.4)';
Chart.defaults.font.family = "'JetBrains Mono', monospace";
let chartInstance = null;

const crosshairPlugin = {
    id: 'crosshair',
    afterDraw: chart => {
        const yearIndex = appState.state.currentYear - SystemConfig.EPOCH_START;
        const meta = chart.getDatasetMeta(0);
        if (meta.data[yearIndex]) {
            const x = meta.data[yearIndex].x;
            const topY = chart.scales.y.top;
            const bottomY = chart.scales.y.bottom;
            const ctx = chart.ctx;
            
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x, topY);
            ctx.lineTo(x, bottomY);
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.setLineDash([5, 5]);
            ctx.stroke();
            
            // Draw active point ring
            const y = meta.data[yearIndex].y;
            ctx.beginPath();
            ctx.arc(x, y, 6, 0, 2 * Math.PI);
            ctx.fillStyle = '#151A23';
            ctx.fill();
            ctx.lineWidth = 2;
            // Use final color for the ring
            let ringColor = '#fff';
            if (typeof chart.data.datasets[0].segment.borderColor === 'function') {
                try {
                    ringColor = chart.data.datasets[0].segment.borderColor({p0DataIndex: Math.max(0, yearIndex - 1)});
                } catch(e) {}
            }
            ctx.strokeStyle = ringColor;
            ctx.stroke();
            ctx.restore();
        }
    }
};

function renderChart(asset, principal) {
    const assetData = Engine.calculateSeries(principal, asset);
    const cashData = Array(SystemConfig.TOTAL_YEARS).fill(principal);
    const labels = SystemConfig.YEARS_ARRAY;

    if (chartInstance) {
        chartInstance.data.datasets[0].data = assetData;
        chartInstance.data.datasets[1].data = cashData;
        chartInstance.update();
        return;
    }

    const ctx = document.getElementById('mainChart').getContext('2d');
    
    chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Asset Value',
                    data: assetData,
                    borderWidth: 3,
                    pointRadius: 0,
                    pointHoverRadius: 0, // Handled by custom plugin
                    fill: {
                        target: 'origin',
                        above: 'rgba(255, 255, 255, 0.02)'
                    },
                    tension: 0.2,
                    segment: {
                        borderColor: ctx => {
                            const year = SystemConfig.EPOCH_START + ctx.p0DataIndex;
                            if (year < asset.ipoYear) return '#78909C'; // Waiting state (Grey)
                            // If asset value > principal, Green. Else Red.
                            const nextVal = assetData[ctx.p0DataIndex + 1];
                            return nextVal >= principal ? '#00E676' : '#FF1744';
                        }
                    }
                },
                {
                    label: 'Cash Baseline',
                    data: cashData,
                    borderColor: 'rgba(255, 255, 255, 0.15)',
                    borderWidth: 1,
                    borderDash: [5, 5],
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    fill: false,
                    tension: 0
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: { enabled: false } // Hide native tooltip
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)', drawBorder: false },
                    ticks: { display: false } // We use custom slider ticks
                },
                y: { display: false }
            },
            onHover: (e, activeElements) => {
                if (activeElements.length > 0) {
                    const year = SystemConfig.EPOCH_START + activeElements[0].index;
                    if (appState.state.currentYear !== year) {
                        appState.setState({ currentYear: year });
                    }
                }
            }
        },
        plugins: [crosshairPlugin]
    });
}

// --- SYSTEM INITIALIZATION ---
ModalSystem.init();
SearchController.init();
EasterEggSystem.init();
DOM.principal.addEventListener('input', (e) => appState.setState({ principal: parseFloat(e.target.value) || 0 }));
DOM.timeline.addEventListener('input', (e) => appState.setState({ currentYear: parseInt(e.target.value) }));

// --- MAIN REACTIVITY LOOP ---
appState.subscribe((state) => {
    const { principal, selectedAsset, currentYear } = state;
    
    // Sync UI inputs
    if (DOM.principal.value != principal && document.activeElement !== DOM.principal) DOM.principal.value = principal;
    if (DOM.timeline.value != currentYear) DOM.timeline.value = currentYear;
    DOM.search.value = selectedAsset.name;

    // Render Chart
    renderChart(selectedAsset, principal);
    if (chartInstance) chartInstance.update(); // Trigger crosshair repaint

    // Update Dashboards
    DOM.chartYear.innerText = currentYear;
    DOM.displayYear.innerText = currentYear;
    DOM.assetCode.innerText = selectedAsset.code;

    const metrics = Engine.calculateMetricsAtYear(principal, selectedAsset, currentYear);
    
    DOM.finalValue.innerText = Engine.formatMoney(metrics.total);
    
    let themeColor, glowColor;
    if (metrics.isWaiting) {
        themeColor = '#78909C'; // Grey
        glowColor = 'rgba(255,255,255,0.02)';
        DOM.roi.innerText = `0.00%`;
        DOM.cagr.innerText = `0.00%`;
        DOM.roi.title = `0.00%`;
        DOM.cagr.title = `0.00%`;
    } else {
        const isProfit = metrics.roi >= 0;
        const sign = isProfit ? '+' : '';
        themeColor = isProfit ? '#00E676' : '#FF1744';
        glowColor = isProfit ? 'rgba(0,230,118,0.05)' : 'rgba(255,23,68,0.05)';
        
        const formattedRoi = Engine.formatPercent(metrics.roi);
        const formattedCagr = Engine.formatPercent(metrics.cagr);
        
        DOM.roi.innerText = `${sign}${formattedRoi}%`;
        DOM.roi.title = `${sign}${formattedRoi}%`;
        DOM.cagr.innerText = `${sign}${formattedCagr}%`;
        DOM.cagr.title = `${sign}${formattedCagr}%`;
    }

    // Apply Theme Colors dynamically
    DOM.finalValue.style.color = themeColor;
    DOM.finalValue.style.textShadow = `0 0 20px ${themeColor}60`;
    DOM.roi.style.color = themeColor;
    DOM.cagr.style.color = themeColor;
    DOM.statusDot.style.backgroundColor = themeColor;
    DOM.statusDot.style.boxShadow = `0 0 10px ${themeColor}`;
    DOM.globalGlow.style.background = `radial-gradient(circle at 50% 50%, ${glowColor} 0%, #0B0F19 100%)`;

    // Narratives & Events
    DOM.narrative.innerText = selectedAsset.narrative;
    
    if (metrics.isWaiting) {
        const pastGlobalEvents = Object.entries(GLOBAL_EVENTS || {})
            .filter(([year, text]) => parseInt(year) <= currentYear)
            .sort((a, b) => b[0] - a[0]);
        
        if (pastGlobalEvents.length > 0) {
            const latestYear = pastGlobalEvents[0][0];
            const latestText = pastGlobalEvents[0][1];
            runTypewriter(`[${latestYear}] ${latestText} (您手握现金，静待资产诞生...)`);
        } else {
            runTypewriter(`[${currentYear}] 该资产在这个时代还未诞生。您手握现金，在历史的长河中静静等待它的降临...`);
        }
    } else {
        // Find most recent event up to current year
        const pastEvents = Object.entries(selectedAsset.events || {})
            .filter(([year, text]) => parseInt(year) <= currentYear)
            .sort((a, b) => b[0] - a[0]); // Most recent first
        
        if (pastEvents.length > 0) {
            const latestEventYear = pastEvents[0][0];
            const latestEventText = pastEvents[0][1];
            runTypewriter(`[${latestEventYear}] ${latestEventText}`);
        } else {
            runTypewriter(`[${currentYear}] 资产平稳运行，在时间中静静发酵...`);
        }
    }
});