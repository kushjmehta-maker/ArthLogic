import Link from 'next/link';

const PLANS = [
  {
    name: 'Starter',
    price: 499,
    description: 'For beginners exploring algo trading',
    features: ['5 active strategies', 'Basic analytics', 'Zerodha integration', 'Email alerts', '30-day backtests'],
    cta: 'Start free trial',
    popular: false,
  },
  {
    name: 'Pro',
    price: 1999,
    description: 'For serious retail traders',
    features: ['20 active strategies', 'Advanced analytics', 'All broker integrations', 'SMS + Push alerts', '5-year backtests', 'Priority support'],
    cta: 'Get Pro',
    popular: true,
  },
  {
    name: 'Enterprise',
    price: 9999,
    description: 'For trading firms & HNIs',
    features: ['Unlimited strategies', 'Custom risk rules', 'Dedicated infrastructure', 'SLA guarantee', 'Custom integrations', 'Dedicated account manager'],
    cta: 'Contact sales',
    popular: false,
  },
];

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-gray-50">
      <nav className="flex items-center justify-between px-8 py-5 max-w-7xl mx-auto border-b border-gray-200 bg-white">
        <Link href="/" className="text-2xl font-bold text-brand-700">Arthlogic</Link>
        <div className="flex gap-4">
          <Link href="/login" className="text-sm text-gray-600 hover:text-gray-900">Log in</Link>
          <Link href="/signup" className="bg-brand-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-brand-700">Sign up</Link>
        </div>
      </nav>

      <section className="max-w-6xl mx-auto px-8 py-20">
        <div className="text-center mb-16">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Simple, transparent pricing</h1>
          <p className="text-gray-500 text-lg">All plans include GST. Cancel anytime.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`bg-white rounded-2xl p-8 border-2 ${plan.popular ? 'border-brand-500 shadow-xl shadow-brand-100' : 'border-gray-200'}`}
            >
              {plan.popular && (
                <span className="inline-block bg-brand-100 text-brand-700 text-xs font-semibold px-3 py-1 rounded-full mb-4">Most Popular</span>
              )}
              <h3 className="text-xl font-bold text-gray-900">{plan.name}</h3>
              <p className="text-gray-500 text-sm mt-1 mb-4">{plan.description}</p>
              <div className="flex items-baseline gap-1 mb-6">
                <span className="text-4xl font-bold text-gray-900">₹{plan.price}</span>
                <span className="text-gray-400 text-sm">/mo + GST</span>
              </div>
              <ul className="space-y-3 mb-8">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm text-gray-700">
                    <span className="text-green-500 font-bold">✓</span> {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/signup"
                className={`block text-center font-medium py-3 rounded-xl transition-colors ${plan.popular ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-gray-100 text-gray-800 hover:bg-gray-200'}`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
