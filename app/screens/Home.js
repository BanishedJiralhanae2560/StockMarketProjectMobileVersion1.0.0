import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { Alert, Dimensions, FlatList, Modal, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import Icon from 'react-native-vector-icons/FontAwesome';

const screenWidth = Dimensions.get("window").width;
const POLYGON_API_KEY = 'CR217__olohp7Kc0qabokhzhK8pnqr7S';

export default function App() {
  const [ticker, setTicker] = useState('AAPL');
  const [data, setData] = useState(null);
  const [bookmarks, setBookmarks] = useState([]);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showBookmarksModal, setShowBookmarksModal] = useState(false);
  const webviewRef = useRef(null);

  useEffect(() => {
    loadBookmarks();
    fetchStockData(ticker);
  }, []);

  useEffect(() => {
    setIsBookmarked(bookmarks.some(b => b.ticker === ticker.toUpperCase()));
  }, [bookmarks, ticker]);

  async function loadBookmarks() {
    try {
      const raw = await AsyncStorage.getItem('stockBookmarks');
      if (raw) setBookmarks(JSON.parse(raw));
    } catch (e) {
      console.warn('Failed loading bookmarks', e);
    }
  }

  async function saveBookmarks(next) {
    try {
      await AsyncStorage.setItem('stockBookmarks', JSON.stringify(next));
      setBookmarks(next);
    } catch (e) {
      console.warn('Failed saving bookmarks', e);
    }
  }

  async function toggleBookmark() {
    const t = ticker.trim().toUpperCase();
    if (!t) return;
    const existingIndex = bookmarks.findIndex(b => b.ticker === t);
    if (existingIndex >= 0) {
      const next = [...bookmarks];
      next.splice(existingIndex, 1);
      await saveBookmarks(next);
    } else {
      const next = [{ ticker: t, name: data?.stock_name || t }, ...bookmarks];
      await saveBookmarks(next);
    }
  }

  async function fetchStockData(symbol) {
    const t = symbol.trim().toUpperCase();
    if (!t) return;
    setLoading(true);
    try {
      const base = 'https://api.polygon.io/v2';

      const aggResp = await fetch(`${base}/aggs/ticker/${t}/prev?adjusted=true&apiKey=${POLYGON_API_KEY}`);
      const aggJson = await aggResp.json();
      if (aggJson.error) throw new Error(aggJson.error);
      const agg = aggJson.results && aggJson.results[0];

      const historicalResp = await fetch(`${base}/aggs/ticker/${t}/range/1/day/2023-01-01/2023-12-31?adjusted=true&sort=asc&limit=120&apiKey=${POLYGON_API_KEY}`);
      const historicalJson = await historicalResp.json();
      const historicalPrices = historicalJson.results || [];

      const finResp = await fetch(`https://api.polygon.io/vX/reference/financials?ticker=${t}&timeframe=quarterly&limit=4&apiKey=${POLYGON_API_KEY}`);
      const finJson = await finResp.json();
      const financial_results = finJson.results || [];

      const quarterly_data = financial_results.map(q => {
        const financials = q.financials || {};
        const income = financials.income_statement || {};
        const balance = financials.balance_sheet || {};
        const revenue = typeof income.revenues === 'object' && income.revenues ? income.revenues.value : income.revenues;
        const expenses = typeof income.operating_expenses === 'object' && income.operating_expenses ? income.operating_expenses.value : income.operating_expenses;
        const assets = typeof balance.assets === 'object' && balance.assets ? balance.assets.value : balance.assets;
        const liabilities = typeof balance.liabilities === 'object' && balance.liabilities ? balance.liabilities.value : balance.liabilities;
        const period = q.filing_date || q.report_period || q.period || `Q${q.fiscal_period || ''} ${q.fiscal_year || ''}`;
        return { period, revenue, expenses, assets, liabilities };
      });

      let revenue_growth = null;
      let asset_growth = null;
      if (quarterly_data.length >= 2) {
        const [latest, prev] = [quarterly_data[0], quarterly_data[1]];
        if (typeof latest.revenue === 'number' && typeof prev.revenue === 'number' && prev.revenue !== 0) {
          revenue_growth = ((latest.revenue - prev.revenue) / prev.revenue) * 100;
        }
        if (typeof latest.assets === 'number' && typeof prev.assets === 'number' && prev.assets !== 0) {
          asset_growth = ((latest.assets - prev.assets) / prev.assets) * 100;
        }
      }

      let growth_factor = 0;
      if (revenue_growth !== null) growth_factor += Math.min(5, Math.max(0, revenue_growth / 10));
      if (asset_growth !== null) growth_factor += Math.min(5, Math.max(0, asset_growth / 10));

      const change = agg ? +(agg.c - agg.o).toFixed(2) : null;
      const change_percentage = agg ? +(((agg.c - agg.o) / agg.o) * 100).toFixed(2) : null;

      const result = {
        stock_name: t,
        current_price: agg?.c ?? null,
        change,
        change_percentage,
        volume: agg?.v ?? null,
        historicalPrices,
        quarterly_data,
        revenue_growth: revenue_growth !== null ? +revenue_growth.toFixed(2) : null,
        asset_growth: asset_growth !== null ? +asset_growth.toFixed(2) : null,
        growth_factor: +growth_factor.toFixed(1),
        buy_signal: (change_percentage !== null && change_percentage > 1) || growth_factor >= 5,
        buy_recommendation: ((change_percentage !== null && change_percentage > 1) || growth_factor >= 5) ? 'Buy' : 'Hold',
        confidence: growth_factor >= 5 ? 'High' : 'Moderate',
        risk_level: growth_factor >= 5 ? 'Low' : 'Medium',
        income_data: financial_results[0]?.financials?.income_statement ?? null,
        balance_sheet: financial_results[0]?.financials?.balance_sheet ?? null,
        cash_flow: financial_results[0]?.financials?.cash_flow_statement ?? null
      };

      setData(result);
      setTicker(t);
    } catch (err) {
      console.warn(err);
      Alert.alert('Error', err.message || 'Failed to fetch data');
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  const formatChartData = () => {
    if (!data?.historicalPrices) return { labels: [], datasets: [] };
    const prices = data.historicalPrices.map(p => p.c);
    const labels = data.historicalPrices.map((_, i) => i % 10 === 0 ? `Day ${i}` : '');
    return {
      labels,
      datasets: [{ data: prices, color: (opacity = 1) => `rgba(34, 202, 236, ${opacity})` }],
    };
  };

  const renderQuarterItem = ({ item }) => (
    <View style={styles.row}>
      <Text style={styles.cell}>{item.period || 'N/A'}</Text>
      <Text style={styles.cell}>{item.revenue ? `$${Number(item.revenue).toLocaleString()}` : 'N/A'}</Text>
      <Text style={styles.cell}>{item.expenses ? `$${Number(item.expenses).toLocaleString()}` : 'N/A'}</Text>
      <Text style={styles.cell}>{item.assets ? `$${Number(item.assets).toLocaleString()}` : 'N/A'}</Text>
      <Text style={styles.cell}>{item.liabilities ? `$${Number(item.liabilities).toLocaleString()}` : 'N/A'}</Text>
    </View>
  );

  const tradingViewHTML = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
  </head>
  <body>
    <div id="tv"></div>
    <script type="text/javascript" src="https://s3.tradingview.com/tv.js"></script>
    <script>
      new TradingView.widget({
        "width": "100%",
        "height": 400,
        "symbol": "NASDAQ:${ticker}",
        "interval": "D",
        "timezone": "Etc/UTC",
        "theme": "light",
        "style": "1",
        "locale": "en",
        "container_id": "tv"
      });
    </script>
  </body>
  </html>
  `;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.searchSection}>
          <TextInput
            placeholder="Enter Stock Ticker (e.g., AAPL)"
            value={ticker}
            onChangeText={setTicker}
            style={styles.input}
            autoCapitalize="characters"
          />
          <TouchableOpacity style={styles.button} onPress={() => fetchStockData(ticker)}>
            <Text style={styles.buttonText}>{loading ? 'Loading...' : 'Search'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={{ marginLeft: 8 }} onPress={toggleBookmark}>
            <Icon name={isBookmarked ? 'star' : 'star-o'} size={24} color={isBookmarked ? '#FFD700' : '#000'} />
          </TouchableOpacity>
          <TouchableOpacity style={{ marginLeft: 8 }} onPress={() => setShowBookmarksModal(true)}>
            <Text style={{ color: '#2563eb', fontWeight: '700' }}>All Bookmarks</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 12 }}>
        {/* Stock Info Card */}
        {data && (
          <>
            <View style={styles.card}>
              <Text style={styles.title}>{data.stock_name}</Text>
              <Text style={styles.reco}>Recommendation: {data.buy_recommendation}</Text>
              <Text>Current Price: ${data.current_price}</Text>
              <Text>Change: {data.change} ({data.change_percentage}%)</Text>
              <Text>Volume: {data.volume?.toLocaleString() || 'N/A'}</Text>
              <Text>Buy Signal: {data.buy_signal ? 'Yes' : 'No'}</Text>
              <Text>Confidence: {data.confidence}</Text>
              <Text>Risk Level: {data.risk_level}</Text>
            </View>

            {/* Line Chart */}
            <View style={styles.card}>
              <Text style={styles.subTitle}>Price Chart</Text>
              <LineChart
                data={formatChartData()}
                width={screenWidth - 40}
                height={220}
                chartConfig={{
                  backgroundColor: '#ffffff',
                  backgroundGradientFrom: '#ffffff',
                  backgroundGradientTo: '#ffffff',
                  decimalPlaces: 2,
                  color: (opacity = 1) => `rgba(34, 202, 236, ${opacity})`,
                  labelColor: (opacity = 1) => `rgba(0,0,0,${opacity})`,
                  style: { borderRadius: 16 },
                  propsForDots: { r: '2', strokeWidth: '1', stroke: '#1f2937' },
                }}
                style={{ borderRadius: 16 }}
              />
            </View>

            {/* TradingView */}
            {/* <View style={styles.card}>
              <Text style={styles.subTitle}>TradingView Chart</Text>
              <View style={{ height: 400 }}>
                <WebView originWhitelist={['*']} source={{ html: tradingViewHTML }} ref={webviewRef} />
              </View>
            </View> */}

            {/* Financial Data */}
            {/* <View style={styles.card}>
              <Text style={styles.subTitle}>Financial Data</Text>
              <Text style={styles.pre}>{JSON.stringify(data.balance_sheet ?? {}, null, 2)}</Text>
              <Text style={styles.pre}>{JSON.stringify(data.cash_flow ?? {}, null, 2)}</Text>
              <Text style={styles.pre}>{JSON.stringify(data.income_data ?? {}, null, 2)}</Text>
            </View> */}

            {/* Quarterly Data */}
            <View style={styles.card}>
              <Text style={styles.subTitle}>Quarterly Financials</Text>
              <Text>Revenue Growth (QoQ): {data.revenue_growth ?? 'N/A'}%</Text>
              <Text>Asset Growth (QoQ): {data.asset_growth ?? 'N/A'}%</Text>
              <Text>Growth Factor: {data.growth_factor ?? 0}/10</Text>

              <View style={[styles.row, { marginTop: 8, borderBottomWidth: 1, paddingBottom: 6 }]}>
                <Text style={[styles.cell, { fontWeight: '700' }]}>Period</Text>
                <Text style={[styles.cell, { fontWeight: '700' }]}>Revenue</Text>
                <Text style={[styles.cell, { fontWeight: '700' }]}>Expenses</Text>
                <Text style={[styles.cell, { fontWeight: '700' }]}>Assets</Text>
                <Text style={[styles.cell, { fontWeight: '700' }]}>Liabilities</Text>
              </View>

              <FlatList
                data={data.quarterly_data ?? []}
                keyExtractor={(item, idx) => `${item.period}-${idx}`}
                renderItem={renderQuarterItem}
                ListEmptyComponent={<Text style={{ padding: 8 }}>No quarterly data available</Text>}
              />
            </View>
          </>
        )}
      </ScrollView>

      {/* Bookmarks Modal */}
      <Modal visible={showBookmarksModal} animationType="slide" onRequestClose={() => setShowBookmarksModal(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: '#eee' }}>
            <Text style={{ fontSize: 20, fontWeight: 'bold' }}>Bookmarks</Text>
            <TouchableOpacity onPress={() => setShowBookmarksModal(false)}>
              <Text style={{ fontSize: 18 }}>Close</Text>
            </TouchableOpacity>
          </View>
          <FlatList
            data={bookmarks}
            keyExtractor={item => item.ticker}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderColor: '#eee' }}
                onPress={() => { fetchStockData(item.ticker); setShowBookmarksModal(false); }}
              >
                <Text>{item.name} ({item.ticker})</Text>
                <TouchableOpacity onPress={async () => { const next = bookmarks.filter(b => b.ticker !== item.ticker); await saveBookmarks(next); }}>
                  <Text style={{ color: 'red' }}>Delete</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            )}
            ListEmptyComponent={<View style={{ padding: 16 }}><Text>No bookmarks yet</Text></View>}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { padding: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: '#eee' },
  searchSection: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, borderWidth: 1, borderColor: '#ddd', padding: 10, borderRadius: 8, marginRight: 8 },
  button: { backgroundColor: '#2563eb', padding: 10, borderRadius: 8 },
  buttonText: { color: '#fff', fontWeight: '700' },
  card: { backgroundColor: '#fff', padding: 12, borderRadius: 10, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 6 },
  title: { fontSize: 20, fontWeight: '800' },
  reco: { marginTop: 6, color: '#1f2937', fontWeight: '600' },
  subTitle: { fontWeight: '700', marginBottom: 8 },
  pre: { fontFamily: 'monospace', fontSize: 12, marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f1f5f9' },
  cell: { flex: 1, fontSize: 12 }
});
