import { useState, type FormEvent } from 'react';
import { Search, TrendingUp, TrendingDown, Minus, Activity, Newspaper, Building2, AlertCircle, Loader2, ExternalLink, Plus, Zap, PieChart, Rocket } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { analyzeStock, StockAnalysis } from './services/gemini';
import { BarChart, Bar, ResponsiveContainer, YAxis, Tooltip, XAxis, CartesianGrid } from 'recharts';
import { cn } from './utils/cn';
import NetworkGraph from './components/NetworkGraph';

// Generate OHLC data for the candlestick chart
const generateChartData = (trend: '看涨' | '看跌' | '震荡', currentPriceStr: string) => {
  let base = parseFloat(currentPriceStr.replace(/[^0-9.]/g, '')) || 100;
  if (base < 10) base = 100;

  const data = [];
  let current = base * 0.95; 
  
  const now = new Date();
  now.setHours(now.getHours() - 20);

  for (let i = 0; i < 20; i++) {
    const volatility = current * 0.015; 
    const open = current;
    
    let close;
    if (trend === '看涨') close = open + (Math.random() * volatility * 2 - volatility * 0.5);
    else if (trend === '看跌') close = open + (Math.random() * volatility * 2 - volatility * 1.5);
    else close = open + (Math.random() * volatility * 2 - volatility);

    const high = Math.max(open, close) + Math.random() * volatility;
    const low = Math.min(open, close) - Math.random() * volatility;
    
    const time = new Date(now.getTime() + i * 60 * 60 * 1000); 
    
    data.push({
      time: time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      range: [Number(low.toFixed(2)), Number(high.toFixed(2))]
    });
    
    current = close;
  }
  return data;
};

// Custom Candlestick Shape for Recharts
const Candlestick = (props: any) => {
  const { x, y, width, height } = props;
  
  const dataObj = props.payload;
  
  const validY = typeof y === 'number' && !isNaN(y) ? y : 0;
  const validHeight = typeof height === 'number' && !isNaN(height) ? Math.max(height, 0) : 0;
  
  if (!dataObj || dataObj.open === undefined) {
    return null;
  }
  
  const { open, close, high, low } = dataObj;
  
  const isGrowing = close > open;
  const color = isGrowing ? '#22c55e' : '#ef4444'; 
  
  const ratio = validHeight / Math.max(high - low, 0.001);
  const openY = validY + (high - open) * ratio;
  const closeY = validY + (high - close) * ratio;
  
  const bodyTop = Math.min(openY, closeY);
  const bodyHeight = Math.max(Math.abs(openY - closeY), 2);
  
  return (
    <g>
      <line x1={x + width / 2} y1={validY} x2={x + width / 2} y2={validY + validHeight} stroke={color} strokeWidth={2} />
      <rect x={x + width * 0.1} y={bodyTop} width={width * 0.8} height={bodyHeight} fill={color} rx={2} />
    </g>
  );
};

// Custom Tooltip matching the purple badge style
const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const diff = data.close - data.open;
    const pct = (diff / data.open) * 100;
    const isPositive = diff >= 0;
    return (
      <div className="flex flex-col items-center -mt-16 z-50">
        <div className="bg-[#7c3aed] text-white px-3 py-1 rounded-xl text-sm font-semibold mb-2 shadow-lg relative">
          {isPositive ? '+' : ''}{pct.toFixed(2)}%
          <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#7c3aed] rotate-45"></div>
        </div>
        <div className="bg-[#1e1e24] border border-neutral-800 p-3 rounded-xl shadow-xl">
          <p className="text-neutral-400 text-xs mb-2">{label}</p>
          <div className="flex gap-4">
            <div>
              <p className="text-neutral-500 text-xs">开盘</p>
              <p className="text-white font-mono text-sm">${data.open}</p>
            </div>
            <div>
              <p className="text-neutral-500 text-xs">收盘</p>
              <p className="text-white font-mono text-sm">${data.close}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export default function App() {
  const [ticker, setTicker] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<StockAnalysis | null>(null);
  const [chartData, setChartData] = useState<any[]>([]);

  // Graph State
  const [graphNodes, setGraphNodes] = useState<any[]>([]);
  const [graphLinks, setGraphLinks] = useState<any[]>([]);
  const [expandingNode, setExpandingNode] = useState<string | null>(null);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticker.trim()) return;

    setLoading(true);
    setError(null);
    setData(null);
    setGraphNodes([]);
    setGraphLinks([]);

    try {
      const result = await analyzeStock(ticker.toUpperCase());
      setData(result);
      setChartData(generateChartData(result.trendPrediction.direction, result.currentPrice));
      
      // Initialize Graph
      setGraphNodes([
        { id: result.ticker, name: result.companyName, price: result.currentPrice, isMain: true, expanded: true },
        ...result.relatedCompanies.map(c => ({
          id: c.ticker, name: c.name, price: c.price, isMain: false, expanded: false
        }))
      ]);
      setGraphLinks(result.relatedCompanies.map(c => ({
        source: result.ticker, target: c.ticker, label: c.relation
      })));

    } catch (err: any) {
      setError(err.message || '获取数据时发生错误。');
    } finally {
      setLoading(false);
    }
  };

  const handleExpandNode = async (nodeTicker: string) => {
    if (expandingNode) return;
    setExpandingNode(nodeTicker);
    try {
      const result = await analyzeStock(nodeTicker);
      
      setGraphNodes(prev => {
        const existingIds = new Set(prev.map(n => n.id));
        const newNodes = result.relatedCompanies
          .filter(c => !existingIds.has(c.ticker))
          .map(c => ({ id: c.ticker, name: c.name, price: c.price, isMain: false, expanded: false }));

        return [
          ...prev.map(n => n.id === nodeTicker ? { ...n, expanded: true, price: result.currentPrice } : n),
          ...newNodes
        ];
      });

      setGraphLinks(prev => {
        const existingLinks = new Set(prev.map(l => `${l.source}-${l.target}`));
        const newLinks = result.relatedCompanies
          .filter(c => !existingLinks.has(`${nodeTicker}-${c.ticker}`) && !existingLinks.has(`${c.ticker}-${nodeTicker}`))
          .map(c => ({ source: nodeTicker, target: c.ticker, label: c.relation }));
        return [...prev, ...newLinks];
      });
    } catch (err) {
      console.error("Failed to expand node", err);
    } finally {
      setExpandingNode(null);
    }
  };

  const minPrice = chartData.length > 0 ? Math.min(...chartData.map(d => d.low)) : 0;
  const maxPrice = chartData.length > 0 ? Math.max(...chartData.map(d => d.high)) : 100;
  const yDomain = [Math.floor(minPrice * 0.99), Math.ceil(maxPrice * 1.01)];

  const handleNewsClick = (news: any) => {
    let url = news.url;
    if (!url || url.includes('example.com') || url === 'N/A') {
      url = `https://news.google.com/search?q=${encodeURIComponent(news.title)}`;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 selection:bg-emerald-500/30 font-sans p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header & Search */}
        <motion.div 
          initial={{ y: '40vh' }}
          animate={{ y: data || loading || error ? 0 : '30vh' }}
          transition={{ type: 'spring', bounce: 0, duration: 0.7 }}
          className="flex flex-col items-center w-full max-w-2xl mx-auto"
        >
          <div className="flex items-center gap-3 mb-8">
            <div className="p-3 bg-neutral-900 rounded-2xl border border-neutral-800 shadow-xl">
              <Activity className="w-8 h-8 text-emerald-400" />
            </div>
            <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-white">
              AI 股票洞察 <span className="text-neutral-500">Pro</span>
            </h1>
          </div>

          <form onSubmit={handleSearch} className="w-full relative group">
            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
              <Search className="w-5 h-5 text-neutral-500 group-focus-within:text-emerald-400 transition-colors" />
            </div>
            <input
              type="text"
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              placeholder="输入股票代码 (例如: AAPL, TSLA, BABA)..."
              className="w-full bg-neutral-900/50 border border-neutral-800 focus:border-emerald-500/50 focus:ring-4 focus:ring-emerald-500/10 rounded-2xl py-4 pl-12 pr-4 text-lg text-white placeholder:text-neutral-600 outline-none transition-all shadow-lg backdrop-blur-sm uppercase"
            />
            <button 
              type="submit"
              disabled={loading || !ticker.trim()}
              className="absolute inset-y-2 right-2 px-6 bg-white text-black font-medium rounded-xl hover:bg-neutral-200 disabled:opacity-50 disabled:hover:bg-white transition-colors"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : '分析'}
            </button>
          </form>
        </motion.div>

        {/* Error State */}
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-start gap-3 text-red-400 max-w-2xl mx-auto"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <p>{error}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dashboard */}
        <AnimatePresence mode="wait">
          {data && !loading && (
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.5 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-6"
            >
              {/* Left Column: Overview & Trend */}
              <div className="lg:col-span-1 space-y-6">
                {/* Price & Trend Card (Candlestick) */}
                <div className="bg-[#13131a] border border-neutral-800 rounded-[2rem] p-6 shadow-2xl">
                  <div className="flex justify-between items-start mb-8">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-neutral-800 flex items-center justify-center text-white font-bold">
                        {data.ticker.charAt(0)}
                      </div>
                      <div>
                        <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
                          {data.currentPrice}
                        </h2>
                        <p className="text-neutral-400 text-sm mt-0.5">{data.ticker} · Last month</p>
                      </div>
                    </div>
                    <button className="w-10 h-10 rounded-full bg-neutral-800/50 hover:bg-neutral-700 flex items-center justify-center text-neutral-300 transition-colors">
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="h-48 w-full mb-6 relative">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 20, right: 0, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#262626" />
                        <XAxis 
                          dataKey="time" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#737373', fontSize: 11 }} 
                          dy={10} 
                          minTickGap={20}
                        />
                        <YAxis 
                          orientation="right" 
                          domain={yDomain} 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#737373', fontSize: 11 }} 
                          tickFormatter={(val) => `$${val.toFixed(0)}`} 
                          dx={10} 
                        />
                        <Tooltip 
                          content={<CustomTooltip />} 
                          cursor={{ fill: '#262626', opacity: 0.3 }} 
                        />
                        <Bar dataKey="range" shape={<Candlestick />} isAnimationActive={true} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className={cn(
                    "p-4 rounded-2xl border",
                    data.trendPrediction.direction === '看涨' ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
                    data.trendPrediction.direction === '看跌' ? "bg-red-500/10 border-red-500/20 text-red-400" :
                    "bg-neutral-800/50 border-neutral-700 text-neutral-300"
                  )}>
                    <div className="flex items-center gap-2 mb-2 font-semibold">
                      {data.trendPrediction.direction === '看涨' && <TrendingUp className="w-5 h-5" />}
                      {data.trendPrediction.direction === '看跌' && <TrendingDown className="w-5 h-5" />}
                      {data.trendPrediction.direction === '震荡' && <Minus className="w-5 h-5" />}
                      预测趋势: {data.trendPrediction.direction}
                    </div>
                    <p className="text-sm opacity-90 leading-relaxed">
                      {data.trendPrediction.reasoning}
                    </p>
                  </div>
                </div>

                {/* Financials & Growth Card */}
                <div className="bg-neutral-900/40 border border-neutral-800 rounded-3xl p-6 backdrop-blur-md">
                  <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-6 flex items-center gap-2">
                    <PieChart className="w-4 h-4" />
                    业绩与增长分析
                  </h3>
                  <div className="space-y-5">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-medium text-emerald-400 mb-1.5">
                        <Activity className="w-4 h-4" />
                        近期业绩表现
                      </div>
                      <p className="text-neutral-300 text-sm leading-relaxed">
                        {data.financials?.performance || '暂无详细业绩数据'}
                      </p>
                    </div>
                    <div className="w-full h-px bg-neutral-800/50"></div>
                    <div>
                      <div className="flex items-center gap-2 text-sm font-medium text-blue-400 mb-1.5">
                        <TrendingUp className="w-4 h-4" />
                        业务增长趋势
                      </div>
                      <p className="text-neutral-300 text-sm leading-relaxed">
                        {data.financials?.growthTrend || '暂无增长趋势数据'}
                      </p>
                    </div>
                    <div className="w-full h-px bg-neutral-800/50"></div>
                    <div>
                      <div className="flex items-center gap-2 text-sm font-medium text-purple-400 mb-1.5">
                        <Rocket className="w-4 h-4" />
                        未来核心增长点
                      </div>
                      <p className="text-neutral-300 text-sm leading-relaxed">
                        {data.financials?.futureDrivers || '暂无未来增长点数据'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Overview Card */}
                <div className="bg-neutral-900/40 border border-neutral-800 rounded-3xl p-6 backdrop-blur-md">
                  <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Building2 className="w-4 h-4" />
                    公司概况
                  </h3>
                  <p className="text-neutral-300 leading-relaxed text-sm">
                    {data.overview}
                  </p>
                </div>
              </div>

              {/* Right Column: News & Competitors */}
              <div className="lg:col-span-2 space-y-6">
                {/* News Section */}
                <div className="bg-neutral-900/40 border border-neutral-800 rounded-3xl p-6 backdrop-blur-md">
                  <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-6 flex items-center gap-2">
                    <Newspaper className="w-4 h-4" />
                    最新市场动态与预测分析
                  </h3>
                  <div className="space-y-4">
                    {data.recentNews.map((news, idx) => (
                      <div 
                        key={idx} 
                        className="block group p-5 rounded-2xl bg-neutral-800/20 hover:bg-neutral-800/50 border border-neutral-800/50 hover:border-neutral-700/50 transition-colors"
                      >
                        <div className="flex justify-between items-start gap-4 mb-3">
                          <h4 
                            onClick={() => handleNewsClick(news)}
                            className="font-medium text-white group-hover:text-emerald-400 transition-colors leading-snug flex items-center gap-2 cursor-pointer"
                          >
                            {news.title}
                            <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </h4>
                          <span className={cn(
                            "text-xs font-semibold px-2.5 py-1 rounded-md shrink-0 border",
                            news.sentiment === '利好' ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" :
                            news.sentiment === '利空' ? "bg-red-500/10 text-red-400 border-red-500/20" :
                            "bg-neutral-700/30 text-neutral-300 border-neutral-600/30"
                          )}>
                            {news.sentiment}
                          </span>
                        </div>
                        <p className="text-sm text-neutral-400 mb-4">
                          {news.summary}
                        </p>
                        
                        {/* Impact Analysis Block */}
                        <div className="bg-neutral-900/60 rounded-xl p-4 border border-neutral-800/50 mb-3">
                          <div className="flex items-center gap-2 text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-2">
                            <Zap className="w-3.5 h-3.5 text-amber-400" />
                            影响与预测分析
                          </div>
                          <p className="text-sm text-neutral-300 leading-relaxed">
                            {news.impactAnalysis}
                          </p>
                        </div>

                        <div className="flex justify-between items-center text-xs font-medium text-neutral-500 uppercase tracking-wider">
                          <span>来源: {news.source}</span>
                          <span className="font-mono bg-neutral-900 px-2 py-1 rounded-md">{news.date}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Related Companies Section (Network Graph) */}
                <div className="bg-neutral-900/40 border border-neutral-800 rounded-3xl p-6 backdrop-blur-md">
                  <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wider mb-6 flex items-center gap-2">
                    <Activity className="w-4 h-4" />
                    关联企业与竞争对手图谱
                  </h3>
                  <NetworkGraph 
                    nodes={graphNodes}
                    links={graphLinks}
                    onNodeClick={handleExpandNode}
                    expandingNode={expandingNode}
                  />
                </div>
              </div>

            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}
