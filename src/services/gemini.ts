import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface StockAnalysis {
  companyName: string;
  ticker: string;
  overview: string;
  financials: {
    performance: string;
    growthTrend: string;
    futureDrivers: string;
  };
  currentPrice: string;
  trendPrediction: {
    direction: '看涨' | '看跌' | '震荡';
    reasoning: string;
  };
  recentNews: {
    title: string;
    summary: string;
    source: string;
    date: string;
    url: string;
    impactAnalysis: string;
    sentiment: '利好' | '利空' | '中性';
  }[];
  relatedCompanies: {
    name: string;
    ticker: string;
    relation: string;
    status: string;
    price: string;
  }[];
}

export async function analyzeStock(ticker: string): Promise<StockAnalysis> {
  const prompt = `你是一个专业的金融分析师AI。用户需要分析股票代码：${ticker}。
你必须使用 Google Search 工具来查找最新的新闻、相关公司和市场情绪。
请**只**返回一个有效的 JSON 对象，放在 \`\`\`json ... \`\`\` markdown 块中。
JSON 必须严格遵循以下结构，并且**所有内容必须是中文**：
{
  "companyName": "公司全称",
  "ticker": "股票代码",
  "overview": "简短的公司概况",
  "financials": {
    "performance": "近期财务业绩表现摘要（如营收、利润、财报亮点等）",
    "growthTrend": "当前的业务增长或衰退趋势分析",
    "futureDrivers": "未来的核心增长点或潜在催化剂"
  },
  "currentPrice": "最新大致价格（如果有），否则填 '暂无数据'",
  "trendPrediction": {
    "direction": "看涨" | "看跌" | "震荡",
    "reasoning": "基于近期新闻的趋势预测理由"
  },
  "recentNews": [
    {
      "title": "新闻标题",
      "summary": "简短摘要",
      "source": "新闻来源",
      "date": "日期或相对时间",
      "url": "新闻的真实有效URL。如果无法获取确切的真实URL，请返回Google新闻搜索链接：https://news.google.com/search?q=新闻标题",
      "impactAnalysis": "分析该新闻对该股票可能产生的影响，并给出输入预测分析",
      "sentiment": "利好" | "利空" | "中性"
    }
  ],
  "relatedCompanies": [
    {
      "name": "公司名称",
      "ticker": "股票代码",
      "relation": "竞争对手 / 供应商 / 合作伙伴等",
      "status": "该公司的简短现状",
      "price": "最新大致价格（如果有），否则填 '暂无数据'"
    }
  ]
}`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      temperature: 0.2,
    },
  });

  const text = response.text || '';
  
  // Extract JSON block
  const jsonMatch = text.match(/```json\n([\s\S]*?)\n```/);
  if (jsonMatch && jsonMatch[1]) {
    try {
      return JSON.parse(jsonMatch[1]) as StockAnalysis;
    } catch (e) {
      console.error("Failed to parse JSON from Gemini", e);
      throw new Error("Failed to parse analysis results.");
    }
  } else {
    // Try parsing the whole text just in case
    try {
      const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
      return JSON.parse(cleaned) as StockAnalysis;
    } catch (e) {
      console.error("Failed to find JSON block in Gemini response", text);
      throw new Error("Failed to extract analysis results.");
    }
  }
}
