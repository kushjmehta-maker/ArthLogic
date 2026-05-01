import Link from 'next/link';

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 text-white">
      {/* Navbar */}
      <nav className="flex items-center justify-between px-8 py-5 max-w-7xl mx-auto">
        <span className="text-2xl font-bold tracking-tight">Arthlogic</span>
        <div className="flex items-center gap-6">
          <Link href="/pricing" className="text-sm text-brand-200 hover:text-white transition-colors">Pricing</Link>
          <Link href="/login" className="text-sm text-brand-200 hover:text-white transition-colors">Log in</Link>
          <Link
            href="/signup"
            className="bg-brand-500 hover:bg-brand-400 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            Get started free
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-8 pt-24 pb-32 text-center">
        <div className="inline-flex items-center gap-2 bg-brand-800/50 border border-brand-700 rounded-full px-4 py-1.5 text-sm text-brand-200 mb-8">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          Live trading available for NSE &amp; BSE
        </div>
        <h1 className="text-5xl md:text-7xl font-bold tracking-tight leading-tight mb-6">
          Algo trading, <br />
          <span className="text-brand-300">simplified.</span>
        </h1>
        <p className="text-xl text-brand-200 max-w-2xl mx-auto mb-10">
          Deploy institutional-grade trading strategies with full risk management, backtesting, and real-time analytics. No coding required.
        </p>
        <div className="flex items-center justify-center gap-4">
          <Link
            href="/signup"
            className="bg-brand-500 hover:bg-brand-400 text-white font-semibold px-8 py-3.5 rounded-xl text-lg transition-all shadow-lg shadow-brand-500/30"
          >
            Start for free
          </Link>
          <Link
            href="/features"
            className="text-brand-200 hover:text-white font-medium px-6 py-3.5 rounded-xl border border-brand-700 hover:border-brand-500 transition-all"
          >
            See how it works
          </Link>
        </div>
      </section>

      {/* Feature grid */}
      <section className="max-w-7xl mx-auto px-8 pb-24 grid md:grid-cols-3 gap-6">
        {[
          { title: 'Smart Risk Engine', desc: '20+ risk rules enforced before every order. Daily loss limits, position concentration, margin checks — all automatic.' },
          { title: 'Backtesting Engine', desc: 'Test strategies on years of historical data with realistic slippage, STT, and brokerage cost simulation.' },
          { title: 'Live Execution', desc: 'Zerodha Kite integration with sub-second order routing. Full order state machine with webhook reconciliation.' },
        ].map((f) => (
          <div key={f.title} className="bg-brand-800/40 border border-brand-700 rounded-2xl p-6">
            <h3 className="font-semibold text-lg mb-2">{f.title}</h3>
            <p className="text-brand-200 text-sm leading-relaxed">{f.desc}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
