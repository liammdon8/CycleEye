// --- 1. CORE ENGINE & STATE MANAGEMENT ---
// 决定论随机种子引擎 (Deterministic Seeded PRNG)
function getSeededRandom(seedStr) {
    let h = 0xdeadbeef;
    for(let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 2654435761);
    return function() {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        return ((h ^= h >>> 16) >>> 0) / 4294967296;
    }
}

const AssetRepository = {
    getAll() { return MASTER_CATALOG.filter(a => DETAILED_DB[a.id]); },
    getById(id) {
        const meta = MASTER_CATALOG.find(m => m.id === id);
        return meta ? this.hydrate(meta) : null;
    },
    search(query) {
        const q = query.toLowerCase().trim();
        if (!q) return [];
        const localResults = MASTER_CATALOG.filter(asset => 
            DETAILED_DB[asset.id] && (asset.name.toLowerCase().includes(q) || asset.code.toLowerCase().includes(q))
        );
        return localResults.map(m => this.hydrate(m));
    },
    // Lazy Hydration 机制：根据元数据组装详情，缺失时序则基于 Hash 决定论生成
    hydrate(meta) {
        if (DETAILED_DB[meta.id]) {
            // 若存在详细数据，进行数据融合 (此处兼容旧版的不完整时间序列插值补全)
            const detailed = DETAILED_DB[meta.id];
            let fullTimeline = {};
            let lastP = detailed.timeline[Object.keys(detailed.timeline)[0]];
            for(let y = SystemConfig.EPOCH_START; y <= SystemConfig.EPOCH_END; y++) {
                if (y >= meta.ipoYear) {
                    if (detailed.timeline[y] !== undefined) lastP = detailed.timeline[y];
                    fullTimeline[y] = lastP;
                }
            }
            return { ...meta, ...detailed, timeline: fullTimeline };
        }
        
        // Deterministic Mock: 基于标的 ID 生成一条确定的历史曲线
        const rand = getSeededRandom(meta.id);
        const basePrice = rand() * 100 + 10;
        let mockTimeline = {};
        let current = basePrice;
        for(let y = SystemConfig.EPOCH_START; y <= SystemConfig.EPOCH_END; y++) {
            if (y >= meta.ipoYear) mockTimeline[y] = parseFloat(current.toFixed(2));
            const shock = rand();
            if (y === 2008) current *= (1 - (shock * 0.4 + 0.1));
            else if (y === 2015) current *= (1 + (shock * 0.5 + 0.1));
            else if (y === 2020) current *= (1 - 0.2);
            else current *= (1 + (rand() * 0.35 - 0.15));
        }
        return {
            ...meta,
            narrative: `[系统未收录核心时序数据] 已通过决定论引擎 (Deterministic Mock Engine) 提取 [${meta.code}] 的资产特征哈希，并生成固定演化轨道。这是一次平行的时空推演。`,
            timeline: mockTimeline,
            events: {
                [meta.ipoYear]: `【创世启动】标的以 ￥${basePrice.toFixed(2)} 的价格锚点接入周期之眼。`,
                2008: "受全球周期震荡波及，资产价值发生剧烈重估。",
                [SystemConfig.EPOCH_END]: "演化推演结束，锁定至当前物理时间。"
            }
        };
    }
};

// --- 2. ENGINE MATH ---
const Engine = {
    formatMoney: (amount) => new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 }).format(amount),
    formatPercent: (val) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val),
    getPriceAtYear: (asset, targetYear) => {
        if (targetYear < asset.ipoYear) return null;
        let p = asset.timeline[targetYear];
        if (p !== undefined) return p;
        for (let y = targetYear - 1; y >= asset.ipoYear; y--) {
            if (asset.timeline[y] !== undefined) return asset.timeline[y];
        }
        return asset.timeline[asset.ipoYear];
    },
    calculateSeries(principal, asset) {
        return SystemConfig.YEARS_ARRAY.map(y => {
            if (y < asset.ipoYear) return principal;
            const startValue = this.getPriceAtYear(asset, asset.ipoYear);
            const currentValue = this.getPriceAtYear(asset, y);
            return principal * (currentValue / startValue);
        });
    },
    calculateMetricsAtYear(principal, asset, year) {
        if (year < asset.ipoYear) return { total: principal, roi: 0, cagr: 0, isWaiting: true };
        const startValue = this.getPriceAtYear(asset, asset.ipoYear);
        const currentValue = this.getPriceAtYear(asset, year);
        const multiplier = currentValue / startValue;
        const years = year - asset.ipoYear;
        return { 
            total: principal * multiplier, 
            roi: (multiplier - 1) * 100, 
            cagr: years > 0 && multiplier > 0 ? (Math.pow(multiplier, 1 / years) - 1) * 100 : (multiplier - 1) * 100,
            isWaiting: false 
        };
    }
};

// --- 3. STATE MANAGER ---
class Store {
    constructor() {
        this.state = { principal: 100000, selectedAsset: AssetRepository.getById("bitcoin"), currentYear: SystemConfig.EPOCH_END };
        this.listeners = [];
    }
    subscribe(listener) { this.listeners.push(listener); listener(this.state); }
    setState(partial) { this.state = { ...this.state, ...partial }; this.notify(); }
    notify() { this.listeners.forEach(l => l(this.state)); }
}

const appState = new Store();